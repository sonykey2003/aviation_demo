const sgdFormatter = new Intl.NumberFormat("en-SG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const sgtDateFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Singapore" });

export function formatSGD(value: number): string {
  return `SGD ${sgdFormatter.format(value)}`;
}

export function formatMiles(value: number): string {
  return `${new Intl.NumberFormat("en-SG").format(value)} miles`;
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins}m`;
}

export function formatIsoOffsetTime(localIsoWithOffset: string): string {
  const match = localIsoWithOffset.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : localIsoWithOffset;
}

export function formatDateChip(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return d.toLocaleDateString("en-SG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC"
  });
}

export function todayInSingapore(): string {
  return sgtDateFormatter.format(new Date());
}

export function addIsoDateDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map((part) => Number.parseInt(part, 10));
  const base = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}
