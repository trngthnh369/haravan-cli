# Haravan-CLI — Architecture

## Overview

```
┌──────────────────────────────────────────────────────────────────────┐
│                       AGENT RUNTIMES (consumers)                     │
│  Claude Code (Bash) · Cursor · n8n · cron · custom agent · bash     │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ subprocess
                                │ stdout JSON/NDJSON
                                │ stderr NDJSON (progress + errors)
                                │ exit code 0/1/2/3/4/5
                                ▼
              ┌──────────────────────────────────────┐
              │   @trngthnh369/haravan-cli           │
              │   (commander binary, single surface) │
              │                                      │
              │   commands/                          │
              │   ├ auth (login/status/logout/refresh)│
              │   ├ profile (list/current/switch/remove)│
              │   ├ config                           │
              │   ├ shop                             │
              │   ├ orders (list/get/count + 5 mutations)│
              │   ├ products (list/get/count/update + variants)│
              │   ├ customers (list/search/get/count/groups/update + addresses)│
              │   ├ inventory (locations/adjust)     │
              │   ├ smart (3 aggregations)           │
              │   └ doctor                           │
              │                                      │
              │   lib/        output/                │
              │   ├ run-with-client (auth + auto-refresh on 401)│
              │   ├ common-flags (withAuthFlags / withListFlags / withOutputFlags)│
              │   ├ output-fields (dot-path pluck)   │
              │   ├ dry-run                          │
              │   ├ exit-codes                       │
              │   └ error-envelope (NDJSON stderr)   │
              │                                      │
              │   output: jq / template / stream / format pipeline│
              │   auth:   keyring (keytar) / resolver 4-tier / oauth-flow│
              │   config: paths (XDG/APPDATA) / loader (atomic YAML 0o600)│
              └─────────────────┬────────────────────┘
                                │ depends on
                                ▼
              ┌──────────────────────────────────────┐
              │ @trngthnh369/haravan-api-client      │
              │ (reusable lib — also for n8n nodes,  │
              │  scripts, dashboards)                │
              │                                      │
              │   client.ts (HaravanClient axios +   │
              │     pre-flight throttle +            │
              │     retry interceptor +              │
              │     rate-limit bucket snapshot)      │
              │                                      │
              │   middleware/                        │
              │   ├ rate-limit (leaky bucket 80/4 +  │
              │   │    time-decay estimate +         │
              │   │    server header sync)           │
              │   ├ retry (exp backoff jitter,       │
              │   │    429/5xx/network)              │
              │   └ pagination (paginateItems async  │
              │        generator + collectAll)       │
              │                                      │
              │   resources/                         │
              │   ├ shop, orders, products, customers│
              │   ├ inventory                        │
              │   └ mutations (confirm/close/cancel/ │
              │       update + adjust)               │
              │                                      │
              │   types/ (Order/Product/Customer/    │
              │     Variant/Location)                │
              │                                      │
              │   smart/ (pure formula functions)    │
              │   ├ orders-summary (revenue/AOV/...) │
              │   ├ top-products (rank by revenue)   │
              │   ├ customer-segments (RFM 8 segs)   │
              │   └ helpers (median/p90/pctChange)   │
              └─────────────────┬────────────────────┘
                                │ HTTPS + Bearer token
                                ▼
                       Haravan REST API
                    (apis.haravan.com/com/*)
```

## Tech stack

- **TypeScript 5.6+ ESM** (`"type": "module"`)
- **Node ≥20** (LTS)
- **commander v12** — CLI framework (topic+leaf, plugin-free)
- **axios** — HTTP client (+ axios-mock-adapter for tests)
- **keytar** — OS keyring (cross-platform, lazy-loaded with graceful fallback)
- **js-yaml** — config file
- **node-jq** — in-process jq filter
- **handlebars** — template rendering
- **zod** — runtime validation (subset)
- **vitest** — test runner (ESM-first, fast)

## Design principles

### Agent-first

- **Stdout = data only** (JSON/NDJSON/template), agent parse trực tiếp
- **Stderr = progress + log + error envelope** (NDJSON), agent có thể track hoặc ignore
- **Exit codes có semantic**: 0 ok, 1 API error, 2 auth, 3 input, 4 network, 5 internal — agent decide retry/fail/auth strategy chính xác

### CLI là superset, MCP không cần

Trước đây design có MCP serve mode. Bỏ vì:
- Subprocess universal hơn MCP (mọi agent runtime spawn được)
- n8nctl đã chứng minh pattern này work với Claude Code
- 1 surface area = ít test, ít maintain

