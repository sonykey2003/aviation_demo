const sgdFormatter = new Intl.NumberFormat("en-SG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatSGD(value: number): string {
  return `SGD ${sgdFormatter.format(value)}`;
}

export function formatMiles(value: number): string {
  return `${new Intl.NumberFormat("en-SG").format(value)} miles`;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

export function formatLocalTime(isoWithOffset: string): string {
  const match = isoWithOffset.match(/T(\d{2}:\d{2})/);
  return match?.[1] ?? isoWithOffset;
}

export function formatDateLabel(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("en-SG", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}
