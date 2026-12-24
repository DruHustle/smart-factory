import {
  sampleValidity,
  type SampleValidityInput,
} from "../../shared/measurements";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, View } from "react-native";
import { SessionExpired, trpc } from "./api";
import { sampleTime, sentenceCase } from "./labels";
import type { Palette } from "./theme";
import {
  ActionButton,
  BackLink,
  Body,
  Card,
  Heading,
  Notice,
  RecordRow,
} from "./ui";

type Row = { key: string; title: string; note: string };
type Observation = { time: string; lines: string[] };
type History = { latest: Observation | null; range: Observation[] };

export function OperatorRecords({
  session,
  colors,
  onExpired,
}: {
  session: string;
  colors: Palette;
  onExpired: (e: SessionExpired) => void;
}) {
  const [rows, setRows] = useState<Row[]>([]),
    [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Row | null>(null),
    [history, setHistory] = useState<History | null>(null);
  const [loading, setLoading] = useState(true),
    [problem, setProblem] = useState(""),
    [more, setMore] = useState(false),
    [refresh, setRefresh] = useState(0);
  const selectedKey = selected?.key;
  useEffect(() => {
    let current = true;
    setLoading(true);
    setProblem("");
    setHistory(null);
    if (!selectedKey) {
      setRows([]);
      setMore(false);
    }
    const load = async () => {
      if (selectedKey) {
        const result = await readDetail(session, selectedKey);
        if (current) setHistory(result);
      } else {
        const data = await readPage(session, page);
        if (current) {
          setRows(data.rows);
          setMore(data.more);
        }
      }
    };
    load()
      .catch((e) => {
        if (!current) return;
        if (e instanceof SessionExpired) onExpired(e);
        else setProblem(e instanceof Error ? e.message : "Please try again.");
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [session, page, selectedKey, refresh]);
  useEffect(() => {
    if (!selectedKey) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      setSelected(null);
      return true;
    });
    return () => back.remove();
  }, [selectedKey]);
  return (
    <View style={{ gap: 14 }}>
      {selected ? (
        <>
          <BackLink colors={colors} onPress={() => setSelected(null)}>
            Back to telemetry sources
          </BackLink>
          <Heading colors={colors} level="title">
            {selected.title}
          </Heading>
          <Body colors={colors} muted>
            {selected.note}
          </Body>
        </>
      ) : (
        <>
          <Heading colors={colors} level="title">
            Telemetry sources
          </Heading>
          <Body colors={colors} muted>
            Choose a source to see its latest reading and the last hour.
          </Body>
        </>
      )}
      {!!problem && <Notice colors={colors}>{problem}</Notice>}
      {loading ? (
        <ActivityIndicator
          accessibilityLabel="Loading"
          color={colors.brand}
          style={{ paddingVertical: 24 }}
        />
      ) : selected ? (
        history && <SourceHistory history={history} colors={colors} />
      ) : (
        <>
          {rows.map((r) => (
            <RecordRow
              key={r.key}
              colors={colors}
              title={r.title}
              note={r.note}
              onPress={() => setSelected(r)}
            />
          ))}
          {!rows.length && !problem && (
            <Card colors={colors}>
              <Body colors={colors}>
                {page > 0
                  ? "No more sources on this page."
                  : "No telemetry sources in this workspace."}
              </Body>
            </Card>
          )}
          {page > 0 && (
            <ActionButton
              colors={colors}
              secondary
              onPress={() => setPage(page - 1)}
            >
              Previous page
            </ActionButton>
          )}
          {more && (
            <ActionButton
              colors={colors}
              secondary
              onPress={() => setPage(page + 1)}
            >
              Next page
            </ActionButton>
          )}
        </>
      )}
      <ActionButton
        colors={colors}
        secondary
        disabled={loading}
        onPress={() => setRefresh((x) => x + 1)}
      >
        Refresh
      </ActionButton>
    </View>
  );
}

function SourceHistory({
  history,
  colors,
}: {
  history: History;
  colors: Palette;
}) {
  return (
    <>
      <Card colors={colors}>
        <Heading colors={colors}>Latest operational observation</Heading>
        {history.latest ? (
          <ObservationText item={history.latest} colors={colors} />
        ) : (
          <Body colors={colors}>No operational observation recorded.</Body>
        )}
      </Card>
      <Card colors={colors}>
        <Heading colors={colors}>The last hour</Heading>
        <Body colors={colors} muted small>
          Up to the first 25 observations.
        </Body>
        {history.range.map((item, i) => (
          <View
            key={i}
            style={{
              borderTopWidth: 1,
              borderColor: colors.border,
              paddingTop: 12,
            }}
          >
            <ObservationText item={item} colors={colors} />
          </View>
        ))}
        {!history.range.length && (
          <Body colors={colors}>No observations in this interval.</Body>
        )}
      </Card>
    </>
  );
}

function ObservationText({
  item,
  colors,
}: {
  item: Observation;
  colors: Palette;
}) {
  return (
    <View style={{ gap: 3 }}>
      <Body colors={colors} style={{ fontWeight: "600" }}>
        {item.time}
      </Body>
      {item.lines.map((line, i) => (
        <Body key={i} colors={colors} muted>
          {line}
        </Body>
      ))}
    </View>
  );
}

type Source = {
  id: number;
  name: string;
  deviceId: string;
  observedStatus: string;
  type: string;
};
async function readPage(session: string, page: number) {
  const data = await trpc(session, "devices.monitor", { page, pageSize: 25 });
  return {
    rows: data.items.map((d: Source) => ({
      key: String(d.id),
      title: d.name,
      note: [
        "Source: " + d.observedStatus,
        sentenceCase(d.type),
        d.deviceId,
      ].join(" · "),
    })),
    more: data.hasMore,
  };
}

type Sample = SampleValidityInput & {
  timestamp: number;
  validity?: { state: string; reason?: string | null };
  integration?: { sourceQuality?: string };
  measurements?: Record<
    string,
    { sourceValue?: number; sourceUnit?: string; quality?: string }
  >;
};
function describe(sample: Sample): Observation {
  const lines = [
    "Source quality: " + (sample.integration?.sourceQuality || "unknown"),
  ];
  if (sample.validity)
    lines.push(
      [sample.validity.state, sample.validity.reason]
        .filter((part): part is string => !!part)
        .map(sentenceCase)
        .join(" · "),
    );
  for (const [name, m] of Object.entries(sample.measurements || {})) {
    if (typeof m.sourceValue === "number")
      lines.push(
        sentenceCase(name) +
          ": " +
          m.sourceValue +
          " " +
          (m.sourceUnit || "(unit unverified)") +
          " · Quality: " +
          (m.quality || "unknown"),
      );
  }
  return { time: sampleTime(sample.timestamp), lines };
}
async function readDetail(session: string, id: string): Promise<History> {
  const deviceId = Number(id),
    endTime = Date.now(),
    startTime = endTime - 3600000;
  const [latest, range]: [Sample | null, Sample[]] = await Promise.all([
    trpc(session, "readings.getLatest", { deviceId, scope: "operational" }),
    trpc(session, "readings.getForDevice", {
      deviceId,
      startTime,
      endTime,
      limit: 25,
      scope: "operational",
    }),
  ]);
  return {
    latest: latest
      ? describe({ ...latest, validity: sampleValidity(latest) })
      : null,
    range: range.map(describe),
  };
}
