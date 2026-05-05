export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_BASE_DELAY_MS = 1000;
const DEFAULT_MAX_DELAY_MS = 30_000;

export interface RetryDecision {
  shouldRetry: boolean;
  delayMs: number;
  reason: string;
}

/**
 * Decide whether and how long to wait before retry.
 * Returns delayMs=0 when no retry.
 */
export function decideRetry(
  attempt: number,
  errorContext: { status?: number; retryAfterSeconds?: number; networkErrorCode?: string },
  opts: RetryOptions = {},
): RetryDecision {
  const maxRetries = opts.maxRetries ?? DEFAULT_MAX_RETRIES;
  if (attempt >= maxRetries) {
    return { shouldRetry: false, delayMs: 0, reason: 'max_retries_exceeded' };
  }

  // 429 with Retry-After: respect server hint + small jitter
  if (errorContext.status === 429) {
    const retryAfterMs = (errorContext.retryAfterSeconds ?? 1) * 1000;
    const jitter = Math.floor(Math.random() * 250);
    return { shouldRetry: true, delayMs: Math.min(retryAfterMs + jitter, opts.maxDelayMs ?? DEFAULT_MAX_DELAY_MS), reason: 'rate_limit_429' };
  }

  // 5xx: exponential backoff
  if (errorContext.status !== undefined && errorContext.status >= 500 && errorContext.status < 600) {
    return { shouldRetry: true, delayMs: backoffDelay(attempt, opts), reason: `server_error_${errorContext.status}` };
  }

  // Network errors
  if (errorContext.networkErrorCode) {
    const retryableCodes = new Set(['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNABORTED', 'EPIPE']);
    if (retryableCodes.has(errorContext.networkErrorCode)) {
      return { shouldRetry: true, delayMs: backoffDelay(attempt, opts), reason: `network_${errorContext.networkErrorCode}` };
    }
  }

  // Other errors (4xx except 429): no retry
  return { shouldRetry: false, delayMs: 0, reason: 'non_retryable' };
}

function backoffDelay(attempt: number, opts: RetryOptions = {}): number {
  const base = opts.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const max = opts.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  const exp = Math.min(base * Math.pow(2, attempt), max);
  const jitter = Math.floor(Math.random() * Math.min(exp * 0.25, 1000));
  return exp + jitter;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
