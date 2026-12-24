import type { ChaosState } from "../api/types";

const updatedAt = "2026-12-24T01:00:00.000Z";

function scenarioState<T extends ChaosState["scenarios"][number]>(
  base: Omit<T, "enabled" | "values" | "activeSince" | "updatedAt" | "updatedBy">,
  values: Record<string, unknown>
): T {
  return {
    ...(base as T),
    enabled: false,
    values,
    activeSince: null,
    updatedAt,
    updatedBy: "chaos-lab"
  };
}

export const chaosStateFixture: ChaosState = {
  revision: 1,
  updatedAt,
  mode: "compose",
  awsMode: "local",
  environment: "non-prod",
  groups: [
    { id: "slow-sql", title: "Slow SQL · booking-svc", order: 1, scenarioIds: ["booking-slow-sql"] },
    { id: "gateway", title: "Gateway latency & 5xx", order: 2, scenarioIds: ["gateway-latency-errors"] },
    { id: "kafka", title: "Kafka lag & poison messages", order: 3, scenarioIds: ["kafka-consumer-lag", "kafka-poison-message"] },
    { id: "lambda", title: "Lambda throttling & cold starts", order: 4, scenarioIds: ["lambda-throttle", "lambda-cold-start"] },
    { id: "llm", title: "AI assistant · LLM faults", order: 5, scenarioIds: ["llm-timeout", "llm-retry-loop", "llm-token-spike"] },
    { id: "loyalty-pod", title: "loyalty-svc memory leak & CrashLoop", order: 6, scenarioIds: ["loyalty-memory-leak", "loyalty-crashloop"] },
    { id: "bad-deploy", title: "Bad deploy · booking-svc", order: 7, scenarioIds: ["booking-bad-deploy"] },
    { id: "legacy-vm", title: "legacy-fares VM · CPU & errors", order: 8, scenarioIds: ["legacy-fares-cpu", "legacy-fares-errors"] }
  ],
  scenarios: [
    scenarioState(
      {
        id: "booking-slow-sql",
        group: "slow-sql",
        title: "Slow SQL in booking-svc",
        description: "Adds a real WAITFOR DELAY on MSSQL before flight-search and booking queries.",
        targetServices: ["booking-svc"],
        flagKey: "slowSql",
        params: [
          { name: "delayMs", label: "Delay", type: "int", min: 100, max: 10000, step: 100, default: 2500, unit: "ms" },
          { name: "probability", label: "Probability", type: "float", min: 0, max: 1, step: 0.05, default: 0.5 }
        ],
        lookFor: ["booking-svc latency", "Long mssql DB span", "chaos.scenario=booking-slow-sql"],
        expectedAlert: "booking-svc p90 latency > 2 s (5 min)"
      },
      { delayMs: 2500, probability: 0.5 }
    ),
    scenarioState(
      {
        id: "gateway-latency-errors",
        group: "gateway",
        title: "Gateway latency and 5xx injection",
        description: "Kong adds latency and/or returns 5xx before proxying.",
        targetServices: ["gateway"],
        flagKey: "latencyErrors",
        params: [
          { name: "latencyMs", label: "Latency", type: "int", min: 0, max: 10000, step: 100, default: 1500, unit: "ms" },
          { name: "latencyProbability", label: "Latency probability", type: "float", min: 0, max: 1, step: 0.05, default: 1 },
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
        lookFor: ["gateway errors", "RUM fetch failures", "chaos.injected=true in gateway"],
        expectedAlert: "gateway 5xx rate > 5 % or p90 > 1.5 s"
      },
      { latencyMs: 1500, latencyProbability: 1, errorRate: 0.1, statusCode: 503, routes: ["flights", "bookings"] }
    ),
    scenarioState(
      {
        id: "kafka-consumer-lag",
        group: "kafka",
        title: "Kafka consumer lag",
        description: "notify-worker processes slowly or pauses consumption.",
        targetServices: ["notify-worker"],
        flagKey: "consumerLag",
        params: [
          { name: "mode", label: "Mode", type: "enum", options: ["slow", "paused"], default: "slow" },
          { name: "perMessageDelayMs", label: "Per message delay", type: "int", min: 0, max: 30000, step: 500, default: 5000, unit: "ms" }
        ],
        lookFor: ["Consumer lag grows", "Boarding passes stay PENDING"],
        expectedAlert: "Consumer lag > 50 messages for 2 min"
      },
      { mode: "slow", perMessageDelayMs: 5000 }
    ),
    scenarioState(
      {
        id: "kafka-poison-message",
        group: "kafka",
        title: "Kafka poison message",
        description: "checkin-svc publishes malformed checkin.completed events.",
        targetServices: ["checkin-svc"],
        flagKey: "poisonMessage",
        params: [
          { name: "probability", label: "Probability", type: "float", min: 0, max: 1, step: 0.05, default: 0.3 },
          { name: "kind", label: "Poison kind", type: "enum", options: ["malformed-json", "missing-fields"], default: "malformed-json" }
        ],
        lookFor: ["notify-worker ValidationError", "DLQ messages > 0"],
        expectedAlert: "notify-worker error rate > 0 / DLQ messages > 0"
      },
      { probability: 0.3, kind: "malformed-json" }
    ),
    scenarioState(
      {
        id: "lambda-throttle",
        group: "lambda",
        title: "Lambda throttle",
        description: "AWS mode sets reserved concurrency to 0; local mode simulates throttle.",
        targetServices: ["boarding-pass-lambda"],
        flagKey: "throttle",
        runtimeNote: "AWS: real API call · local: simulated",
        params: [],
        lookFor: ["Lambda Throttles metric", "SQS message age rises"],
        expectedAlert: "Lambda throttles > 0 (1 min)"
      },
      {}
    ),
    scenarioState(
      {
        id: "lambda-cold-start",
        group: "lambda",
        title: "Lambda cold starts",
        description: "Forces new execution environments by changing an env var on an interval.",
        targetServices: ["boarding-pass-lambda"],
        flagKey: "coldStart",
        runtimeNote: "AWS: function config updates · local runner: module reload",
        params: [
          { name: "intervalSeconds", label: "Interval", type: "int", min: 30, max: 600, step: 30, default: 60, unit: "s" },
          { name: "coldStartDelayMs", label: "Cold start delay", type: "int", min: 0, max: 10000, step: 250, default: 1500, unit: "ms" }
        ],
        lookFor: ["faas.coldstart=true", "Lambda duration increase"],
        expectedAlert: "Lambda p90 duration > 2× baseline"
      },
      { intervalSeconds: 60, coldStartDelayMs: 1500 }
    ),
    scenarioState(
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
        lookFor: ["chat spans timeout", "assistant 504 responses"],
        expectedAlert: "assistant-svc error rate > 10 %"
      },
      { timeoutMs: 250, probability: 1 }
    ),
    scenarioState(
      {
        id: "llm-retry-loop",
        group: "llm",
        title: "LLM retry loop",
        description: "assistant-svc retries every response as invalid.",
        targetServices: ["assistant-svc"],
        flagKey: "llmRetryLoop",
        params: [
          { name: "maxRetries", label: "Max retries", type: "int", min: 1, max: 10, default: 5 },
          { name: "backoffMs", label: "Backoff", type: "int", min: 0, max: 5000, step: 100, default: 200, unit: "ms" }
        ],
        lookFor: ["many chat spans per request", "cost spikes"],
        expectedAlert: "LLM calls per request > 3"
      },
      { maxRetries: 5, backoffMs: 200 }
    ),
    scenarioState(
      {
        id: "llm-token-spike",
        group: "llm",
        title: "LLM token spike",
        description: "assistant-svc inflates prompt context by a multiplier.",
        targetServices: ["assistant-svc"],
        flagKey: "llmTokenSpike",
        params: [{ name: "multiplier", label: "Multiplier", type: "int", min: 2, max: 50, default: 20 }],
        lookFor: ["input token usage jumps", "cost per request rises"],
        expectedAlert: "Input tokens per request > 5× baseline"
      },
      { multiplier: 20 }
    ),
    scenarioState(
      {
        id: "loyalty-memory-leak",
        group: "loyalty-pod",
        title: "Loyalty memory leak",
        description: "loyalty-svc allocates memory every second until disabled.",
        targetServices: ["loyalty-svc"],
        flagKey: "memoryLeak",
        params: [{ name: "mbPerMinute", label: "Leak rate", type: "int", min: 1, max: 200, default: 30, unit: "MiB/min" }],
        lookFor: ["Container memory climbing", "OOMKilled restarts"],
        expectedAlert: "Container memory > 80% of limit / OOMKilled"
      },
      { mbPerMinute: 30 }
    ),
    scenarioState(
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
        lookFor: ["CrashLoopBackOff", "gateway 502 for loyalty routes"],
        expectedAlert: "Pod restarts > 3 in 10 min"
      },
      { exitCode: 1, delayMs: 2000 }
    ),
    scenarioState(
      {
        id: "booking-bad-deploy",
        group: "bad-deploy",
        title: "Booking bad deploy",
        description: "booking-svc shifts to a bad service.version and injects errors/latency.",
        targetServices: ["booking-svc"],
        flagKey: "badDeploy",
        params: [
          { name: "version", label: "Bad version", type: "string", pattern: "^[0-9]+\\.[0-9]+\\.[0-9]+(-[a-z0-9.]+)?$", default: "2.0.1-bad" },
          { name: "errorRate", label: "Error rate", type: "float", min: 0, max: 1, step: 0.05, default: 0.3 },
          { name: "extraLatencyMs", label: "Extra latency", type: "int", min: 0, max: 5000, step: 100, default: 300, unit: "ms" }
        ],
        lookFor: ["Errors begin at version change", "service.version can be filtered"],
        expectedAlert: "booking-svc error rate > 10 % after deploy"
      },
      { version: "2.0.1-bad", errorRate: 0.3, extraLatencyMs: 300 }
    ),
    scenarioState(
      {
        id: "legacy-fares-cpu",
        group: "legacy-vm",
        title: "Legacy fares CPU spike",
        description: "Busy-loop threads saturate CPU on the VM workload.",
        targetServices: ["legacy-fares"],
        flagKey: "cpuSpike",
        params: [
          { name: "threads", label: "Threads", type: "int", min: 1, max: 4, default: 1 },
          { name: "dutyPercent", label: "Duty cycle", type: "int", min: 10, max: 100, step: 5, default: 90, unit: "%" }
        ],
        lookFor: ["VM CPU near 100%", "Fares quote latency increase"],
        expectedAlert: "VM CPU > 85 % for 5 min"
      },
      { threads: 1, dutyPercent: 90 }
    ),
    scenarioState(
      {
        id: "legacy-fares-errors",
        group: "legacy-vm",
        title: "Legacy fares errors",
        description: "legacy-fares returns 5xx for a portion of quote/deals requests.",
        targetServices: ["legacy-fares"],
        flagKey: "errors",
        params: [
          { name: "errorRate", label: "Error rate", type: "float", min: 0, max: 1, step: 0.05, default: 0.3 },
          { name: "statusCode", label: "Status code", type: "enum", options: [500, 503], default: 500 }
        ],
        lookFor: ["legacy-fares errors", "booking-svc UPSTREAM_ERROR responses"],
        expectedAlert: "legacy-fares error rate > 10 %"
      },
      { errorRate: 0.3, statusCode: 500 }
    )
  ],
  presets: [
    {
      id: "p3-infrastructure",
      name: "P.3 Infrastructure — pod crash, VM CPU, Lambda throttle",
      persona: "P.3",
      description: "Infrastructure resilience faults across pod, VM, and Lambda.",
      scenarios: [
        { id: "loyalty-crashloop", params: {} },
        { id: "legacy-fares-cpu", params: { dutyPercent: 90 } },
        { id: "lambda-throttle", params: {} }
      ]
    },
    {
      id: "p4-apm",
      name: "P.4 APM — slow SQL, gateway latency, Kafka lag",
      persona: "P.4",
      description: "Classic tracing story with DB slowness and async lag.",
      scenarios: [
        { id: "booking-slow-sql", params: { delayMs: 2500, probability: 0.6 } },
        { id: "gateway-latency-errors", params: { latencyMs: 800, errorRate: 0, routes: ["flights"] } },
        { id: "kafka-consumer-lag", params: { mode: "slow", perMessageDelayMs: 8000 } }
      ]
    },
    {
      id: "p5-digital-experience",
      name: "P.5 Digital experience — redemption journey degraded",
      persona: "P.5",
      description: "Frontend/API pain during redemption and booking.",
      scenarios: [
        { id: "gateway-latency-errors", params: { latencyMs: 2500, errorRate: 0.2, statusCode: 503, routes: ["loyalty"] } },
        { id: "booking-bad-deploy", params: { errorRate: 0.3 } }
      ]
    },
    {
      id: "p6-ai",
      name: "P.6 AI observability — token spike and retry loop",
      persona: "P.6",
      description: "AI assistant cost and reliability degradation.",
      scenarios: [
        { id: "llm-token-spike", params: { multiplier: 20 } },
        { id: "llm-retry-loop", params: { maxRetries: 4, backoffMs: 200 } }
      ]
    }
  ],
  monkey: {
    config: {
      enabled: false,
      leashed: true,
      schedule: { startHour: 9, endHour: 17, timezone: "Asia/Singapore", weekdaysOnly: true },
      meanTimeBetweenKillsMinutes: 10,
      minTimeBetweenKillsMinutes: 3,
      grouping: "app",
      targetNamespaces: ["core", "ai"],
      exceptions: ["chaos-control", "gateway", "web", "mssql", "mysql", "redpanda"]
    },
    runtime: {
      terminationMode: "simulated",
      inSchedule: true,
      lastKillAt: null,
      nextEligibleAt: null,
      tickSeconds: 30
    }
  },
  observability: {
    traceUrlTemplate: "https://trace.local/{trace_id}?svc={service}&env={environment}",
    logsUrlTemplate: "https://logs.local/{trace_id}",
    serviceMapUrl: "https://splunk.local/apm/service-map",
    infraUrl: "https://splunk.local/infra",
    rumUrl: "https://splunk.local/rum",
    aiUrl: "https://splunk.local/ai"
  }
};

