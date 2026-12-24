function hex(bytes) {
  let out = "";
  for (let i = 0; i < bytes; i += 1) {
    out += Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, "0");
  }
  return out;
}

export function newTraceparent() {
  const traceId = hex(16);
  const spanId = hex(8);
  return `00-${traceId}-${spanId}-01`;
}

