import { ScenarioDefinition } from "./types";

export const GROUPS: Array<{ id: string; title: string; order: number; scenarioIds: string[] }> = [
  { id: "slow-sql", title: "Slow SQL · booking-svc", order: 1, scenarioIds: ["booking-slow-sql"] },
  { id: "gateway", title: "Gateway latency & 5xx", order: 2, scenarioIds: ["gateway-latency-errors"] },
  {
    id: "kafka",
    title: "Kafka lag & poison messages",
    order: 3,
    scenarioIds: ["kafka-consumer-lag", "kafka-poison-message"]
  },
  {
    id: "lambda",
    title: "Lambda throttling & cold starts",
    order: 4,
    scenarioIds: ["lambda-throttle", "lambda-cold-start"]
  },
  {
    id: "llm",
    title: "AI assistant · LLM faults",
    order: 5,
    scenarioIds: ["llm-timeout", "llm-retry-loop", "llm-token-spike"]
  },
  {
    id: "loyalty-pod",
    title: "loyalty-svc memory leak & CrashLoop",
    order: 6,
    scenarioIds: ["loyalty-memory-leak", "loyalty-crashloop"]
  },
  {
    id: "bad-deploy",
    title: "Bad deploy · booking-svc",
    order: 7,
    scenarioIds: ["booking-bad-deploy"]
  },
  {
    id: "legacy-vm",
    title: "legacy-fares VM · CPU & errors",
    order: 8,
    scenarioIds: ["legacy-fares-cpu", "legacy-fares-errors"]
  }
];

