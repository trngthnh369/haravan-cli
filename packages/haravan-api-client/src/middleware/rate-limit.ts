export interface BucketSnapshot {
  used: number;
  max: number;
  leakRatePerSec: number;
  lastUpdatedMs: number;
}

export interface RateLimitOptions {
  bucketMax?: number;
  leakRatePerSec?: number;
  safeThresholdRatio?: number;
}

const DEFAULT_BUCKET_MAX = 80;
const DEFAULT_LEAK_RATE = 4;
const DEFAULT_SAFE_THRESHOLD_RATIO = 0.875; // 70/80

export function makeInitialSnapshot(opts: RateLimitOptions = {}): BucketSnapshot {
  return {
    used: 0,
    max: opts.bucketMax ?? DEFAULT_BUCKET_MAX,
    leakRatePerSec: opts.leakRatePerSec ?? DEFAULT_LEAK_RATE,
    lastUpdatedMs: Date.now(),
  };
}

export function estimateUsage(snap: BucketSnapshot, nowMs: number = Date.now()): number {
  const elapsedMs = nowMs - snap.lastUpdatedMs;
  const leaked = (elapsedMs / 1000) * snap.leakRatePerSec;
  return Math.max(0, snap.used - leaked);
}

/**
 * Compute milliseconds to sleep before next request, given current bucket state.
 * Returns 0 if no sleep needed (estimated < safe threshold).
 */
export function preflightSleepMs(snap: BucketSnapshot, opts: RateLimitOptions = {}, nowMs: number = Date.now()): number {
  const ratio = opts.safeThresholdRatio ?? DEFAULT_SAFE_THRESHOLD_RATIO;
  const safeThreshold = snap.max * ratio;
  const estimated = estimateUsage(snap, nowMs);
  if (estimated < safeThreshold) return 0;
  return Math.ceil(((estimated - safeThreshold) / snap.leakRatePerSec) * 1000);
}

/**
 * Update bucket from server response header value (e.g. "12/80").
 */
export function applyServerHeader(snap: BucketSnapshot, headerValue: string | undefined, nowMs: number = Date.now()): BucketSnapshot {
  if (!headerValue) return snap;
  const [usedRaw, maxRaw] = headerValue.split('/');
  const used = Number.parseInt(usedRaw ?? '', 10);
  const max = Number.parseInt(maxRaw ?? '', 10);
  if (!Number.isFinite(used)) return snap;
  return {
    ...snap,
    used,
    max: Number.isFinite(max) ? max : snap.max,
    lastUpdatedMs: nowMs,
  };
}
