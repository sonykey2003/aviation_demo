import { useMemo } from "react";
import { copyText } from "../../lib/copyText";

export function TraceRef({
  traceId,
  template,
  service,
  environment
}: {
  traceId: string;
  template?: string;
  service?: string;
  environment?: string;
}) {
  const short = traceId ? traceId.slice(0, 8) : "";
  const href = useMemo(() => {
    if (!template || !traceId) return "";
    return template
      .replaceAll("{trace_id}", traceId)
      .replaceAll("{service}", service ?? "")
      .replaceAll("{environment}", environment ?? "");
  }, [environment, service, template, traceId]);

  if (!traceId) return null;

  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center", fontSize: 12 }}>
      <code title={traceId}>trace {short}</code>
      <button
        type="button"
        onClick={() => {
          void copyText(traceId);
        }}
        className="btn btn-secondary"
        style={{ height: 28, paddingInline: 8 }}
      >
        Copy
      </button>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer">
          Open trace
        </a>
      ) : null}
    </span>
  );
}
