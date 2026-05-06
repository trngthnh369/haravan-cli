export function median(sortedAsc: number[]): number | null {
  if (!sortedAsc.length) return null;
  const mid = Math.floor(sortedAsc.length / 2);
  if (sortedAsc.length % 2 === 0) {
    return ((sortedAsc[mid - 1] ?? 0) + (sortedAsc[mid] ?? 0)) / 2;
  }
  return sortedAsc[mid] ?? 0;
}

export function p90(sortedAsc: number[]): number | null {
  if (!sortedAsc.length) return null;
  const idx = Math.floor(sortedAsc.length * 0.9);
  return sortedAsc[Math.min(idx, sortedAsc.length - 1)] ?? 0;
}

export function pctChange(next: number, prev: number): number | null {
  if (prev === 0) return null;
  return Math.round(((next - prev) / prev) * 10000) / 100;
}

export function priorPeriodIso(fromIso: string, toIso: string): { from: string; to: string } {
  const fromMs = new Date(fromIso).getTime();
  const toMs = new Date(toIso).getTime();
  const length = toMs - fromMs;
  return {
    from: new Date(fromMs - length).toISOString(),
    to: new Date(toMs - length).toISOString(),
  };
}

export function hoursBetween(a: string | null | undefined, b: string | null | undefined): number | null {
  if (!a || !b) return null;
  const diff = new Date(b).getTime() - new Date(a).getTime();
  return diff < 0 ? null : Math.round((diff / 3_600_000) * 100) / 100;
}

export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}
