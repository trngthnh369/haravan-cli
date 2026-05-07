# Changelog

Tất cả thay đổi đáng chú ý của project sẽ được ghi nhận trong file này.

Format theo [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
project tuân thủ [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1] - 2026-05-07 — Security & Correctness Patch

> **⚠️ Security advisory**: v0.1.0 has C1 (token exfiltration via unvalidated shop URL) + C2 (OAuth callback bound to 0.0.0.0) + C6 (HTML injection in OAuth error response). **All v0.1.0 users should upgrade to ≥0.1.1.**

### Post-review fixes (commit 3480716, on top of e4d1bc0)

- **H2 stdout signal completed**: smart commands now propagate `_meta.truncated: true` + `truncation_reason: "max_records"|"max_pages"` to stdout JSON. Previously only emitted to stderr — agents reading stdout alone missed the signal.
- **OAuth redirect_uri 127.0.0.1**: now matches server bind address (was `localhost`). Avoids IPv6 ::1 mismatch on some Linux/macOS configs. **BREAKING for OAuth apps** — Haravan dashboard whitelist must be updated from `http://localhost:3000/callback` to `http://127.0.0.1:3000/callback`.
- **`--access-token-file` perms warning**: POSIX-only `statSync` check. If file mode has group/other read bits set (`& 0o077 !== 0`), emit `W_TOKEN_FILE_PERMS` warn (recommend `chmod 600`). Doesn't block.

### BREAKING CHANGES (SDK)

- `HaravanClient` ctor now accepts `getAccessToken: () => string | Promise<string>` provider (preferred). Legacy `accessToken: string` still works with deprecation warning — will be removed in v0.2.0. Both throws if both provided. **Migration**: change `new HaravanClient({ accessToken: 'xxx' })` → `new HaravanClient({ getAccessToken: () => 'xxx' })`.
- `RetryOptions.maxRetries` renamed to `maxAttempts`. Semantic clarified: `maxAttempts: 3` = 3 total attempts (1 initial + 2 retries), NOT 4. Old `maxRetries` aliased for v0.1.x compat.
- `HaravanError.isAuthError` deprecated — use `isTokenExpired` (401) or `isForbidden` (403). They have different remediation: 401 triggers refresh, 403 does not.

### Security fixes

- **C1**: `HaravanClient` now validates `shopDomain` via allowlist (`*.myharavan.com` + `apis.haravan.com`). Rejects http://, javascript:, file:, data:, custom ports, userinfo. Prevents Bearer token exfiltration to attacker-controlled hosts.
- **C2**: OAuth callback server now binds `127.0.0.1` only (not 0.0.0.0). Eliminates LAN exposure during 5min auth window.
- **C6**: OAuth callback error responses use `Content-Type: text/plain; charset=utf-8` + `X-Content-Type-Options: nosniff` + HTML-escape on user-supplied error parameters. Prevents reflected HTML injection.
- **H6**: OAuth flow now uses **PKCE** (S256). Auth URL includes `code_challenge` + `code_challenge_method=S256`, token exchange includes `code_verifier`. Falls back to plain auth code flow if Haravan rejects PKCE (heuristic + `HARAVAN_DISABLE_PKCE=1` opt-out env).
- **H7**: OAuth `nonce` now uses `crypto.randomBytes(16)` (was predictable `String(Date.now())`).
- **H3**: New `--access-token-file <path>` and `--access-token-stdin` flags — token NOT exposed in process list. Original `--access-token` flag still works with `W_TOKEN_VIA_FLAG` warning.

### Correctness fixes

- **C3**: RFM `quintileScores` was **O(n²)** (`sorted.filter(x => x < v).length` per item). For 50k customers = 2.5B operations, blocked event loop minutes. Now O(n log n) via sort + binary-search rank lookup with cached score map. **Benchmark**: 50k customers <2s.
- **C4**: Split 401 vs 403 conflation. `runWithClient` now refreshes ONLY on 401 (token expired), NOT on 403 (forbidden — token valid, lacks scope).
- **C5**: Network error retry (ECONNRESET/EPIPE/ETIMEDOUT) now method-aware. Only retries when method ∈ {GET, DELETE, HEAD} OR caller asserts `idempotent: true`. Prevents POST mutations (cancel order, etc.) from double-executing on transient network errors.
- **H1**: Concurrent refresh storm fix — module-level mutex `Map<profile, Promise<string>>` coalesces 10 simultaneous 401s into 1 actual refresh request. Bucket race fix — `applyServerHeader` mutation now preserves `max(used)` instead of last-write-wins.
- **H2**: Pagination truncation now emits dedicated `event: 'truncated'` progress event with `reason: 'max_records' | 'max_pages'`. Consumers can detect and mark output `_meta.truncated: true`.
- **H4**: `DEFAULT_MAX_RETRIES = 3` renamed `DEFAULT_MAX_ATTEMPTS = 3`. Logic: total calls = `attempt + 1 < maxAttempts`. Old behavior: `maxRetries: 3` → 4 calls. New: `maxAttempts: 3` → 3 calls.
- **H5**: Refresh errors no longer swallowed silent. `runWithClient` emits structured `W_REFRESH_FAILED` warn with reason on stderr (no token leak — only profile name + status code + OAuth error code).
- **H8**: `--range today/yesterday` now timezone-aware. New `--tz <iana>` flag (default: system timezone). Computes local-tz midnight then converts to UTC. Vietnam users (UTC+7) finally get correct daily boundaries instead of wrong UTC midnight.
- **H10**: Config write now wraps `proper-lockfile` (5s stale, 5 retries). Solves multi-process race when `auth login` runs in 2 terminals simultaneously.

### Backward compat

- Existing `~/.config/haravan-cli/config.yml` + keyring entries continue working unchanged.
- All CLI flags from v0.1.0 still accepted.
- `RetryOptions.maxRetries` aliased to `maxAttempts`.
- `HaravanClient({ accessToken: 'xxx' })` constructor still works with `setAccessTokenWarned` console.warn once.

### Tests

- 123 tests pass (76 api-client + 47 cli) — up from 82 in v0.1.0.
- New test files: `url.test.ts` (C1), `quintile.test.ts` (C3), `tz-range.test.ts` (H8), `refresh-mutex.test.ts` (H1).
- Concurrency tests added: `refresh-mutex.test.ts` (10 concurrent → 1 refresh), `client.test.ts` (method-aware retry on POST vs GET).

### Migration guide for SDK consumers

```typescript
// v0.1.0
const client = new HaravanClient({
  shopDomain: 'shop.myharavan.com',
  accessToken: token,
});

// v0.1.1 (preferred)
const client = new HaravanClient({
  shopDomain: 'shop.myharavan.com',
  getAccessToken: () => token,  // or async () => await keyring.get('token')
});

// 401 handling
try { ... } catch (err) {
  if (err.isTokenExpired) {  // was: err.isAuthError
    await refresh();
  } else if (err.isForbidden) {
    // request more scopes — re-auth won't help
  }
}
```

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
