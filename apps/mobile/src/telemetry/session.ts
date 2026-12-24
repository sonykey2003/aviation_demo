import { randomHex } from "./traceparent";

let sessionId: string | null = null;
let memberId: string | null = null;

export async function getSessionId(): Promise<string> {
  if (!sessionId) {
    sessionId = await randomHex(8);
  }
  return sessionId;
}

export function setTelemetryMemberId(value: string | null): void {
  memberId = value;
}

export function getTelemetryMemberId(): string | null {
  return memberId;
}
