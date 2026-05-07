import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import {
  makeInitialSnapshot,
  preflightSleepMs,
  applyServerHeader,
  decideRetry,
  sleep,
  type BucketSnapshot,
  type RateLimitOptions,
  type RetryOptions,
} from './middleware/index.js';
import { validateShopDomain } from './util/url.js';

export interface HaravanClientOptions {
  shopDomain: string;
  /** Preferred: token provider (sync or async). Re-evaluated per request. */
  getAccessToken?: () => string | Promise<string>;
  /** @deprecated Use `getAccessToken` instead. Static token kept for v0.1.x compat. */
  accessToken?: string;
  timeoutMs?: number;
  baseURL?: string;
  rateLimit?: RateLimitOptions & {
    initialSnapshot?: BucketSnapshot;
    onSnapshot?: (snap: BucketSnapshot) => void;
    disabled?: boolean;
  };
  retry?: RetryOptions & {
    disabled?: boolean;
    onRetry?: (info: { attempt: number; delayMs: number; reason: string; status?: number }) => void;
  };
}

export interface RateLimitInfo {
  used: number;
  max: number;
  retryAfterSeconds?: number;
}

export interface HaravanResponse<T> {
  data: T;
  status: number;
  rateLimit: RateLimitInfo;
}

/** Per-request opts — caller asserts whether retry-on-network is safe. */
export interface RequestOptions {
  params?: Record<string, unknown>;
  data?: unknown;
  /** True for GET/DELETE/HEAD or caller-confirmed safe POST. Default false. */
  idempotent?: boolean;
}

export class HaravanError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body: unknown,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'HaravanError';
  }

  /** True if status === 401 (token expired or missing). */
  get isTokenExpired(): boolean {
    return this.status === 401;
  }

  /** True if status === 403 (token valid but lacks scope). */
  get isForbidden(): boolean {
    return this.status === 403;
  }

  /** @deprecated Use isTokenExpired (401) or isForbidden (403) — they have different remediation. */
  get isAuthError(): boolean {
    return this.status === 401 || this.status === 403;
  }

  get isRateLimit(): boolean {
    return this.status === 429;
  }

  get isClientError(): boolean {
    return this.status >= 400 && this.status < 500;
  }

  get isServerError(): boolean {
    return this.status >= 500;
  }
}

const DEFAULT_TIMEOUT_MS = 30_000;
let setAccessTokenWarned = false;

function parseRateLimit(headers: Record<string, unknown>): RateLimitInfo {
  const limitHeader = String(headers['x-haravan-api-call-limit'] ?? '');
  const [usedRaw, maxRaw] = limitHeader.split('/');
  const used = Number.parseInt(usedRaw ?? '', 10);
  const max = Number.parseInt(maxRaw ?? '', 10);
  const retryHeader = headers['retry-after'];
  const retryAfterSeconds = retryHeader != null && retryHeader !== ''
    ? Number.parseFloat(String(retryHeader))
    : undefined;
  return {
    used: Number.isFinite(used) ? used : 0,
    max: Number.isFinite(max) ? max : 80,
    ...(retryAfterSeconds !== undefined && Number.isFinite(retryAfterSeconds)
      ? { retryAfterSeconds }
      : {}),
  };
}

function buildBaseUrl(shopDomain: string, override?: string): string {
  if (override) return override.replace(/\/$/, '');
  // C1: validate via allowlist — reject evil hosts
  return validateShopDomain(shopDomain).baseUrl;
}

export class HaravanClient {
  readonly shopDomain: string;
  readonly baseURL: string;
  private readonly tokenProvider: () => string | Promise<string>;
  private legacyToken?: string;
  private readonly axios: AxiosInstance;
  private bucket: BucketSnapshot;
  private readonly rateLimitOpts: NonNullable<HaravanClientOptions['rateLimit']>;
  private readonly retryOpts: NonNullable<HaravanClientOptions['retry']>;

