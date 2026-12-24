let sessionId: string | null = null;
let memberId: string | null = null;

function randomHex(bytes: number): string {
  const buffer = new Uint8Array(bytes);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(buffer);
  } else {
    for (let i = 0; i < bytes; i += 1) {
      buffer[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(buffer, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function getSessionId(): string {
  if (!sessionId) {
    sessionId = randomHex(8);
  }
  return sessionId;
}

export function setTelemetryMemberId(id: string | null): void {
  memberId = id;
}

export function getTelemetryMemberId(): string | null {
  return memberId;
}
