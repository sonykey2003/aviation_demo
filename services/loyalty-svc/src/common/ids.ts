import { randomBytes } from "node:crypto";

const BASE32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function toBase32(value: bigint, width: number): string {
  let current = value;
  let output = "";
  for (let i = 0; i < width; i += 1) {
    const index = Number(current & 31n);
    output = BASE32[index] + output;
    current >>= 5n;
  }
  return output;
}

function randomBase32(width: number): string {
  const bytes = randomBytes(width);
  let output = "";
  for (let i = 0; i < width; i += 1) {
    output += BASE32[bytes[i] % BASE32.length];
  }
  return output;
}

function generateId(prefix: string): string {
  const timePart = toBase32(BigInt(Date.now()), 9);
  const randomPart = randomBase32(16);
  return `${prefix}${timePart}${randomPart}`;
}

export function newActivityId(): string {
  return generateId("A");
}

export function newRedemptionId(): string {
  return generateId("R");
}
