export interface PaginationProgressEvent {
  event: 'progress' | 'truncated';
  page: number;
  items: number;
  total_so_far: number;
  truncated?: boolean;
  reason?: 'max_records' | 'max_pages' | 'end_of_data';
}

export interface PaginateOptions {
  limit?: number;
  startPage?: number;
  maxPages?: number;
  maxRecords?: number;
  onProgress?: (e: PaginationProgressEvent) => void;
  /** Mode: page-based (default) or since_id-based (faster for large lists). */
  mode?: 'page' | 'since_id';
}

export interface PageFetcher<T> {
  (params: Record<string, unknown>): Promise<{ data: T[] }>;
}

const DEFAULT_LIMIT = 50;
const DEFAULT_MAX_PAGES = 20;
const DEFAULT_MAX_RECORDS = 5000;

/**
 * Async generator: yield items one by one, paginating under the hood.
 * Caller iterates with `for await`. Compatible with --stream NDJSON output.
 *
 * Stops at: empty page / page < limit / maxPages / maxRecords.
 */
export async function* paginateItems<T>(
  fetcher: PageFetcher<T>,
  baseParams: Record<string, unknown>,
  opts: PaginateOptions = {},
): AsyncGenerator<T, { totalFetched: number; pagesFetched: number; truncated: boolean }, void> {
  const limit = (baseParams['limit'] as number | undefined) ?? opts.limit ?? DEFAULT_LIMIT;
  const startPage = opts.startPage ?? (baseParams['page'] as number | undefined) ?? 1;
  const maxPages = opts.maxPages ?? DEFAULT_MAX_PAGES;
  const maxRecords = opts.maxRecords ?? DEFAULT_MAX_RECORDS;
  const mode = opts.mode ?? 'page';

  let page = startPage;
  let sinceId: number | undefined;
  let totalFetched = 0;
  let pagesFetched = 0;
  let truncated = false;

  while (pagesFetched < maxPages) {
    const params: Record<string, unknown> = { ...baseParams, limit };
    if (mode === 'since_id' && sinceId !== undefined) {
      params['since_id'] = sinceId;
    } else if (mode === 'page') {
      params['page'] = page;
    } else if (mode === 'since_id' && sinceId === undefined) {
      // first page in since_id mode: no since_id param
    }

    const res = await fetcher(params);
    const items = res.data;
    pagesFetched++;

    let yieldedThisPage = 0;
    for (const item of items) {
      if (totalFetched >= maxRecords) {
        truncated = true;
        break;
      }
      yield item;
      totalFetched++;
      yieldedThisPage++;
    }

    if (opts.onProgress) {
      opts.onProgress({
        event: 'progress',
        page: pagesFetched,
        items: yieldedThisPage,
        total_so_far: totalFetched,
      });
    }

    if (truncated) {
      // H2: emit dedicated truncation signal so consumers can mark output _meta.truncated
      if (opts.onProgress) {
        opts.onProgress({
          event: 'truncated',
          page: pagesFetched,
          items: yieldedThisPage,
          total_so_far: totalFetched,
          truncated: true,
          reason: 'max_records',
        });
      }
      break;
    }
    if (items.length === 0 || items.length < limit) break;

    if (mode === 'since_id') {
      const last = items[items.length - 1] as { id?: number };
      if (last?.id === undefined) break;
      sinceId = last.id;
    } else {
      page++;
    }
  }

  if (pagesFetched >= maxPages && !truncated) {
    truncated = true;
    if (opts.onProgress) {
      opts.onProgress({
        event: 'truncated',
        page: pagesFetched,
        items: 0,
        total_so_far: totalFetched,
        truncated: true,
        reason: 'max_pages',
      });
    }
  }

  return { totalFetched, pagesFetched, truncated };
}

/**
 * Convenience: collect generator into array.
 */
export async function collectAll<T>(gen: AsyncGenerator<T, unknown, void>): Promise<T[]> {
  const arr: T[] = [];
  for await (const item of gen) arr.push(item);
  return arr;
}
