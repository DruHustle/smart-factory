// Plain words for stored values. Unknown values stay visible as they were recorded.
const statuses: Record<string, string> = {
  open: "Open",
  in_progress: "In progress",
  completed: "Completed",
};

export function sentenceCase(value: string) {
  const words = value.replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const statusLabel = (status: string) =>
  statuses[status] ?? sentenceCase(status);

export function actionSummary(action: {
  ownerName?: string | null;
  status: string;
  dueDate?: string | null;
}) {
  return [
    statusLabel(action.status),
    action.ownerName || "Owner unavailable",
    action.dueDate ? "Due " + action.dueDate : "No due date",
  ].join(" · ");
}

export const sampleTime = (timestamp: number) =>
  Number.isFinite(timestamp)
    ? new Date(timestamp).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "medium",
      })
    : "Unknown sample time";
