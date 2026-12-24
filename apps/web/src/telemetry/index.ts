import { initMiniTracer } from "./miniTracer";
import { initSplunkRum } from "./splunkRum";

export function initTelemetry(): void {
  initMiniTracer();
  void initSplunkRum();
}

export { startClientSpan, recordRouteChange, flushQueue } from "./miniTracer";
export { setTelemetryMemberId, getSessionId } from "./session";