  constructor(options: HaravanClientOptions) {
    if (options.getAccessToken && options.accessToken) {
      throw new Error('HaravanClient: cannot provide both getAccessToken and accessToken — choose one');
    }
    if (!options.getAccessToken && !options.accessToken) {
      throw new Error('HaravanClient: must provide either getAccessToken or accessToken');
    }

    this.shopDomain = options.shopDomain;
    this.baseURL = buildBaseUrl(options.shopDomain, options.baseURL);
    this.rateLimitOpts = options.rateLimit ?? {};
    this.retryOpts = options.retry ?? {};
    this.bucket = options.rateLimit?.initialSnapshot ?? makeInitialSnapshot(this.rateLimitOpts);

    if (options.getAccessToken) {
      this.tokenProvider = options.getAccessToken;
    } else {
      this.legacyToken = options.accessToken;
      this.tokenProvider = () => this.legacyToken ?? '';
    }

    this.axios = axios.create({
      baseURL: this.baseURL,
      timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      headers: { 'Content-Type': 'application/json' },
    });

    this.axios.interceptors.request.use(async (config) => {
      const token = await this.tokenProvider();
      config.headers = config.headers ?? {};
      (config.headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
      return config;
    });
  }

  /**
   * @deprecated Pass `getAccessToken` provider to ctor instead. Kept for v0.1.x compat.
   * Mutating tokens at runtime is racy under concurrency.
   */
  setAccessToken(token: string): void {
    if (!setAccessTokenWarned) {
      setAccessTokenWarned = true;
      // eslint-disable-next-line no-console
      console.warn('[haravan-api-client] setAccessToken() is deprecated — use getAccessToken provider in ctor');
    }
    if (this.legacyToken === undefined) {
      throw new Error('setAccessToken() not allowed when ctor used getAccessToken provider — mutate the provider source instead');
    }
    this.legacyToken = token;
  }

  /** Expose current bucket snapshot (for persistence + doctor). */
  getBucketSnapshot(): BucketSnapshot {
    return { ...this.bucket };
  }

  async request<T = unknown>(
    method: string,
    path: string,
    options: RequestOptions = {},
  ): Promise<HaravanResponse<T>> {
    const cfg: AxiosRequestConfig = {
      method: method.toUpperCase() as AxiosRequestConfig['method'],
      url: path,
    };
    if (options.params) cfg.params = options.params;
    if (options.data !== undefined && ['POST', 'PUT', 'PATCH'].includes(cfg.method as string)) {
      cfg.data = options.data;
    }

    let attempt = 0;
    while (true) {
      if (!this.rateLimitOpts.disabled) {
        const sleepMs = preflightSleepMs(this.bucket, this.rateLimitOpts);
        if (sleepMs > 0) await sleep(sleepMs);
      }

      try {
        const response: AxiosResponse<T> = await this.axios.request<T>(cfg);
        const headers = response.headers as Record<string, unknown>;
        const headerValue = String(headers['x-haravan-api-call-limit'] ?? '');
        // H1 bucket race: preserve max(used) — single-threaded JS so atomicity not needed,
        // but concurrent in-flight requests must not overwrite a higher reading with stale.
        const updated = applyServerHeader(this.bucket, headerValue);
        this.bucket = mergeBucketMonotonic(this.bucket, updated);
        if (this.rateLimitOpts.onSnapshot) this.rateLimitOpts.onSnapshot(this.bucket);

        return {
          data: response.data,
          status: response.status,
          rateLimit: parseRateLimit(headers),
        };
      } catch (err: unknown) {
        const e = err as { response?: AxiosResponse; message?: string; code?: string };

        if (e.response) {
          const headers = e.response.headers as Record<string, unknown>;
          const headerValue = String(headers['x-haravan-api-call-limit'] ?? '');
          const updated = applyServerHeader(this.bucket, headerValue);
          this.bucket = mergeBucketMonotonic(this.bucket, updated);
          if (this.rateLimitOpts.onSnapshot) this.rateLimitOpts.onSnapshot(this.bucket);
        }

        const status = e.response?.status;
        const retryAfterRaw = e.response?.headers?.['retry-after'];
        const retryAfterSeconds = retryAfterRaw != null && retryAfterRaw !== ''
          ? Number.parseFloat(String(retryAfterRaw))
          : undefined;

        if (!this.retryOpts.disabled) {
          const ctx: Parameters<typeof decideRetry>[1] = {
            method: cfg.method as string,
            ...(options.idempotent !== undefined ? { idempotent: options.idempotent } : {}),
            ...(status !== undefined ? { status } : {}),
            ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
            ...(e.code !== undefined ? { networkErrorCode: e.code } : {}),
          };
          const decision = decideRetry(attempt, ctx, this.retryOpts);
          if (decision.shouldRetry) {
            if (this.retryOpts.onRetry) {
              this.retryOpts.onRetry({
                attempt: attempt + 1,
                delayMs: decision.delayMs,
                reason: decision.reason,
                ...(status !== undefined ? { status } : {}),
              });
            }
            await sleep(decision.delayMs);
            attempt++;
            continue;
          }
        }

        if (e.response) {
          throw new HaravanError(
            `Haravan ${method.toUpperCase()} ${path} → ${e.response.status}`,
            e.response.status,
            e.response.data,
            retryAfterSeconds,
          );
        }
        throw err;
      }
    }
  }

  /** GET — idempotent by default. */
  get<T = unknown>(path: string, params?: Record<string, unknown>): Promise<HaravanResponse<T>> {
    return this.request<T>('GET', path, { idempotent: true, ...(params ? { params } : {}) });
  }

  /** POST — NOT idempotent by default (mutations). */
  post<T = unknown>(path: string, data?: unknown, opts: { idempotent?: boolean } = {}): Promise<HaravanResponse<T>> {
    return this.request<T>('POST', path, {
      ...(data !== undefined ? { data } : {}),
      idempotent: opts.idempotent ?? false,
    });
  }

  /** PUT — NOT idempotent by default; pass {idempotent: true} for safe updates. */
  put<T = unknown>(path: string, data?: unknown, opts: { idempotent?: boolean } = {}): Promise<HaravanResponse<T>> {
    return this.request<T>('PUT', path, {
      ...(data !== undefined ? { data } : {}),
      idempotent: opts.idempotent ?? false,
    });
  }

  /** DELETE — idempotent by default (delete-of-already-deleted = same end state). */
  delete<T = unknown>(path: string): Promise<HaravanResponse<T>> {
    return this.request<T>('DELETE', path, { idempotent: true });
  }
}

function mergeBucketMonotonic(prev: BucketSnapshot, next: BucketSnapshot): BucketSnapshot {
  return {
    used: Math.max(prev.used, next.used),
    max: next.max,
    leakRatePerSec: next.leakRatePerSec,
    lastUpdatedMs: Math.max(prev.lastUpdatedMs, next.lastUpdatedMs),
  };
}
