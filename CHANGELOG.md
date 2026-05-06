# Changelog

Tất cả thay đổi đáng chú ý của project sẽ được ghi nhận trong file này.

Format theo [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
project tuân thủ [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-05-06

### Added

- **Phase 12** — release docs:
  - README đầy đủ: install + quickstart 5min + agent integration (Claude Code/n8n/Python/Bash) + output trio + exit codes + multi-shop + troubleshooting + roadmap.
  - `docs/architecture.md`, `docs/command-reference.md`, `docs/agent-integration.md`.
  - npm pack verified — api-client 27.4kB / haravan-cli 44.7kB tarballs install fresh OK.
- **Phase 6 (mutations subset)** — write commands cho daily ops:
  - `orders confirm/close/open/cancel/update`, `products update`, `customers update`, `inventory adjust`. All với `--dry-run` universal flag.
- **Phase 11** — `doctor --json` structured preflight (auth/rate_limit/latency/shop_info/schemas/config + recommendations).
- **Phase 8a** — Smart aggregations (3/7): `orders-summary`, `top-products`, `customer-segments` (RFM 8 segs).
- **Phase 5** — middleware infra (rate-limit leaky bucket 80/4 + retry exp backoff + pagination async generator) + output trio (jq/template/stream/--all/--output-fields).
- **Phase 4** — OAuth 2.0 flow + auto-refresh on 401 (transparent retry).
- **Phase 3** — Read commands (orders/products/customers/inventory) + profile/config management.
- **Phase 2** — Auth 4-tier (flag→env→keyring→config) + shop get end-to-end.
- **Phase 1** — Monorepo skeleton (TS ESM + commander + vitest + axios + keytar + js-yaml + zod).

### Notes

- 40+ leaf commands. 8 topics. 82 tests pass (44 api-client + 38 cli).
- 2 packages: `@trngthnh369/haravan-cli` (binary) + `@trngthnh369/haravan-api-client` (lib).
- License MIT.

## [Unreleased]

### Added (legacy log entries — superseded by 0.1.0 above)

- 2026-05-06: **Phase 11 + Phase 8 (3/7 smart cmds)** hoàn thành:
  - `commands/doctor.ts`: structured preflight với 6 checks (auth, rate_limit, latency 3-ping avg, shop_info, schemas pending, config). Exit 0=ok / 1=warn / 2=critical. `--check <name>` filter, `--json` default. Recommendations array với severity + suggested_action.
  - `api-client/smart/`: pure formula functions (no I/O) — `orders-summary` (total/AOV/breakdown/cancel/COD/discount + prior comparison), `top-products` (rank by revenue, group by product/variant, exclude cancelled), `customer-segments` (RFM quintile scoring + 8-segment classification + action suggestions). Helpers: median/p90/pctChange/priorPeriodIso/hoursBetween/toNumber/daysAgoIso.
  - `cli commands/smart/`: 3 commands wire formulas to live data — `smart orders-summary --range 30d --no-compare`, `smart top-products --range 7d --top 10 --group-by product`, `smart customer-segments --min-orders 1 --include-records`.
  - 82 tests pass (44 api-client + 38 cli, +9 smart formula tests).
- 2026-05-05: **Phase 5** hoàn thành — middleware infra + output trio:
  - `@trngthnh369/haravan-api-client/middleware/`: `rate-limit.ts` (Haravan leaky bucket 80/4 with time-decay estimation, preflight sleep, server header sync), `retry.ts` (exp backoff jitter for 429 + 5xx + retryable network errors, max 3 attempts), `pagination.ts` (`paginateItems` async generator + `collectAll` helper, page/since_id modes, max records/pages caps, progress callbacks).
  - `HaravanClient` integrate rate-limit pre-flight throttle + retry interceptor + bucket snapshot exposure (`getBucketSnapshot()`). New options: `rateLimit.{disabled,initialSnapshot,onSnapshot,...}`, `retry.{disabled,onRetry,maxRetries,baseDelayMs,maxDelayMs}`.
  - `@trngthnh369/haravan-cli/output/`: `jq.ts` (in-process node-jq), `template.ts` (handlebars per-item), `stream.ts` (NDJSON line writer), `format.ts` (pipeline orchestrator: outputFields → jq → template/stream/json).
  - New common flags: `--all`, `--stream`, `--jq <expr>`, `--template <hbs>`, `--max-records`, `--max-pages`, `--output-fields a,b.c`. Wired into `orders list`, `products list`, `customers list`.
  - Pagination progress events emitted as NDJSON on **stderr** during `--all`, stdout reserved for data.
  - 74 tests pass (36 api-client + 38 cli, +15 middleware + 10 output tests).
- 2026-05-05: **Phase 4** hoàn thành — OAuth 2.0 flow + auto-refresh:
  - `oauth-flow.ts`: `performOAuthLogin()` (CSRF state, callback http server, 5min timeout) + `refreshAccessToken()` (refresh_token grant). No browser auto-open — print URL to stderr (agent-first).
  - keyring extended: `setKeyringRefreshToken/getKeyringRefreshToken` (suffix `:refresh`), `setKeyringAppSecret/getKeyringAppSecret` (suffix `:app-secret`), `deleteAllKeyringEntriesForProfile()`. `listKeyringAccounts()` now filters out suffixed entries.
  - `auth login --oauth --app-id --app-secret [--port] [--scope]` branch: runs OAuth flow → verifies via `getShop()` → saves access+refresh+app_secret to keyring + profile metadata `auth_method: 'oauth'` + `app_id` to config.
  - `auth refresh [--profile]` command: manually rotate access token using stored refresh_token + app_secret.
  - `runWithClient()` auto-refresh: on 401 from oauth profile, tries refresh once then retries — transparent to commands. Emits `I_TOKEN_AUTO_REFRESHED` warn on stderr.
  - `auth logout` cleans all 3 keyring entries (token + refresh + app-secret) per profile.
  - 49 tests pass (21 api-client + 28 cli, +6 oauth-flow tests).
- 2026-04-29: **Phase 3** hoàn thành — read commands cho orders/products/customers/inventory:
  - `@trngthnh369/haravan-api-client`: types (Order/LineItem/OrderAddress, Product/Variant/Image/Option, Customer/Address, Location/InventoryAdjustment); resources (listOrders/countOrders/getOrder, listProducts/countProducts/getProduct/listVariants/getVariant/countVariants, listCustomers/searchCustomers/countCustomers/getCustomer/listCustomerAddresses/getCustomerAddress/listCustomerGroups, listLocations/getLocation).
  - `@trngthnh369/haravan-cli` lib: `runWithClient()` + `handleCommandError()` (HaravanError → exit code mapping), `withAuthFlags()` + `withListFlags()` + `flagsToListParams()` common flag helpers, `pluckFields()` dot-path field selection (CLI-side post-fetch projection).
  - 18 read commands: profile (list/current/switch/remove), config (list/paths), orders (list/get/count), products (list/get/count + variants list/get/count), customers (list/search/get/count/groups + addresses list/get), inventory (locations/location-get).
  - 43 tests pass (21 api-client + 22 cli).
- 2026-04-28: **Phase 2** hoàn thành — vertical slice `auth login` + `shop get` end-to-end:
  - `@trngthnh369/haravan-api-client`: HaravanClient (axios + Bearer), HaravanError (auth/rate/server flags), parse `x-haravan-api-call-limit`, getShop resource.
  - `@trngthnh369/haravan-cli`: config layer (XDG/APPDATA paths, atomic YAML write `0o600`), keytar wrapper (graceful fallback), 4-tier auth resolver (flag→env→keyring→config), JSON output, NDJSON error envelope.
  - 4 commands: `auth login`, `auth status`, `auth logout` (+ `--all`), `shop get` (warn khi `--access-token` qua flag).
  - 23 tests pass (8 api-client + 15 cli, vitest + axios-mock-adapter).
- 2026-04-28: Phase 1 hoàn thành — monorepo skeleton + tooling (workspaces, TypeScript ESM, vitest, commander, exit codes enum, dummy tests).

## [0.1.0] - TBD

### Added

- v0.1.0 MVP target (4-5 tuần): 50+ commands, auth 4-tier, output trio, 5 capabilities (schema/webhook/watch/fields-stream/doctor).
