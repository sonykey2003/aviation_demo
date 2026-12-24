import { useEffect, useMemo, useState } from "react";
import { useLocation, useParams } from "react-router";
import { boardingPasses } from "../api/endpoints";
import type { BoardingPassesResponse } from "../api/types";
import { brand } from "../brand";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { TraceRef } from "../components/common/TraceRef";
import { formatDateChip, formatIsoOffsetTime } from "../lib/format";
import { buildQrLikeMatrix } from "../lib/qrLike";

function useQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

function pipelineState(status: BoardingPassesResponse["status"]) {
  if (status === "READY") return { checkedIn: true, kafka: true, queue: "done", issued: "done" } as const;
  if (status === "PARTIAL") return { checkedIn: true, kafka: true, queue: "done", issued: "progress" } as const;
  if (status === "PENDING") return { checkedIn: true, kafka: true, queue: "progress", issued: "pending" } as const;
  return { checkedIn: false, kafka: false, queue: "pending", issued: "pending" } as const;
}

export function BoardingPassPage() {
  const { pnr = "" } = useParams();
  const query = useQuery();
  const sessionId = query.get("sessionId") ?? "";
  const completeTraceId = query.get("traceId") ?? "";
  const [data, setData] = useState<BoardingPassesResponse | null>(null);
  const [pollCount, setPollCount] = useState(0);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  useEffect(() => {
    let active = true;
    let attempts = 0;
    let latestStatus: BoardingPassesResponse["status"] | null = null;
    const poll = () => {
      if (!active) return;
      void boardingPasses(pnr, sessionId)
        .then((response) => {
          setData(response);
          latestStatus = response.status;
          setError(null);
        })
        .catch((err) => setError({ message: err.message, traceId: err.traceId ?? completeTraceId }));
    };

    poll();
    const timer = window.setInterval(() => {
      if (latestStatus === "READY" || attempts >= 30) {
        window.clearInterval(timer);
        return;
      }
      attempts += 1;
      setPollCount(attempts);
      poll();
    }, 2000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [completeTraceId, pnr, sessionId]);

  const timedOut = pollCount >= 30 && data?.status !== "READY";
  const status = data?.status ?? "PENDING";
  const pipeline = pipelineState(status);

  return (
    <div className="container" style={{ padding: "24px 0", display: "grid", gap: 16 }}>
      <h1>Boarding pass</h1>
      {error ? <ErrorBanner message={error.message} traceId={error.traceId} /> : null}
      <ol style={{ display: "grid", gap: 8, paddingLeft: 20 }}>
        <li>Checked in {pipeline.checkedIn ? "✓" : "…"}</li>
        <li>Event published (Kafka) {pipeline.kafka ? "✓" : "…"}</li>
        <li>Notification queued (SNS → SQS) {pipeline.queue === "done" ? "✓" : pipeline.queue === "progress" ? "⏳" : "…"}</li>
        <li>Boarding pass issued (Lambda) {pipeline.issued === "done" ? "✓" : pipeline.issued === "progress" ? "⏳" : "…"}</li>
      </ol>
      {timedOut ? (
        <p>
          Your boarding pass is taking longer than usual. <TraceRef traceId={completeTraceId} />
        </p>
      ) : null}
      {data?.boardingPasses?.map((pass) => {
        const matrix = buildQrLikeMatrix(pass.barcodeData);
        return (
          <article key={pass.passengerId} style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 16, display: "grid", gap: 8 }}>
            <strong>{brand.wordmark}</strong>
            <strong>{pass.passengerName}</strong>
            <span>
              {pass.flightNo} · {pass.origin} → {pass.destination}
            </span>
            <span>{formatDateChip(pass.departure.slice(0, 10))} · Departure {formatIsoOffsetTime(pass.departure)} · Boarding {formatIsoOffsetTime(pass.boardingTime)}</span>
            <span>
              Gate {pass.gate} · Terminal {pass.terminal} · Seat {pass.seat} · Zone {pass.zone} · Sequence {pass.sequence}
            </span>
            <svg width={180} height={180} viewBox="-2 -2 29 29" style={{ background: "white" }}>
              {matrix.map((row, y) =>
                row.map((dark, x) =>
                  dark ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#0B1F4B" /> : null
                )
              )}
            </svg>
            <button type="button" className="btn btn-secondary" disabled>
              Add to wallet
            </button>
          </article>
        );
      })}
    </div>
  );
}
