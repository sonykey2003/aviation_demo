import { useEffect, useMemo, useState } from "react";
import type {
  ChaosState,
  ErrorEvent,
  MonkeyCandidateTarget,
  MonkeyConfig,
  ParamSpec,
  ScenarioState,
  StatusReport,
  TerminationRecord
} from "../../api/types";
import { ApiError } from "../../api/client";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { TraceRef } from "../../components/common/TraceRef";
import { getChaosPin, setChaosPin } from "../../lib/storage";
import {
  applyPreset,
  getChaosErrors,
  getChaosState,
  getChaosStatus,
  getMonkeyCandidates,
  getMonkeyTerminations,
  resetChaos,
  unleashMonkey,
  updateMonkey,
  updateScenario,
  verifyChaosPin
} from "./chaosApi";

type InlineError = { message: string; traceId?: string } | null;

function cloneConfig(config: MonkeyConfig): MonkeyConfig {
  return JSON.parse(JSON.stringify(config)) as MonkeyConfig;
}

function elapsed(iso: string | null): string {
  if (!iso) return "Off";
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "Off";
  const mins = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (mins < 1) return "just now";
  return `${mins} min`;
}

function makeTraceLink(template: string, traceId: string, service: string, environment: string): string {
  return template
    .replaceAll("{trace_id}", traceId)
    .replaceAll("{service}", service)
    .replaceAll("{environment}", environment);
}

function readStatusLine(status: StatusReport | null, scenario: ScenarioState): string {
  if (!status) return scenario.enabled ? "Propagating…" : "Off";
  const labels = scenario.targetServices.map((serviceName) => {
    const svc = status.services.find((item) => item.service === serviceName);
    if (!svc) return `${serviceName}: unknown`;
    if (svc.status === "down") return `${serviceName}: ⚠ Target unreachable`;
    if (!scenario.enabled) return `${serviceName}: Off`;
    if (svc.activeFaults.includes(scenario.id)) return `${serviceName}: ✓ Seen`;
    return `${serviceName}: ⏳ Propagating…`;
  });
  return labels.join(" · ");
}

function statusDotColor(status: "ok" | "degraded" | "down"): string {
  if (status === "ok") return "#1E7B4F";
  if (status === "degraded") return "#B7791F";
  return "#B42318";
}

function resultColor(result: TerminationRecord["result"]): string {
  if (result === "terminated" || result === "would-terminate") return "#1E7B4F";
  if (result === "failed") return "#B42318";
  return "#5B6170";
}

function parsePinError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 403) return "Incorrect PIN";
    if (err.status === 503) return "Chaos PIN not configured on chaos-control (set CHAOS_PIN)";
    if (err.status === 429) return "Too many attempts";
  }
  return err instanceof Error ? err.message : "Unable to verify PIN";
}

