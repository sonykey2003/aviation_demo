import { useMemo, useState } from "react";
import { brand } from "../../brand";
import { chat } from "../../api/endpoints";
import { ApiError } from "../../api/client";
import { useAuth } from "../../state/AuthContext";
import { getSessionId } from "../../telemetry";
import { TraceRef } from "../common/TraceRef";
import styles from "./ChatWidget.module.css";

interface Msg {
  role: "user" | "assistant";
  text: string;
  traceId?: string;
  degraded?: boolean;
  toolCalls?: Array<{ id: string; name: string; status: string }>;
  citations?: Array<{ docId: string; title: string }>;
}

const suggestions = [
  "Is SX318 on time today?",
  "What's the baggage allowance for Economy Lite?",
  "How many miles do I have?",
  "Find flights from Singapore to Tokyo next Friday"
];

const toolLabels: Record<string, string> = {
  get_flight_status: "Checked flight status",
  get_member_miles: "Checked miles balance",
  find_flights: "Searched flights",
  get_baggage_allowance: "Checked baggage allowance"
};

export function ChatWidget() {
  const { member } = useAuth();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const sessionId = useMemo(() => `as_${getSessionId().slice(0, 8)}`, []);

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setMessages((prev) => [...prev, { role: "user", text }]);
    setMessage("");
    try {
      const response = await chat({
        sessionId,
        message: text,
        memberId: member?.memberId,
        channel: "web",
        locale: "en-SG"
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: response.reply,
          traceId: response.traceId,
          degraded: response.degraded,
          toolCalls: response.toolCalls.map((tool) => ({ id: tool.id, name: tool.name, status: tool.status })),
          citations: response.citations
        }
      ]);
    } catch (error) {
      const code = error instanceof ApiError ? error.code : (error as { code?: string })?.code;
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: code ? `I’m having trouble right now (${code}).` : "I’m having trouble right now.",
          traceId: (error as { traceId?: string })?.traceId
        }
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={open ? styles.rootOpen : styles.root}>
      {!open ? (
        <button
          type="button"
          className={`${styles.launcher} btn btn-primary`}
          aria-label={brand.assistantName}
          style={{ borderRadius: "999px", width: 64, height: 64 }}
          onClick={() => setOpen(true)}
        >
          AI
        </button>
      ) : (
        <section className={styles.panel}>
          <header className={styles.header}>
            <strong>{brand.assistantName}</strong>
            <button type="button" className="btn btn-secondary" style={{ height: 28 }} onClick={() => setOpen(false)}>
              Close
            </button>
          </header>
          <div className={styles.body}>
            {messages.length === 0 ? (
              <div>
                <p>How can I help with your trip today?</p>
                <div className={styles.suggestions}>
                  {suggestions.map((s) => (
                    <button key={s} type="button" className="pill" onClick={() => void send(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {messages.map((item, index) => (
              <div key={`${item.role}-${index}`} className={item.role === "assistant" ? styles.assistantBubble : styles.userBubble}>
                <strong style={{ display: "block", marginBottom: 4 }}>{item.role === "assistant" ? brand.assistantName : "You"}</strong>
                <div>{item.text}</div>
                {item.toolCalls && item.toolCalls.length > 0 ? (
                  <div className={styles.toolChips}>
                    {item.toolCalls.map((tool) => (
                      <span key={tool.id} className="pill">
                        {toolLabels[tool.name] ?? tool.name}
                      </span>
                    ))}
                  </div>
                ) : null}
                {item.citations && item.citations.length > 0 ? (
                  <div className={styles.citations}>
                    {item.citations.map((citation) => (
                      <span key={citation.docId} className={styles.citation}>
                        {citation.title}
                      </span>
                    ))}
                  </div>
                ) : null}
                {item.degraded ? <small>Response generated in degraded mode.</small> : null}
                {item.traceId ? <TraceRef traceId={item.traceId} /> : null}
              </div>
            ))}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send(message);
            }}
            className={styles.inputRow}
          >
            <input value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ask a question" style={{ flex: 1 }} />
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Send
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
