using System.Diagnostics;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using SmartFactory.Services.TelemetryService.Infrastructure.Data;
namespace SmartFactory.Services.TelemetryService.Infrastructure.Services;

/// <summary>One bounded, completion-driven status receipt for the singleton worker.</summary>
public sealed class WorkerStatusService(IServiceScopeFactory scopes,IHttpClientFactory clients,MqttTelemetrySubscriberService subscriber,ILogger<WorkerStatusService> logger):BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken cancellation)
    {
        var sink=Environment.GetEnvironmentVariable("INTERNAL_TELEMETRY_SINK_URL");
        var token=Environment.GetEnvironmentVariable("INGESTION_API_TOKEN");
        if (string.IsNullOrEmpty(sink) || string.IsNullOrEmpty(token))
        {
            logger.LogWarning("Worker status receipts are disabled because required configuration is missing.");
            return;
        }
        var endpoint=new Uri(new Uri(sink),"/api/internal/worker-status");
        logger.LogInformation("Worker status receipt reporting started.");
        using var process=Process.GetCurrentProcess();
        TimeSpan? previousCpu=null;
        long previousTick=Stopwatch.GetTimestamp();
        long? lastSuccessSample = null;
        while(!cancellation.IsCancellationRequested)
        {
            string? phase = "database_ledger";
            using var slowAttempt = new Timer(_ =>
            {
                var currentPhase = Volatile.Read(ref phase);
                if (currentPhase is null || cancellation.IsCancellationRequested) return;
                try
                {
                    logger.LogWarning("Worker status receipt still pending after 45 seconds. Phase {Phase}.", currentPhase);
                }
                catch (AggregateException)
                {
                    // A diagnostic logger failure on this timer cannot interrupt receipt delivery.
                }
            }, null, TimeSpan.FromSeconds(45), Timeout.InfiniteTimeSpan);
            try
            {
                var queryTimer=Stopwatch.StartNew();
                using var scope=scopes.CreateScope();
                var db=scope.ServiceProvider.GetRequiredService<TelemetryDbContext>();
                var applied=await db.Database.SqlQueryRaw<string>("SELECT hash AS \"Value\" FROM telemetry_schema_migrations").ToArrayAsync(cancellation);
                Volatile.Write(ref phase, "schema_files");
                foreach(var file in TelemetryMigrations.Files)
                {
                    var hash=await TelemetryMigrations.HashAsync(file);
                    if(Array.IndexOf(applied,hash)<0)throw new InvalidOperationException("Worker schema identity unavailable.");
                }
                Volatile.Write(ref phase, "database_backlog");
                var metrics=await db.TelemetryRecords.Where(r=>r.IngestionId!=null&&r.DashboardForwardedAt==null).GroupBy(r=>1).Select(g=>new {
                    pending=g.Count(r=>r.DashboardForwardedAt==null&&r.DeliveryQuarantinedAt==null),
                    quarantined=g.Count(r=>r.DeliveryQuarantinedAt!=null),
                    failedAttempts=g.Count(r=>r.DeliveryQuarantinedAt==null&&r.DeliveryAttempts>0),
                    oldestPendingAt=g.Where(r=>r.DashboardForwardedAt==null&&r.DeliveryQuarantinedAt==null).Min(r=>r.AcceptedAt),
                }).SingleOrDefaultAsync(cancellation);
                queryTimer.Stop();
                process.Refresh();
                var cpu=process.TotalProcessorTime;
                var elapsed=Stopwatch.GetElapsedTime(previousTick).TotalSeconds;
                double? cpuMsPerSecond=previousCpu is not null&&elapsed>0?Math.Max(0,(cpu-previousCpu.Value).TotalMilliseconds/elapsed):null;
                previousCpu=cpu;previousTick=Stopwatch.GetTimestamp();
                bool? notificationReady=null;
                if(Environment.GetEnvironmentVariable("RENDER_SERVICE_ROLE") is "worker" or "all")
                {
                    Volatile.Write(ref phase, "notification_health");
                    try
                    {
                        using var timeout=CancellationTokenSource.CreateLinkedTokenSource(cancellation);
                        timeout.CancelAfter(TimeSpan.FromSeconds(2));
                        using var health=await clients.CreateClient("dashboard-ingestion").GetAsync("http://127.0.0.1:3106/health/ready",timeout.Token);
                        if(health.StatusCode!=System.Net.HttpStatusCode.NotFound)notificationReady=health.IsSuccessStatusCode;
                    }
                    catch(OperationCanceledException)when(cancellation.IsCancellationRequested){throw;}
                    catch{notificationReady=false;}
                }
                Volatile.Write(ref phase, "report_preparation");
                var source=Environment.GetEnvironmentVariable("BACKEND_SOURCE_REVISION");
                if(source is not null&&!System.Text.RegularExpressions.Regex.IsMatch(source,"^[a-f0-9]{40}$"))source=null;
                var report=new {worker="telemetry",source,runtime=Environment.Version.ToString(),contractVersion=2,
                    migrationsDigest=await TelemetryMigrations.DigestAsync(),mqttSubscribed=subscriber.IsSubscriptionReady,mqttMaxQos=subscriber.GrantedTelemetryQos,
                    observedAt=DateTime.UtcNow,pending=metrics?.pending??0,quarantined=metrics?.quarantined??0,
                    failedAttempts=metrics?.failedAttempts??0,oldestPendingAt=metrics?.oldestPendingAt,
                    notificationReady,resources=new {residentBytes=process.WorkingSet64,cpuMsPerSecond,databaseQueryMs=queryTimer.Elapsed.TotalMilliseconds}};
                using var request=new HttpRequestMessage(HttpMethod.Post,endpoint){Content=JsonContent.Create(report)};
                request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);
                Volatile.Write(ref phase, "http_delivery");
                using var response=await clients.CreateClient("dashboard-ingestion").SendAsync(request,cancellation);
                if (!response.IsSuccessStatusCode)
                    logger.LogWarning("Worker status receipt was not accepted. HTTP status {StatusCode}. Status is not current.", (int)response.StatusCode);
                else if (lastSuccessSample is null || Stopwatch.GetElapsedTime(lastSuccessSample.Value) >= TimeSpan.FromMinutes(5))
                {
                    lastSuccessSample = Stopwatch.GetTimestamp();
                    logger.LogInformation("Worker status receipt HTTP response sampled. HTTP status {StatusCode}.", (int)response.StatusCode);
                }
            }
            catch(OperationCanceledException)when(cancellation.IsCancellationRequested){break;}
            catch(Exception)
            {
                logger.LogWarning("Worker status receipt unavailable; no current receipt was asserted. Phase {Phase}.", Volatile.Read(ref phase));
            }
            finally
            {
                Volatile.Write(ref phase, null);
            }
            try{await Task.Delay(TimeSpan.FromSeconds(30),cancellation);}catch(OperationCanceledException)when(cancellation.IsCancellationRequested){break;}
        }
    }
}
