import { Preset } from "./types";

export const PRESETS: Preset[] = [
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
      {
        id: "gateway-latency-errors",
        params: { latencyMs: 800, errorRate: 0, routes: ["flights"] }
      },
      { id: "kafka-consumer-lag", params: { mode: "slow", perMessageDelayMs: 8000 } }
    ]
  },
  {
    id: "p5-digital-experience",
    name: "P.5 Digital experience — redemption journey degraded",
    persona: "P.5",
    description: "Frontend/API pain during redemption and booking.",
    scenarios: [
      {
        id: "gateway-latency-errors",
        params: {
          latencyMs: 2500,
          errorRate: 0.2,
          statusCode: 503,
          routes: ["loyalty"]
        }
      },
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
];
