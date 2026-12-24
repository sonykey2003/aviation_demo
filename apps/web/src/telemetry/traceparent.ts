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

function isAllZero(hex: string): boolean {
  return /^0+$/.test(hex);
}

export function createTraceparent(): { traceId: string; spanId: string; traceparent: string } {
  let traceId = randomHex(16);
  let spanId = randomHex(8);
  if (isAllZero(traceId)) traceId = `1${traceId.slice(1)}`;
  if (isAllZero(spanId)) spanId = `1${spanId.slice(1)}`;
  return {
    traceId,
    spanId,
    traceparent: `00-${traceId}-${spanId}-01`
  };
}