### Reusable lib

`@trngthnh369/haravan-api-client` standalone:
- n8n custom nodes có thể `import { HaravanClient } from '@trngthnh369/haravan-api-client'`
- Scripts / Next.js dashboard reuse được client + types + smart formulas
- CLI mỏng hơn → tập trung vào CLI ergonomics

### Pure formula trong smart/

Smart aggregations (orders-summary, RFM, top-products) là **pure functions** — input deterministic, output deterministic, no I/O. Test isolated dễ, reuse trong contexts khác (e.g. n8n Code node).

CLI commands ở `cli/commands/smart/` chỉ làm thin wrapper: fetch live data → apply pure formula → format output.

### Middleware integrate trong client

Rate-limit + retry không phải opt-in middleware mà tự động:
- Pre-flight throttle: nếu bucket usage ratio ≥ 0.875, sleep proportional trước khi gọi
- Post-flight: parse `X-Haravan-Api-Call-Limit` header → update bucket snapshot
- 429 → respect `Retry-After` + jitter, retry ≤ 3 lần
- 5xx → exp backoff `2^n + jitter`
- 4xx (non-429) → no retry, throw HaravanError

CLI có flags `--no-retry`, `--max-retries N`, `--timeout` để override khi cần.

## Auth resolver chain (4-tier first-wins)

```
1. CLI flag        --access-token <token> --shop <domain>  (override nhất thời)
2. Env var         HARAVAN_ACCESS_TOKEN, HARAVAN_SHOP_DOMAIN
3. OS keyring      keytar('haravan-cli', '<profile>')
4. Config file     ~/.config/haravan-cli/config.yml (read profile metadata only)

If none → exit 2 (E_AUTH_NOT_RESOLVED) with hint
```

## Auto-refresh on 401 (OAuth profiles)

Trên 401 từ oauth-method profile, `runWithClient`:
1. Check `auth_method === 'oauth'` + có refresh_token + app_secret trong keyring
2. Call `refreshAccessToken(app_id, app_secret, refresh_token)` → Haravan token endpoint
3. Update keyring (access + refresh nếu rotated)
4. `client.setAccessToken(new)` + retry `fn()` 1 lần
5. Emit `I_TOKEN_AUTO_REFRESHED` to stderr

Private_app profiles không có refresh path → 401 fail thẳng (đúng vì token tĩnh).

## Pagination strategy

`paginateItems<T>(fetcher, baseParams, opts)` async generator:
- Caller iterate `for await (const item of ...)` — flush per item via NDJSON, hoặc collect via `collectAll`
- Mode `page` (default) hoặc `since_id` (faster cho large lists)
- Caps: `maxRecords` (default 5000), `maxPages` (default 20)
- `onProgress` callback emits NDJSON event mỗi page

CLI flag `--all` triggers paginate generator. Nếu `--stream` cũng → flush per item, không collect → memory-bounded cho list 50K+.

## Format pipeline

```
data
  ↓ (--output-fields a,b.c)        — pluck deep dot-paths
  ↓ (--jq '<expr>')                — node-jq in-process filter
  ↓ (one of):
    --template '<handlebars>'      → render per-item, write to stdout
    --stream                       → NDJSON line per item
    (default)                      → pretty JSON
```

Order matters: outputFields giảm payload trước khi jq compile, jq lọc trước khi template render.

## Concerns đã ghi nhận

- **Bucket state KHÔNG persist giữa CLI invocations** — mỗi subprocess fresh. Kế hoạch persist `~/.cache/haravan-cli/buckets/<profile>.json` ở v0.2.
- **OAuth callback port hardcode 3000** — dùng `--port` để override. Auto free-port pick chưa làm.
- **Type `Order.total_price`** declared `string` nhưng Haravan trả `number` đôi khi → fix sang `string | number` ở v0.2.
- **node-jq native binary cold-start ~200ms first call** — acceptable, có thể swap qua `jq-wasm` nếu cần Windows ARM hoặc serverless.
- **Smart aggregations 4/7 chưa port** (inventory-health, stock-reorder, imbalance, cycle-time) — cần `inventory_levels` endpoint trong api-client, plan v0.2.

## References

- Haravan REST API: https://docs.haravan.com (OpenAPI chưa public)
- gh CLI output trio: https://cli.github.com/manual/gh_help_formatting
- stripe webhook listener: https://stripe.com/docs/cli
- n8nctl pattern: https://github.com/trngthnh369/n8nctl
- Original Haravan-MCP: https://github.com/pluginmd/Haravan-MCP (smart formulas reference)
