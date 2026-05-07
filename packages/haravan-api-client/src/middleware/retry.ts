export interface RetryOptions {
  /** Total attempts (1 + retries). Default 3 = 1 attempt + 2 retries. */
  maxAttempts?: number;
  /** @deprecated alias for maxAttempts (kept for v0.1.x compat) */
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_BASE_DELAY_MS = 1000;
const DEFAULT_MAX_DELAY_MS = 30_000;

/** Methods considered safe to auto-retry on network errors. */
const IDEMPOTENT_METHODS = new Set(['GET', 'DELETE', 'HEAD']);

export interface RetryDecision {
  shouldRetry: boolean;
  delayMs: number;
  reason: string;
}

export interface RetryErrorContext {
  status?: number;
  retryAfterSeconds?: number;
  networkErrorCode?: string;
  /** HTTP method of the failed request — required for method-aware network retry. */
  method?: string;
  /** Caller-asserted idempotency. Mutations (POST/PUT/PATCH) should pass false. */
  idempotent?: boolean;
}

function normalizeOpts(opts: RetryOptions = {}): { maxAttempts: number; baseDelayMs: number; maxDelayMs: number } {
  const maxAttempts = opts.maxAttempts ?? opts.maxRetries ?? DEFAULT_MAX_ATTEMPTS;
  return {
    maxAttempts,
    baseDelayMs: opts.baseDelayMs ?? DEFAULT_BASE_DELAY_MS,
    maxDelayMs: opts.maxDelayMs ?? DEFAULT_MAX_DELAY_MS,
  };
}

/**
 * Decide whether and how long to wait before retry.
 * `attempt` is 0-based count of FAILED attempts so far.
 * Returns shouldRetry=false if total calls would equal maxAttempts.
 */
export function decideRetry(
  attempt: number,
  errorContext: RetryErrorContext,
  opts: RetryOptions = {},
): RetryDecision {
  const { maxAttempts, baseDelayMs, maxDelayMs } = normalizeOpts(opts);

  // Total attempted = attempt + 1 (current failure). Already used. Next attempt would be #attempt+2.
  if (attempt + 1 >= maxAttempts) {
    return { shouldRetry: false, delayMs: 0, reason: 'max_attempts_exceeded' };
  }

  // 429 with Retry-After: respect server hint + small jitter
  if (errorContext.status === 429) {
    const retryAfterMs = (errorContext.retryAfterSeconds ?? 1) * 1000;
    const jitter = Math.floor(Math.random() * 250);
    return { shouldRetry: true, delayMs: Math.min(retryAfterMs + jitter, maxDelayMs), reason: 'rate_limit_429' };
  }

  // 5xx: exponential backoff (treated as transient, all methods)
  if (errorContext.status !== undefined && errorContext.status >= 500 && errorContext.status < 600) {
    return { shouldRetry: true, delayMs: backoffDelay(attempt, baseDelayMs, maxDelayMs), reason: `server_error_${errorContext.status}` };
  }

  // Network errors: only retry for idempotent methods (or when caller asserts)
  if (errorContext.networkErrorCode) {
    const retryableCodes = new Set(['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNABORTED', 'EPIPE']);
    if (!retryableCodes.has(errorContext.networkErrorCode)) {
      return { shouldRetry: false, delayMs: 0, reason: 'non_retryable_network' };
    }
    const method = (errorContext.method ?? 'GET').toUpperCase();
    const isIdempotent = errorContext.idempotent === true || IDEMPOTENT_METHODS.has(method);
    if (!isIdempotent) {
      return { shouldRetry: false, delayMs: 0, reason: `non_idempotent_${method}_${errorContext.networkErrorCode}` };
    }
    return { shouldRetry: true, delayMs: backoffDelay(attempt, baseDelayMs, maxDelayMs), reason: `network_${errorContext.networkErrorCode}` };
  }

  // Other errors (4xx except 429): no retry
  return { shouldRetry: false, delayMs: 0, reason: 'non_retryable' };
}

function backoffDelay(attempt: number, baseMs: number, maxMs: number): number {
  const exp = Math.min(baseMs * Math.pow(2, attempt), maxMs);
  const jitter = Math.floor(Math.random() * Math.min(exp * 0.25, 1000));
  return exp + jitter;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
