import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';

export interface HaravanClientOptions {
  shopDomain: string;
  accessToken: string;
  timeoutMs?: number;
  baseURL?: string;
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

  constructor(options: HaravanClientOptions) {
    this.shopDomain = options.shopDomain;
    this.accessToken = options.accessToken;
    this.baseURL = buildBaseUrlFromShop(options.shopDomain, options.baseURL);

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

    let response: AxiosResponse<T>;
    try {
      response = await this.axios.request<T>(cfg);
    } catch (err: unknown) {
      const e = err as { response?: AxiosResponse; message?: string; code?: string };
      if (e.response) {
        const rateLimit = parseRateLimit(e.response.headers as Record<string, unknown>);
        throw new HaravanError(
          `Haravan ${method.toUpperCase()} ${path} → ${e.response.status}`,
          e.response.status,
          e.response.data,
          rateLimit.retryAfterSeconds,
        );
      }
      throw err;
    }

    return {
      data: response.data,
      status: response.status,
      rateLimit: parseRateLimit(response.headers as Record<string, unknown>),
    };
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
