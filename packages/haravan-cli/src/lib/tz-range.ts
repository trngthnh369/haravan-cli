/**
 * Timezone-aware range resolution for `--range today/yesterday/Nd`.
 * Computes boundaries in the given IANA timezone (defaults to system tz),
 * then converts to UTC ISO for Haravan API.
 *
 * Default for Vietnam: Asia/Ho_Chi_Minh (UTC+7).
 */

export interface TzRangeOptions {
  range?: string;
  dateFrom?: string;
  dateTo?: string;
  /** IANA timezone name (e.g. "Asia/Ho_Chi_Minh"). Defaults to system. */
  tz?: string;
  /** Override "now" — for testing. */
  nowMs?: number;
}

export interface ResolvedRange {
  from: string;
  to: string;
  tz: string;
}

function getDefaultTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * Compute UTC ms timestamp for "midnight in tz on date Y-M-D".
 * Iteratively adjust UTC guess until the formatted local date matches target.
 */
function tzMidnightUtcMs(tz: string, year: number, month: number, day: number): number {
  // Initial guess: UTC midnight of same date
  let guessMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0);

  // Find tz offset at this instant by formatting and parsing
  for (let i = 0; i < 3; i++) {
    const parts = formatPartsInTz(guessMs, tz);
    const offsetHours = (parts.year - year) * 8784  // rough — only used as fallback
      + (parts.month - month) * 720
      + (parts.day - day) * 24
      + parts.hour;
    if (parts.year === year && parts.month === month && parts.day === day && parts.hour === 0 && parts.minute === 0) {
      return guessMs;
    }
    // Adjust guess by negative of current local offset
    guessMs -= offsetHours * 3600 * 1000;
  }
  return guessMs;
}

interface DateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

function formatPartsInTz(utcMs: number, tz: string): DateParts {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(new Date(utcMs));
  const get = (type: string) => Number.parseInt(parts.find((p) => p.type === type)?.value ?? '0', 10);
  let hour = get('hour');
  if (hour === 24) hour = 0;
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour,
    minute: get('minute'),
  };
}

export function resolveTzRange(opts: TzRangeOptions = {}): ResolvedRange {
  const tz = opts.tz ?? getDefaultTz();
  const nowMs = opts.nowMs ?? Date.now();
  const toIso = opts.dateTo ?? new Date(nowMs).toISOString();

  if (opts.dateFrom) {
    return { from: opts.dateFrom, to: toIso, tz };
  }

  const range = (opts.range ?? '30d').toLowerCase();
  const today = formatPartsInTz(nowMs, tz);

  if (range === 'today') {
    const fromMs = tzMidnightUtcMs(tz, today.year, today.month, today.day);
    return { from: new Date(fromMs).toISOString(), to: toIso, tz };
  }
  if (range === 'yesterday') {
    const yesterdayMs = tzMidnightUtcMs(tz, today.year, today.month, today.day) - 86_400_000;
    const yest = formatPartsInTz(yesterdayMs, tz);
    const fromMs = tzMidnightUtcMs(tz, yest.year, yest.month, yest.day);
    const toMs = tzMidnightUtcMs(tz, today.year, today.month, today.day);
    return { from: new Date(fromMs).toISOString(), to: new Date(toMs).toISOString(), tz };
  }

  const m = range.match(/^(\d+)d$/);
  if (m) {
    const days = Number.parseInt(m[1] ?? '30', 10);
    const fromMs = nowMs - days * 86_400_000;
    return { from: new Date(fromMs).toISOString(), to: toIso, tz };
  }

  // Fallback: 30d
  return { from: new Date(nowMs - 30 * 86_400_000).toISOString(), to: toIso, tz };
}
