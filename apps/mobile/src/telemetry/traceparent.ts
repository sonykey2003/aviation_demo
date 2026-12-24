import * as Crypto from "expo-crypto";

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function getRandomBytes(length: number): Promise<Uint8Array> {
  const bytes = Crypto.getRandomBytes(length);
  return bytes;
}

export async function randomHex(byteLength: number): Promise<string> {
  const bytes = await getRandomBytes(byteLength);
  return bytesToHex(bytes);
}

export async function createTraceparent(): Promise<{
  traceId: string;
  spanId: string;
  traceparent: string;
}> {
  let traceId = await randomHex(16);
  let spanId = await randomHex(8);
  if (/^0+$/.test(traceId)) {
    traceId = "1".padStart(32, "0");
  }
  if (/^0+$/.test(spanId)) {
    spanId = "1".padStart(16, "0");
  }
  return {
    traceId,
    spanId,
    traceparent: `00-${traceId}-${spanId}-01`,
  };
}
