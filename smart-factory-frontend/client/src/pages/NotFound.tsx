import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { roleLabel } from "@/lib/access";
import { Compass, LockKeyhole } from "lucide-react";
import { Link } from "wouter";

function Shell({
  icon,
  eyebrow,
  title,
  children,
}: {
  icon: React.ReactNode;
  eyebrow: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center">
      <Card className="mx-4 w-full max-w-lg border-border/70 bg-card shadow-sm">
        <CardContent className="space-y-4 py-8 text-center">
          <div className="flex justify-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              {icon}
            </span>
          </div>
          <p className="text-sm font-medium text-muted-foreground">{eyebrow}</p>
          <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
          {children}
        </CardContent>
      </Card>
    </div>
  );
}

export default function NotFound() {
  return (
    <Shell
      icon={<Compass aria-hidden="true" className="size-6" />}
      eyebrow="Error 404"
      title="We can’t find that page"
    >
      <p className="leading-relaxed text-muted-foreground">
        The link may be out of date, or the page has moved. Try one of these
        instead.
      </p>
      <nav
        aria-label="Suggested pages"
        className="flex flex-col justify-center gap-2 sm:flex-row"
      >
        <Button asChild>
          <Link href="/">Go to Overview</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/inventory">Assets &amp; devices</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/alerts">Alerts</Link>
        </Button>
      </nav>
    </Shell>
  );
}

/** A page the signed-in role may not open. Never presented as missing. */
export function AccessRequired({
  area,
  requiredRole,
  currentRole,
}: {
  area: string;
  requiredRole: "engineer" | "admin";
  currentRole?: string;
}) {
  return (
    <Shell
      icon={<LockKeyhole aria-hidden="true" className="size-6" />}
      eyebrow="Access needed"
      title={`You can’t open ${area}`}
    >
      <p className="leading-relaxed text-muted-foreground">
        {area} needs the {roleLabel(requiredRole)} role
        {requiredRole === "engineer" ? " or higher" : ""}. Your role is{" "}
        {roleLabel(currentRole)}. Ask a Factory administrator if your work needs
        it.
      </p>
      <div className="flex justify-center">
        <Button asChild>
          <Link href="/">Go to Overview</Link>
        </Button>
      </div>
    </Shell>
  );
}