export const statusFixture = {
  generatedAt: "2026-12-24T01:02:03.456Z",
  mode: "compose",
  services: [
    {
      service: "booking-svc",
      namespace: "core",
      runtime: "java",
      platform: "compose",
      url: "http://booking-svc:8081/healthz",
      reachable: true,
      httpStatus: 200,
      latencyMs: 52,
      status: "ok",
      version: "1.4.2",
      baselineVersion: "1.4.2",
      activeFaults: [],
      expectedFaults: [],
      error: null
    }
  ],
  lambda: {
    functionName: "straits-air-boarding-pass",
    mode: "local",
    reservedConcurrency: null,
    lastModified: null,
    state: "Active",
    error: null
  }
} as const;

export const errorEventsFixture = {
  errors: [
    {
      id: "e_1",
      time: "2026-12-24T01:02:03.456Z",
      method: "GET",
      path: "/api/flights/search",
      route: "flights",
      status: 503,
      traceId: "4bf92f3577b34da6a3ce929d0e0e4736",
      service: "gateway",
      latencyMs: 1200,
      chaosScenario: "gateway-latency-errors",
      source: "gateway"
    }
  ]
};

export const terminationsFixture = {
  terminations: [
    {
      id: "t_1",
      time: "2026-12-24T01:30:00.000Z",
      trigger: "manual",
      grouping: "app",
      namespace: "core",
      service: "loyalty-svc",
      pod: "loyalty-svc-sim",
      mode: "simulated",
      result: "simulated",
      reason: "manual",
      traceId: "4bf92f3577b34da6a3ce929d0e0e4736"
    }
  ]
};