export const SCENARIOS: ScenarioDefinition[] = [
  {
    id: "booking-slow-sql",
    group: "slow-sql",
    title: "Slow SQL in booking-svc",
    description: "Adds a real WAITFOR DELAY on MSSQL before flight-search and booking queries.",
    targetServices: ["booking-svc"],
    flagKey: "slowSql",
    params: [
      { name: "delayMs", label: "Delay", type: "int", min: 100, max: 10000, step: 100, default: 2500, unit: "ms" },
      {
        name: "probability",
        label: "Probability",
        type: "float",
        min: 0,
        max: 1,
        step: 0.05,
        default: 0.5
      }
    ],
    lookFor: [
      "APM: booking-svc latency up; trace waterfall shows a long `mssql` DB span (`WAITFOR DELAY`); Database Query Performance lists the statement; spans carry `chaos.scenario=booking-slow-sql`."
    ],
    expectedAlert: "booking-svc p90 latency > 2 s (5 min)"
  },
  {
    id: "gateway-latency-errors",
    group: "gateway",
    title: "Gateway latency and 5xx injection",
    description: "Kong adds latency and/or returns 5xx on selected routes before proxying.",
    targetServices: ["gateway"],
    flagKey: "latencyErrors",
    params: [
      { name: "latencyMs", label: "Latency", type: "int", min: 0, max: 10000, step: 100, default: 1500, unit: "ms" },
      {
        name: "latencyProbability",
        label: "Latency probability",
        type: "float",
        min: 0,
        max: 1,
        step: 0.05,
        default: 1
      },
      { name: "errorRate", label: "Error rate", type: "float", min: 0, max: 1, step: 0.05, default: 0.1 },
      { name: "statusCode", label: "Status code", type: "enum", options: [500, 502, 503, 504], default: 503 },
      {
        name: "routes",
        label: "Routes",
        type: "enum[]",
        options: ["flights", "bookings", "fares", "loyalty", "checkin", "assistant"],
        default: ["flights", "bookings"]
      }
    ],
    lookFor: [
      "APM service map: gateway errors with healthy upstreams; trace shows gateway span with `chaos.injected=true` and no child; RUM shows failed fetches linked via `Server-Timing`."
    ],
    expectedAlert: "gateway 5xx rate > 5 % or p90 > 1.5 s"
  },
  {
    id: "kafka-consumer-lag",
    group: "kafka",
    title: "Kafka consumer lag",
    description: "notify-worker processes slowly or pauses consumption.",
    targetServices: ["notify-worker"],
    flagKey: "consumerLag",
    params: [
      { name: "mode", label: "Mode", type: "enum", options: ["slow", "paused"], default: "slow" },
      {
        name: "perMessageDelayMs",
        label: "Per message delay",
        type: "int",
        min: 0,
        max: 30000,
        step: 500,
        default: 5000,
        unit: "ms"
      }
    ],
    lookFor: [
      "Kafka consumer-group lag metric for `notify-worker` grows; check-in traces end at the producer span; boarding passes stay PENDING."
    ],
    expectedAlert: "Consumer lag > 50 messages for 2 min"
  },
  {
    id: "kafka-poison-message",
    group: "kafka",
    title: "Kafka poison message",
    description: "checkin-svc publishes malformed checkin.completed events.",
    targetServices: ["checkin-svc"],
    flagKey: "poisonMessage",
    params: [
      { name: "probability", label: "Probability", type: "float", min: 0, max: 1, step: 0.05, default: 0.3 },
      {
        name: "kind",
        label: "Poison kind",
        type: "enum",
        options: ["malformed-json", "missing-fields"],
        default: "malformed-json"
      }
    ],
    lookFor: [
      "notify-worker error spans `ValidationError`; DLQ topic receives records; header `chaos-scenario` visible on spans."
    ],
    expectedAlert: "notify-worker error rate > 0 / DLQ messages > 0"
  },
  {
    id: "lambda-throttle",
    group: "lambda",
    title: "Lambda throttle",
    description: "AWS: reserved concurrency set to 0; local: runner simulates throttling.",
    targetServices: ["boarding-pass-lambda"],
    flagKey: "throttle",
    runtimeNote: "AWS: real API call · local: simulated",
    params: [],
    lookFor: [
      "CloudWatch/Infra: Lambda `Throttles` > 0, SQS `ApproximateAgeOfOldestMessage` rising; boarding passes delayed."
    ],
    expectedAlert: "Lambda throttles > 0 (1 min)"
  },
  {
    id: "lambda-cold-start",
    group: "lambda",
    title: "Lambda cold starts",
    description: "Forces new execution environments by changing an env var on an interval.",
    targetServices: ["boarding-pass-lambda"],
    flagKey: "coldStart",
    runtimeNote: "AWS: function config updates · local runner: module reload",
    params: [
      {
        name: "intervalSeconds",
        label: "Interval",
        type: "int",
        min: 30,
        max: 600,
        step: 30,
        default: 60,
        unit: "s"
      },
      {
        name: "coldStartDelayMs",
        label: "Cold start delay",
        type: "int",
        min: 0,
        max: 10000,
        step: 250,
        default: 1500,
        unit: "ms"
      }
    ],
    lookFor: [
      "Lambda spans with `faas.coldstart=true`, longer init duration; `chaos.scenario=lambda-cold-start`."
    ],
    expectedAlert: "Lambda p90 duration > 2× baseline"
  },
  {
    id: "llm-timeout",
    group: "llm",
    title: "LLM timeout",
    description: "assistant-svc uses a very short LLM timeout.",
    targetServices: ["assistant-svc"],
    flagKey: "llmTimeout",
    params: [
      { name: "timeoutMs", label: "Timeout", type: "int", min: 50, max: 10000, step: 50, default: 250, unit: "ms" },
      { name: "probability", label: "Probability", type: "float", min: 0, max: 1, step: 0.05, default: 1 }
    ],
    lookFor: ["AI traces: `chat` spans ERROR `error.type=timeout`; assistant 504s."],
    expectedAlert: "assistant-svc error rate > 10 %"
  },
  {
    id: "llm-retry-loop",
    group: "llm",
    title: "LLM retry loop",
    description: "assistant-svc treats every LLM response as invalid and retries.",
    targetServices: ["assistant-svc"],
    flagKey: "llmRetryLoop",
    params: [
      { name: "maxRetries", label: "Max retries", type: "int", min: 1, max: 10, default: 5 },
      { name: "backoffMs", label: "Backoff", type: "int", min: 0, max: 5000, step: 100, default: 200, unit: "ms" }
    ],
    lookFor: [
      "One trace with N `chat` spans; tokens and cost per request multiply; `degraded=true`."
    ],
    expectedAlert: "LLM calls per request > 3 / cost per request spike"
  },
  {
    id: "llm-token-spike",
    group: "llm",
    title: "LLM token spike",
    description: "Prompt context inflated by `multiplier`.",
    targetServices: ["assistant-svc"],
    flagKey: "llmTokenSpike",
    params: [{ name: "multiplier", label: "Multiplier", type: "int", min: 2, max: 50, default: 20 }],
    lookFor: [
      "`gen_ai.usage.input_tokens` jump; `gen_ai.usage.cost_usd` up; Agent Observability cost charts."
    ],
    expectedAlert: "Input tokens per request > 5× baseline"
  },
  {
    id: "loyalty-memory-leak",
    group: "loyalty-pod",
    title: "Loyalty memory leak",
    description: "loyalty-svc retains memory at a fixed rate until OOMKilled.",
    targetServices: ["loyalty-svc"],
    flagKey: "memoryLeak",
    params: [{ name: "mbPerMinute", label: "Leak rate", type: "int", min: 1, max: 200, default: 30, unit: "MiB/min" }],
    lookFor: [
      "K8s: container memory climbing to limit, OOMKilled restarts; APM: GC/heap metrics; spans tagged while active."
    ],
    expectedAlert: "Container memory > 80 % of limit / OOMKilled"
  },
  {
    id: "loyalty-crashloop",
    group: "loyalty-pod",
    title: "Loyalty CrashLoop",
    description: "loyalty-svc exits shortly after startup while enabled.",
    targetServices: ["loyalty-svc"],
    flagKey: "crashLoop",
    params: [
      { name: "exitCode", label: "Exit code", type: "int", min: 1, max: 255, default: 1 },
      { name: "delayMs", label: "Delay", type: "int", min: 0, max: 10000, step: 500, default: 2000, unit: "ms" }
    ],
    lookFor: [
      "K8s: CrashLoopBackOff, restart count; StraitsMiles requests 502 at gateway; last log line before exit."
    ],
    expectedAlert: "Pod restarts > 3 in 10 min"
  },
  {
    id: "booking-bad-deploy",
    group: "bad-deploy",
    title: "Booking bad deploy",
    description: "booking-svc restarts as `service.version=2.0.1-bad` with higher error rate and latency.",
    targetServices: ["booking-svc"],
    flagKey: "badDeploy",
    params: [
      {
        name: "version",
        label: "Bad version",
        type: "string",
        pattern: "^[0-9]+\\.[0-9]+\\.[0-9]+(-[a-z0-9.]+)?$",
        default: "2.0.1-bad"
      },
      { name: "errorRate", label: "Error rate", type: "float", min: 0, max: 1, step: 0.05, default: 0.3 },
      { name: "extraLatencyMs", label: "Extra latency", type: "int", min: 0, max: 5000, step: 100, default: 300, unit: "ms" }
    ],
    lookFor: [
      "APM: errors start exactly at the version change; filter/compare by `service.version`; K8s rollout event."
    ],
    expectedAlert: "booking-svc error rate > 10 % after deploy"
  },
  {
    id: "legacy-fares-cpu",
    group: "legacy-vm",
    title: "Legacy fares CPU spike",
    description: "Busy-loop threads on the legacy VM.",
    targetServices: ["legacy-fares"],
    flagKey: "cpuSpike",
    params: [
      { name: "threads", label: "Threads", type: "int", min: 1, max: 4, default: 1 },
      { name: "dutyPercent", label: "Duty cycle", type: "int", min: 10, max: 100, step: 5, default: 90, unit: "%" }
    ],
    lookFor: [
      "Infra: VM CPU near 100 %, process `LegacyFares` top CPU; fares quote latency; host↔service correlation."
    ],
    expectedAlert: "VM CPU > 85 % for 5 min"
  },
  {
    id: "legacy-fares-errors",
    group: "legacy-vm",
    title: "Legacy fares errors",
    description: "legacy-fares returns 5xx for a fraction of quote/deals requests.",
    targetServices: ["legacy-fares"],
    flagKey: "errors",
    params: [
      { name: "errorRate", label: "Error rate", type: "float", min: 0, max: 1, step: 0.05, default: 0.3 },
      { name: "statusCode", label: "Status code", type: "enum", options: [500, 503], default: 500 }
    ],
    lookFor: [
      "APM: legacy-fares errors propagate as booking-svc 502 `UPSTREAM_ERROR`; trace crosses k8s → VM."
    ],
    expectedAlert: "legacy-fares error rate > 10 %"
  }
];

export const scenarioById = new Map(SCENARIOS.map((scenario) => [scenario.id, scenario]));
