import { TraceRef } from "./TraceRef";

export function ErrorBanner({
  message,
  traceId
}: {
  message: string;
  traceId?: string;
}) {
  return (
    <div
      role="alert"
      style={{
        padding: 12,
        border: "1px solid var(--color-danger)",
        borderRadius: 8,
        background: "#fff5f5",
        color: "var(--color-danger)"
      }}
    >
      <div>{message}</div>
      {traceId ? <TraceRef traceId={traceId} /> : null}
    </div>
  );
}