export function ChaosLabPage() {
  const [pin, setPin] = useState(getChaosPin() ?? "");
  const [pinDraft, setPinDraft] = useState("");
  const [pinError, setPinError] = useState("");
  const [state, setState] = useState<ChaosState | null>(null);
  const [status, setStatus] = useState<StatusReport | null>(null);
  const [errors, setErrors] = useState<ErrorEvent[]>([]);
  const [terminations, setTerminations] = useState<TerminationRecord[]>([]);
  const [candidates, setCandidates] = useState<MonkeyCandidateTarget[]>([]);
  const [dirtyParams, setDirtyParams] = useState<Record<string, Record<string, unknown>>>({});
  const [monkeyDraft, setMonkeyDraft] = useState<MonkeyConfig | null>(null);
  const [monkeyDirty, setMonkeyDirty] = useState(false);
  const [mutationError, setMutationError] = useState<InlineError>(null);
  const [toast, setToast] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [unleashTarget, setUnleashTarget] = useState("random");
  const [unleashDryRun, setUnleashDryRun] = useState(false);
  const [dryRunTouched, setDryRunTouched] = useState(false);

  const unlocked = pin.length > 0;

  const refreshState = async () => {
    try {
      const response = await getChaosState();
      setState(response);
      if (!monkeyDirty) {
        setMonkeyDraft(cloneConfig(response.monkey.config));
      }
      if (!dryRunTouched) {
        setUnleashDryRun(response.monkey.config.leashed);
      }
    } catch {
      // fail-open for polling
    }
  };

  const refreshStatus = async () => {
    try {
      setStatus(await getChaosStatus());
    } catch {
      // fail-open for polling
    }
  };

  const refreshErrors = async () => {
    try {
      const response = await getChaosErrors(50);
      setErrors(response.errors);
    } catch {
      // fail-open for polling
    }
  };

  const refreshTerminations = async () => {
    try {
      const response = await getMonkeyTerminations(50);
      setTerminations(response.terminations);
    } catch {
      // fail-open for polling
    }
  };

  const refreshCandidates = async () => {
    try {
      const response = await getMonkeyCandidates();
      setCandidates(response.targets);
    } catch {
      // fail-open for polling
    }
  };

  const clearPinAndRelock = () => {
    setChaosPin(null);
    setPin("");
    setPinDraft("");
    setPinError("PIN expired — unlock again.");
  };

  const mutate = async (run: () => Promise<void>, rollback?: () => void) => {
    setMutationError(null);
    setToast("");
    try {
      await run();
    } catch (err) {
      rollback?.();
      if (err instanceof ApiError && err.status === 403) {
        clearPinAndRelock();
        return;
      }
      setMutationError({
        message: err instanceof Error ? err.message : "Mutation failed",
        traceId: (err as { traceId?: string })?.traceId
      });
    }
  };

  useEffect(() => {
    void refreshState();
    void refreshStatus();
    void refreshErrors();
    void refreshTerminations();
    void refreshCandidates();
  }, []);

  useEffect(() => {
    const stateTimer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void refreshState();
      void refreshStatus();
      void refreshTerminations();
      void refreshCandidates();
    }, 5000);
    const errorTimer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void refreshErrors();
    }, 3000);
    return () => {
      window.clearInterval(stateTimer);
      window.clearInterval(errorTimer);
    };
  }, [dryRunTouched, monkeyDirty, unlocked]);

  const orderedGroups = useMemo(() => {
    if (!state) return [];
    return [...state.groups].sort((a, b) => a.order - b.order);
  }, [state]);

  const scenarioById = useMemo(() => new Map(state?.scenarios.map((scenario) => [scenario.id, scenario]) ?? []), [state]);
  const candidateServices = useMemo(() => {
    return [...new Set(candidates.map((target) => target.service))].sort();
  }, [candidates]);

  const setScenarioValue = (scenarioId: string, name: string, value: unknown) => {
    setDirtyParams((prev) => ({
      ...prev,
      [scenarioId]: {
        ...(prev[scenarioId] ?? {}),
        [name]: value
      }
    }));
  };

  const currentValue = (scenario: ScenarioState, param: ParamSpec): unknown => {
    const dirty = dirtyParams[scenario.id]?.[param.name];
    if (dirty !== undefined) return dirty;
    return scenario.values[param.name] ?? param.default;
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {!unlocked ? (
        <section
          aria-label="Pin gate"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 70,
            background: "rgba(7, 21, 55, 0.45)",
            display: "grid",
            placeItems: "center",
            padding: 16
          }}
        >
          <div
            style={{
              border: "1px solid var(--color-border)",
              borderRadius: 8,
              padding: 16,
              background: "white",
              width: "min(420px, 100%)"
            }}
          >
            <h2>Unlock Chaos Lab</h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setPinError("");
                void verifyChaosPin(pinDraft)
                  .then(() => {
                    setChaosPin(pinDraft);
                    setPin(pinDraft);
                    setPinDraft("");
                  })
                  .catch((err) => setPinError(parsePinError(err)));
              }}
              style={{ display: "flex", gap: 8 }}
            >
              <input
                aria-label="Chaos PIN"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pinDraft}
                onChange={(event) => setPinDraft(event.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                Unlock
              </button>
            </form>
            {pinError ? <small style={{ color: "var(--color-danger)" }}>{pinError}</small> : null}
          </div>
        </section>
      ) : null}

      <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className="pill">mode {state?.mode ?? "-"}</span>
          <span className="pill">aws {state?.awsMode ?? "-"}</span>
          <span className="pill">env {state?.environment ?? "-"}</span>
          <span className="pill">auto-refresh on</span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setChaosPin(null);
              setPin("");
              setPinError("");
            }}
          >
            Lock
          </button>
          <div style={{ position: "relative" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setMenuOpen((prev) => !prev)}>
              Presets ▾
            </button>
            {menuOpen ? (
              <div style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", width: 420, maxWidth: "90vw", background: "#fff", border: "1px solid var(--color-border)", borderRadius: 8, padding: 10, boxShadow: "var(--shadow-card)", zIndex: 30 }}>
                {state?.presets.map((preset) => (
                  <article key={preset.id} style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 8, marginBottom: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <strong>{preset.name}</strong>
                      <span className="pill">{preset.persona}</span>
                    </div>
                    <p style={{ margin: "6px 0" }}>{preset.description}</p>
                    <small>{preset.scenarios.map((scenario) => scenario.id).join(", ")}</small>
                    <div style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ height: 36 }}
                        onClick={() => {
                          if (!window.confirm(`Apply preset "${preset.name}"? This resets all scenarios first.`)) return;
                          setMenuOpen(false);
                          void mutate(async () => {
                            const next = await applyPreset(preset.id);
                            setState(next);
                            setDirtyParams({});
                            setMonkeyDirty(false);
                            setMonkeyDraft(cloneConfig(next.monkey.config));
                            await refreshStatus();
                            await refreshTerminations();
                          });
                        }}
                      >
                        Apply
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ borderColor: "var(--color-danger)", color: "var(--color-danger)" }}
            onClick={() => {
              if (!window.confirm("Reset all chaos scenarios?")) return;
              void mutate(async () => {
                const next = await resetChaos();
                setState(next);
                setDirtyParams({});
                setMonkeyDirty(false);
                setMonkeyDraft(cloneConfig(next.monkey.config));
                await refreshStatus();
                await refreshTerminations();
              });
            }}
          >
            Reset all
          </button>
        </div>
      </div>

      {mutationError ? <ErrorBanner message={mutationError.message} traceId={mutationError.traceId} /> : null}
      {toast ? <p>{toast}</p> : null}

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16 }}>
        <div style={{ display: "grid", gap: 12 }}>
          {orderedGroups.map((group) => (
            <section key={group.id} style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12 }}>
              <h3 style={{ marginTop: 0 }}>{group.title}</h3>
              <div style={{ display: "grid", gap: 12 }}>
                {group.scenarioIds.map((id) => {
                  const scenario = scenarioById.get(id);
                  if (!scenario) return null;
                  const dirty = dirtyParams[scenario.id];
                  const bookingSvc = status?.services.find((service) => service.service === "booking-svc");
                  return (
                    <article key={scenario.id} style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 10 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                        <div>
                          <strong>{scenario.title}</strong>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                            {scenario.targetServices.map((serviceName) => {
                              const svc = status?.services.find((item) => item.service === serviceName);
                              return (
                                <span key={serviceName} className="pill">
                                  {serviceName}
                                  {svc ? ` · ${svc.runtime}/${svc.platform}` : ""}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                        <label>
                          <input
                            aria-label={`toggle-${scenario.id}`}
                            type="checkbox"
                            checked={scenario.enabled}
                            onChange={(event) => {
                              const nextEnabled = event.target.checked;
                              setState((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      scenarios: prev.scenarios.map((item) =>
                                        item.id === scenario.id ? { ...item, enabled: nextEnabled } : item
                                      )
                                    }
                                  : prev
                              );
                              void mutate(
                                async () => {
                                  const params = {
                                    ...scenario.values,
                                    ...(dirtyParams[scenario.id] ?? {})
                                  };
                                  await updateScenario(scenario.id, {
                                    enabled: nextEnabled,
                                    params
                                  });
                                  await refreshState();
                                  setDirtyParams((prev) => {
                                    const next = { ...prev };
                                    delete next[scenario.id];
                                    return next;
                                  });
                                },
                                () => {
                                  setState((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          scenarios: prev.scenarios.map((item) =>
                                            item.id === scenario.id ? { ...item, enabled: scenario.enabled } : item
                                          )
                                        }
                                      : prev
                                  );
                                }
                              );
                            }}
                            disabled={!unlocked}
                          />{" "}
                          Enabled
                        </label>
                      </div>
                      {scenario.runtimeNote ? <small>{scenario.runtimeNote}</small> : null}
                      <p style={{ marginBlock: "8px" }}>{scenario.description}</p>
                      {scenario.id === "booking-bad-deploy" && bookingSvc ? (
                        <small style={{ color: bookingSvc.version !== bookingSvc.baselineVersion ? "var(--color-warning)" : "inherit" }}>
                          Running booking-svc version: {bookingSvc.version ?? "-"} (baseline {bookingSvc.baselineVersion ?? "-"})
                        </small>
                      ) : null}
                      {scenario.params.map((param) => {
                        const value = currentValue(scenario, param);
                        const isLagDelayField = scenario.id === "kafka-consumer-lag" && param.name === "perMessageDelayMs";
                        const lagModeParam = isLagDelayField ? scenario.params.find((item) => item.name === "mode") : undefined;
                        const lagMode = lagModeParam ? String(currentValue(scenario, lagModeParam)) : "";
                        const disabled = !unlocked || (isLagDelayField && lagMode === "paused");
                        return (
                          <div key={`${scenario.id}-${param.name}`} style={{ display: "grid", gap: 4, marginBottom: 8 }}>
                            <label>
                              {param.label}
                              {param.unit ? ` (${param.unit})` : ""}
                            </label>
                            <small style={{ color: "var(--color-text-muted)" }}>default {String(param.default)}</small>
                            {param.type === "enum[]" ? (
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                                {(param.options ?? []).map((option) => {
                                  const array = (value as Array<string | number>) ?? [];
                                  const checked = array.includes(option);
                                  return (
                                    <label key={String(option)} className="pill">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(event) => {
                                          const next = new Set(array);
                                          if (event.target.checked) next.add(option);
                                          else next.delete(option);
                                          setScenarioValue(scenario.id, param.name, Array.from(next));
                                        }}
                                        disabled={disabled}
                                      />{" "}
                                      {String(option)}
                                    </label>
                                  );
                                })}
                              </div>
                            ) : param.type === "enum" ? (
                              (param.options?.length ?? 0) <= 4 ? (
                                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                  {(param.options ?? []).map((option) => (
                                    <button
                                      key={String(option)}
                                      type="button"
                                      className={String(value) === String(option) ? "btn btn-primary" : "btn btn-secondary"}
                                      style={{ height: 34 }}
                                      onClick={() => setScenarioValue(scenario.id, param.name, option)}
                                      disabled={disabled}
                                    >
                                      {String(option)}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <select
                                  value={String(value)}
                                  onChange={(event) => {
                                    const selected = param.options?.find((option) => String(option) === event.target.value);
                                    setScenarioValue(scenario.id, param.name, selected ?? event.target.value);
                                  }}
                                  disabled={disabled}
                                >
                                  {(param.options ?? []).map((option) => (
                                    <option key={String(option)} value={String(option)}>
                                      {String(option)}
                                    </option>
                                  ))}
                                </select>
                              )
                            ) : param.type === "string" ? (
                              <input
                                value={String(value ?? "")}
                                onChange={(event) => setScenarioValue(scenario.id, param.name, event.target.value)}
                                disabled={disabled}
                              />
                            ) : (
                              <div style={{ display: "flex", gap: 8 }}>
                                <input
                                  type="range"
                                  min={param.min}
                                  max={param.max}
                                  step={param.step}
                                  value={Number(value)}
                                  onChange={(event) =>
                                    setScenarioValue(
                                      scenario.id,
                                      param.name,
                                      param.type === "int"
                                        ? Number.parseInt(event.target.value, 10)
                                        : Number(event.target.value)
                                    )
                                  }
                                  disabled={disabled}
                                />
                                <input
                                  type="number"
                                  value={Number(value)}
                                  min={param.min}
                                  max={param.max}
                                  step={param.step}
                                  onChange={(event) =>
                                    setScenarioValue(
                                      scenario.id,
                                      param.name,
                                      param.type === "int"
                                        ? Number.parseInt(event.target.value, 10)
                                        : Number(event.target.value)
                                    )
                                  }
                                  disabled={disabled}
                                  style={{ width: 120 }}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={!unlocked}
                          onClick={() => {
                            for (const param of scenario.params) {
                              if (param.type === "string" && param.pattern && dirty?.[param.name]) {
                                const regex = new RegExp(param.pattern);
                                if (!regex.test(String(dirty[param.name]))) {
                                  setMutationError({ message: `${param.label} does not match required format.` });
                                  return;
                                }
                              }
                            }
                            void mutate(async () => {
                              await updateScenario(scenario.id, { params: dirtyParams[scenario.id] ?? {} });
                              await refreshState();
                              setDirtyParams((prev) => {
                                const next = { ...prev };
                                delete next[scenario.id];
                                return next;
                              });
                            });
                          }}
                        >
                          Apply
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={!unlocked}
                          onClick={() =>
                            setDirtyParams((prev) => ({
                              ...prev,
                              [scenario.id]: Object.fromEntries(scenario.params.map((param) => [param.name, param.default]))
                            }))
                          }
                        >
                          Reset to defaults
                        </button>
                        {dirty ? <span className="pill">modified</span> : null}
                        <small>
                          {scenario.enabled && scenario.activeSince
                            ? `Active since ${new Date(scenario.activeSince).toLocaleTimeString("en-SG", { hour12: false })} (${elapsed(scenario.activeSince)})`
                            : "Off"}
                        </small>
                      </div>
                      <small>{readStatusLine(status, scenario)}</small>
                      <details>
                        <summary>What to look for in Splunk</summary>
                        <ul>
                          {scenario.lookFor.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                        <span className="pill">{scenario.expectedAlert}</span>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                          {state?.observability.serviceMapUrl ? <a href={state.observability.serviceMapUrl} target="_blank" rel="noreferrer">Service map</a> : null}
                          {state?.observability.infraUrl ? <a href={state.observability.infraUrl} target="_blank" rel="noreferrer">Infrastructure</a> : null}
                          {state?.observability.aiUrl ? <a href={state.observability.aiUrl} target="_blank" rel="noreferrer">AI</a> : null}
                        </div>
                      </details>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <div style={{ display: "grid", gap: 12 }}>
          <section style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12 }}>
            <h2>Live status</h2>
            <small>Last refresh: {status?.generatedAt ? new Date(status.generatedAt).toLocaleTimeString("en-SG", { hour12: false }) : "-"}</small>
            <table>
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Status</th>
                  <th>Runtime</th>
                  <th>Version</th>
                  <th>Faults</th>
                  <th>Latency</th>
                </tr>
              </thead>
              <tbody>
                {status?.services.map((svc) => (
                  <tr key={svc.service}>
                    <td>
                      {svc.service}
                      <small style={{ display: "block" }}>
                        {svc.namespace}/{svc.platform}
                      </small>
                    </td>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 999, background: statusDotColor(svc.status), display: "inline-block" }} />
                        {svc.status}
                      </span>
                    </td>
                    <td>{svc.runtime}</td>
                    <td>
                      {svc.version}
                      {svc.baselineVersion && svc.version !== svc.baselineVersion ? (
                        <span className="pill" style={{ marginLeft: 6, borderColor: "var(--color-warning)" }}>
                          baseline {svc.baselineVersion}
                        </span>
                      ) : null}
                    </td>
                    <td>
                      {svc.activeFaults.map((fault) => (
                        <span key={fault} className="pill" style={{ marginRight: 4, borderColor: "var(--color-accent)" }}>
                          {fault}
                        </span>
                      ))}
                      {svc.expectedFaults
                        .filter((fault) => !svc.activeFaults.includes(fault))
                        .map((fault) => (
                          <span key={`exp-${fault}`} className="pill" style={{ marginRight: 4, borderStyle: "dashed" }}>
                            {fault}
                          </span>
                        ))}
                    </td>
                    <td>{svc.latencyMs ?? "-"} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {status?.lambda ? (
              <div style={{ marginTop: 10, border: "1px dashed var(--color-border)", borderRadius: 8, padding: 8 }}>
                <strong>Lambda runtime</strong>
                <p style={{ marginTop: 6 }}>
                  {status.lambda.functionName} · state {status.lambda.state ?? "-"} · mode {status.lambda.mode}
                </p>
                <p style={{ marginTop: 6 }}>
                  Reserved concurrency{" "}
                  {status.lambda.reservedConcurrency === 0 ? (
                    <span style={{ color: "var(--color-danger)" }}>0 (throttled)</span>
                  ) : (
                    status.lambda.reservedConcurrency ?? "-"
                  )}{" "}
                  · last modified {status.lambda.lastModified ?? "-"}
                </p>
              </div>
            ) : null}
          </section>

          <section style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12 }}>
            <h2>Recent errors</h2>
            {errors.length === 0 ? <p>No 5xx seen through the gateway.</p> : null}
            <div style={{ display: "grid", gap: 8 }}>
              {errors.map((event) => (
                <article key={event.id} style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 10 }}>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <span className="pill">{new Date(event.time).toLocaleTimeString("en-SG", { hour12: false })}</span>
                    <span className="pill">{event.status}</span>
                    <strong>
                      {event.method} {event.path}
                    </strong>
                  </div>
                  <small>
                    route {event.route ?? "-"} · service {event.service} · chaos {event.chaosScenario ?? "-"}
                  </small>
                  {event.traceId ? (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <TraceRef
                        traceId={event.traceId}
                        template={state?.observability.traceUrlTemplate}
                        service={event.service}
                        environment={state?.environment}
                      />
                      {state?.observability.logsUrlTemplate ? (
                        <a
                          href={makeTraceLink(state.observability.logsUrlTemplate, event.traceId, event.service, state.environment)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Logs
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          </section>
        </div>
      </div>

      <section style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12 }}>
        <h2>Chaos Monkey</h2>
        {monkeyDraft ? (
          <div style={{ display: "grid", gap: 12 }}>
            <label>
              <input
                type="checkbox"
                checked={monkeyDraft.enabled}
                onChange={(event) => {
                  setMonkeyDirty(true);
                  setMonkeyDraft((prev) => (prev ? { ...prev, enabled: event.target.checked } : prev));
                }}
              />{" "}
              Enabled
            </label>
            <label>
              <input
                type="checkbox"
                checked={monkeyDraft.leashed}
                onChange={(event) => {
                  setMonkeyDirty(true);
                  setMonkeyDraft((prev) => (prev ? { ...prev, leashed: event.target.checked } : prev));
                }}
              />{" "}
              Leashed (dry-run: log what would be terminated)
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8 }}>
              <label>
                Start hour
                <select
                  value={monkeyDraft.schedule.startHour}
                  onChange={(event) => {
                    setMonkeyDirty(true);
                    setMonkeyDraft((prev) =>
                      prev
                        ? { ...prev, schedule: { ...prev.schedule, startHour: Number(event.target.value) } }
                        : prev
                    );
                  }}
                >
                  {Array.from({ length: 24 }, (_, i) => i).map((hour) => (
                    <option key={hour} value={hour}>
                      {hour}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                End hour
                <select
                  value={monkeyDraft.schedule.endHour}
                  onChange={(event) => {
                    setMonkeyDirty(true);
                    setMonkeyDraft((prev) =>
                      prev
                        ? { ...prev, schedule: { ...prev.schedule, endHour: Number(event.target.value) } }
                        : prev
                    );
                  }}
                >
                  {Array.from({ length: 24 }, (_, i) => i + 1).map((hour) => (
                    <option key={hour} value={hour}>
                      {hour}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Timezone
                <select
                  value={monkeyDraft.schedule.timezone}
                  onChange={(event) => {
                    setMonkeyDirty(true);
                    setMonkeyDraft((prev) =>
                      prev
                        ? { ...prev, schedule: { ...prev.schedule, timezone: event.target.value } }
                        : prev
                    );
                  }}
                >
                  {["Asia/Singapore", "UTC", "Europe/London", "America/New_York", "Australia/Sydney"].map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
              <label>
                Mean time between kills (minutes)
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={monkeyDraft.meanTimeBetweenKillsMinutes}
                  onChange={(event) => {
                    setMonkeyDirty(true);
                    setMonkeyDraft((prev) =>
                      prev ? { ...prev, meanTimeBetweenKillsMinutes: Number(event.target.value) } : prev
                    );
                  }}
                />
              </label>
              <label>
                Minimum time between kills (minutes)
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={monkeyDraft.minTimeBetweenKillsMinutes}
                  onChange={(event) => {
                    setMonkeyDirty(true);
                    setMonkeyDraft((prev) =>
                      prev ? { ...prev, minTimeBetweenKillsMinutes: Number(event.target.value) } : prev
                    );
                  }}
                />
              </label>
            </div>
            <fieldset style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 8 }}>
              <legend>Grouping</legend>
              {[
                { value: "app", label: "app", note: "Select random service, then random pod." },
                { value: "stack", label: "stack", note: "Select random namespace, then random pod." },
                { value: "cluster", label: "cluster", note: "Select random pod across all targets." }
              ].map((option) => (
                <label key={option.value} style={{ display: "grid", gap: 2, marginBottom: 6 }}>
                  <span>
                    <input
                      type="radio"
                      checked={monkeyDraft.grouping === option.value}
                      onChange={() => {
                        setMonkeyDirty(true);
                        setMonkeyDraft((prev) =>
                          prev ? { ...prev, grouping: option.value as MonkeyConfig["grouping"] } : prev
                        );
                      }}
                    />{" "}
                    {option.label}
                  </span>
                  <small>{option.note}</small>
                </label>
              ))}
            </fieldset>
            <label>
              <input
                type="checkbox"
                checked={monkeyDraft.schedule.weekdaysOnly}
                onChange={(event) => {
                  setMonkeyDirty(true);
                  setMonkeyDraft((prev) =>
                    prev
                      ? { ...prev, schedule: { ...prev.schedule, weekdaysOnly: event.target.checked } }
                      : prev
                  );
                }}
              />{" "}
              Weekdays only
            </label>
            <div>
              <strong>Target namespaces</strong>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                {(["web", "core", "ai", "data"] as const).map((namespace) => {
                  const active = monkeyDraft.targetNamespaces.includes(namespace);
                  return (
                    <button
                      key={namespace}
                      type="button"
                      className={active ? "btn btn-primary" : "btn btn-secondary"}
                      style={{ height: 34 }}
                      onClick={() => {
                        setMonkeyDirty(true);
                        setMonkeyDraft((prev) => {
                          if (!prev) return prev;
                          const next = new Set(prev.targetNamespaces);
                          if (active) next.delete(namespace);
                          else next.add(namespace);
                          return { ...prev, targetNamespaces: [...next] };
                        });
                      }}
                    >
                      {namespace}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <strong>Exceptions</strong>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                {[...new Set(["chaos-control", "gateway", "web", "mssql", "mysql", "redpanda", ...candidateServices])].map((service) => {
                  const active = monkeyDraft.exceptions.includes(service);
                  return (
                    <label key={service} className="pill">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={(event) => {
                          setMonkeyDirty(true);
                          setMonkeyDraft((prev) => {
                            if (!prev) return prev;
                            const next = new Set(prev.exceptions);
                            if (event.target.checked) next.add(service);
                            else next.delete(service);
                            return { ...prev, exceptions: [...next] };
                          });
                        }}
                      />{" "}
                      {service}
                    </label>
                  );
                })}
              </div>
            </div>
            <div style={{ border: "1px dashed var(--color-border)", borderRadius: 8, padding: 10 }}>
              <strong>Runtime</strong>
              <p>
                Mode {state?.monkey.runtime.terminationMode ?? "-"} · In schedule {state?.monkey.runtime.inSchedule ? "yes" : "no"}
              </p>
              <p>
                Last kill {state?.monkey.runtime.lastKillAt ?? "-"} · Next eligible {state?.monkey.runtime.nextEligibleAt ?? "-"}
              </p>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  if (monkeyDraft.targetNamespaces.length === 0) {
                    setMutationError({ message: "Select at least one target namespace." });
                    return;
                  }
                  if (monkeyDraft.minTimeBetweenKillsMinutes > monkeyDraft.meanTimeBetweenKillsMinutes) {
                    setMutationError({ message: "Minimum time cannot exceed mean time." });
                    return;
                  }
                  void mutate(async () => {
                    await updateMonkey(monkeyDraft);
                    setMonkeyDirty(false);
                    await refreshState();
                    await refreshCandidates();
                  });
                }}
              >
                Save
              </button>
            </div>
            <div style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 10, display: "grid", gap: 8 }}>
              <strong>Unleash now</strong>
              <label>
                Target
                <select value={unleashTarget} onChange={(event) => setUnleashTarget(event.target.value)}>
                  <option value="random">Random (per grouping)</option>
                  {candidates.map((target) => (
                    <option key={`${target.namespace}/${target.service}`} value={`${target.namespace}/${target.service}`}>
                      {target.service} ({target.namespace}) · {target.pods.length} pod(s)
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={unleashDryRun}
                  onChange={(event) => {
                    setDryRunTouched(true);
                    setUnleashDryRun(event.target.checked);
                  }}
                />
                Dry-run
              </label>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ borderColor: "var(--color-danger)", color: "var(--color-danger)" }}
                onClick={() => {
                  const effectiveDryRun = dryRunTouched ? unleashDryRun : (state?.monkey.config.leashed ?? unleashDryRun);
                  if (!window.confirm(effectiveDryRun ? "Run dry-run only (no pod termination)?" : "Run live pod termination now?")) return;
                  const [namespace, service] = unleashTarget.split("/");
                  void mutate(async () => {
                    const record = await unleashMonkey({
                      service: unleashTarget === "random" ? null : service,
                      namespace: unleashTarget === "random" ? null : namespace,
                      dryRun: dryRunTouched ? unleashDryRun : null
                    });
                    setToast(`Monkey action: ${record.result} on ${record.service}.`);
                    await refreshTerminations();
                  });
                }}
              >
                Kill a random pod now
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <section style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12 }}>
        <h2>Termination log</h2>
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Trigger</th>
              <th>Grouping</th>
              <th>Namespace</th>
              <th>Service</th>
              <th>Pod</th>
              <th>Mode</th>
              <th>Result</th>
              <th>Reason</th>
              <th>Trace</th>
            </tr>
          </thead>
          <tbody>
            {terminations.map((item) => (
              <tr key={item.id}>
                <td>{new Date(item.time).toLocaleTimeString("en-SG", { hour12: false })}</td>
                <td>{item.trigger}</td>
                <td>{item.grouping}</td>
                <td>{item.namespace}</td>
                <td>{item.service}</td>
                <td>{item.pod}</td>
                <td>{item.mode}</td>
                <td style={{ color: resultColor(item.result) }}>{item.result}</td>
                <td>{item.reason}</td>
                <td>
                  {item.traceId ? (
                    <TraceRef
                      traceId={item.traceId}
                      template={state?.observability.traceUrlTemplate}
                      service={item.service}
                      environment={state?.environment}
                    />
                  ) : (
                    "-"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
