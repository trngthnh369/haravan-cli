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

export interface HaravanClientOptions {
  shopDomain: string;
  accessToken: string;
  timeoutMs?: number;
  baseURL?: string;
  rateLimit?: RateLimitOptions & {
    /** Initial bucket snapshot (e.g. restored from disk). */
    initialSnapshot?: BucketSnapshot;
    /** Called after each request to persist updated snapshot. */
    onSnapshot?: (snap: BucketSnapshot) => void;
    /** Disable preflight throttling (for testing). */
    disabled?: boolean;
  };
  retry?: RetryOptions & {
    disabled?: boolean;
    /** Called when a retry is scheduled. */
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

const DEFAULT_BASE_URL = 'https://apis.haravan.com';
const DEFAULT_TIMEOUT_MS = 30_000;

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

function buildBaseUrlFromShop(shopDomain: string, override?: string): string {
  if (override) return override.replace(/\/$/, '');
  if (shopDomain.startsWith('http://') || shopDomain.startsWith('https://')) {
    return shopDomain.replace(/\/$/, '');
  }
  return DEFAULT_BASE_URL;
}

export class HaravanClient {
  readonly shopDomain: string;
  readonly baseURL: string;
  private accessToken: string;
  private readonly axios: AxiosInstance;
  private bucket: BucketSnapshot;
  private readonly rateLimitOpts: NonNullable<HaravanClientOptions['rateLimit']>;
  private readonly retryOpts: NonNullable<HaravanClientOptions['retry']>;

  constructor(options: HaravanClientOptions) {
    this.shopDomain = options.shopDomain;
    this.accessToken = options.accessToken;
    this.baseURL = buildBaseUrlFromShop(options.shopDomain, options.baseURL);
    this.rateLimitOpts = options.rateLimit ?? {};
    this.retryOpts = options.retry ?? {};
    this.bucket = options.rateLimit?.initialSnapshot ?? makeInitialSnapshot(this.rateLimitOpts);

    this.axios = axios.create({
      baseURL: this.baseURL,
      timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      headers: { 'Content-Type': 'application/json' },
    });

    this.axios.interceptors.request.use((config) => {
      config.headers = config.headers ?? {};
      (config.headers as Record<string, string>)['Authorization'] = `Bearer ${this.accessToken}`;
      return config;
    });
  }

  setAccessToken(token: string): void {
    this.accessToken = token;
  }

  /** Expose current bucket snapshot (for persistence + doctor). */
  getBucketSnapshot(): BucketSnapshot {
    return { ...this.bucket };
  }

  async request<T = unknown>(
    method: string,
    path: string,
    options: { params?: Record<string, unknown>; data?: unknown } = {},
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
      // Pre-flight rate-limit throttle
      if (!this.rateLimitOpts.disabled) {
        const sleepMs = preflightSleepMs(this.bucket, this.rateLimitOpts);
        if (sleepMs > 0) await sleep(sleepMs);
      }

      try {
        const response: AxiosResponse<T> = await this.axios.request<T>(cfg);
        const headers = response.headers as Record<string, unknown>;
        const headerValue = String(headers['x-haravan-api-call-limit'] ?? '');
        this.bucket = applyServerHeader(this.bucket, headerValue);
        if (this.rateLimitOpts.onSnapshot) this.rateLimitOpts.onSnapshot(this.bucket);

        return {
          data: response.data,
          status: response.status,
          rateLimit: parseRateLimit(headers),
        };
      } catch (err: unknown) {
        const e = err as { response?: AxiosResponse; message?: string; code?: string };

        // Update bucket from error response too
        if (e.response) {
          const headers = e.response.headers as Record<string, unknown>;
          const headerValue = String(headers['x-haravan-api-call-limit'] ?? '');
          this.bucket = applyServerHeader(this.bucket, headerValue);
          if (this.rateLimitOpts.onSnapshot) this.rateLimitOpts.onSnapshot(this.bucket);
        }

        const status = e.response?.status;
        const retryAfterRaw = e.response?.headers?.['retry-after'];
        const retryAfterSeconds = retryAfterRaw != null && retryAfterRaw !== ''
          ? Number.parseFloat(String(retryAfterRaw))
          : undefined;

        if (!this.retryOpts.disabled) {
          const decision = decideRetry(attempt, {
            ...(status !== undefined ? { status } : {}),
            ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
            ...(e.code !== undefined ? { networkErrorCode: e.code } : {}),
          }, this.retryOpts);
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

  get<T = unknown>(path: string, params?: Record<string, unknown>): Promise<HaravanResponse<T>> {
    return this.request<T>('GET', path, params ? { params } : {});
  }

  post<T = unknown>(path: string, data?: unknown): Promise<HaravanResponse<T>> {
    return this.request<T>('POST', path, data !== undefined ? { data } : {});
  }

  put<T = unknown>(path: string, data?: unknown): Promise<HaravanResponse<T>> {
    return this.request<T>('PUT', path, data !== undefined ? { data } : {});
  }

  delete<T = unknown>(path: string): Promise<HaravanResponse<T>> {
    return this.request<T>('DELETE', path);
  }
}
