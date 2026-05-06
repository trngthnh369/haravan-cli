# Haravan-CLI

> Agent-only CLI cho Haravan e-commerce — JSON/NDJSON output, semantic exit codes, schema-friendly. Inspired by `gh`, `stripe`, `n8nctl`.

[![CI](https://github.com/trngthnh369/haravan-cli/actions/workflows/ci.yml/badge.svg)](https://github.com/trngthnh369/haravan-cli/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![npm](https://img.shields.io/npm/v/@trngthnh369/haravan-cli.svg)](https://www.npmjs.com/package/@trngthnh369/haravan-cli)
[![Node](https://img.shields.io/badge/node-%E2%89%A520-brightgreen.svg)](#installation)

---

## Tại sao Haravan-CLI?

**Built for AI agents, not humans gõ tay.** Mỗi lệnh trả JSON/NDJSON ra stdout, NDJSON error envelope ra stderr, exit code 0/1/2/3/4/5 có semantic. Agent (Claude Code, n8n, Cursor, custom) spawn subprocess là dùng được — không cần protocol đặc biệt.

- 🛍️ **40+ commands** cover daily ops: orders, products, customers, inventory, smart aggregations
- 🔐 **Auth 4-tier**: flag → env → keyring → config (multi-shop profiles)
- 📊 **Smart aggregations**: orders summary, top products, RFM customer segments
- 📡 **Output trio gh-style**: `--json` / `--jq` / `--template` + bonus `--stream` NDJSON, `--all` auto-paginate, `--output-fields a,b.c` deep selection
- 🛡️ **Built-in rate limit + retry**: leaky bucket 80/4 throttle, exp backoff cho 429/5xx/network
- ✅ **`--dry-run` universal** trên mọi mutation — preview safely
- 🔍 **`doctor --json`** structured preflight cho agent decision

---

## Install

```bash
npm install -g @trngthnh369/haravan-cli
haravan --version  # 0.1.0
```

Yêu cầu **Node ≥20**.

---

## Quickstart 5 phút

### 1. Login với Haravan private app token

```bash
haravan auth login \
  --token <YOUR_PRIVATE_APP_TOKEN> \
  --shop yourshop.myharavan.com
```

Token được lưu **OS keyring** (Windows Credential Manager / macOS Keychain / Linux Secret Service). Profile name auto-derive từ subdomain.

### 2. Health check

```bash
haravan doctor --json
```

→ Trả structured JSON: auth status, rate-limit headroom, latency, shop info, recommendations. Exit 0=ok / 1=warn / 2=critical.

### 3. Truy vấn data

```bash
# Đếm orders 7 ngày qua
haravan orders count --created-at-min 2026-04-29T00:00:00Z

# 10 orders gần nhất, chỉ lấy 5 fields → giảm 90% payload
haravan orders list --limit 10 --output-fields id,name,total_price,financial_status,created_at

# Stream tất cả products NDJSON, max 1000 items
haravan products list --all --max-records 1000 --stream --output-fields id,title,vendor

# Top 10 sản phẩm 30 ngày
haravan smart top-products --range 30d --top 10

# Phân khúc khách hàng RFM 8 segments
haravan smart customer-segments --min-orders 1
```

### 4. Mutations (luôn `--dry-run` trước)

```bash
# Preview cancel
haravan orders cancel 1234 --reason customer --restock --dry-run

# Thực sự cancel
haravan orders cancel 1234 --reason customer --restock

# Cập nhật product tag
haravan products update 5678 --tags "summer-sale,featured" --dry-run
haravan products update 5678 --tags "summer-sale,featured"

# Adjust kho
haravan inventory adjust --location-id 794124 --product-id 100 --variant-id 200 \
  --quantity 50 --reason returned --dry-run
```

### 5. Multi-shop

```bash
# Thêm shop thứ 2
haravan auth login --token <TOK_2> --shop another.myharavan.com --profile alt

# List profiles
haravan profile list

# Per-command override
haravan orders count --profile alt

# Switch default
haravan profile switch alt
```

---

## Command tree (40+ commands)

```
haravan
├── auth login | status | logout | refresh
├── profile list | current | switch | remove
├── config list | paths
├── shop get
├── orders list | get | count | confirm | close | open | cancel | update
├── products list | get | count | update
│   └── variants list | get | count
├── customers list | search | get | count | groups | update
│   └── addresses list | get
├── inventory locations | location-get | adjust
├── smart orders-summary | top-products | customer-segments
└── doctor
```

Đầy đủ flags + examples: xem [docs/command-reference.md](docs/command-reference.md).

---

## Agent integration

### Claude Code (Bash tool)

```
User: "Cho tôi top 5 SP tuần này"

Claude Code spawns Bash:
  haravan smart top-products --range 7d --top 5 --output-fields title,quantity_sold,revenue

→ Stdout JSON parsed → format response in tiếng Việt
```

### n8n Execute Command node

```
{
  "command": "haravan",
  "arguments": "orders list --status pending --limit 50 --json",
  "outputBranch": "json"
}
```

→ Output JSON parse trực tiếp vào next node.

### Bash script / cron

```bash
#!/bin/bash
# Daily summary cho shop owner via Slack
TODAY=$(date -u +%Y-%m-%dT00:00:00Z)
SUMMARY=$(haravan smart orders-summary --date-from $TODAY --no-compare)
echo "$SUMMARY" | jq '.total_orders, .total_revenue, .cancel_rate_pct' | \
  curl -X POST $SLACK_WEBHOOK -d @-
```

### Custom Python agent

```python
import subprocess, json
result = subprocess.run(
    ['haravan', 'orders', 'list', '--limit', '10', '--json'],
    capture_output=True, text=True, check=True
)
orders = json.loads(result.stdout)
for o in orders:
    print(f"{o['name']}: {o['total_price']}đ")
```

Đầy đủ patterns: xem [docs/agent-integration.md](docs/agent-integration.md).

---

## Output trio (gh-style)

| Flag | Function |
|---|---|
| `--json` (default) | Pretty JSON to stdout |
| `--output-fields a,b.c` | Deep field selection (CLI-side pluck) |
| `--jq '<expr>'` | jq filter in-process (no subprocess) |
| `--template '<hbs>'` | Handlebars per-item rendering |
| `--stream` | NDJSON, flush per item (memory-bounded) |
| `--all` | Auto-paginate (cap 5000 records / 20 pages) |
| `--max-records N` / `--max-pages N` | Override caps |

Pipeline order: `--output-fields → --jq → (--template / --stream / --json)`.

---

## Exit codes

| Code | Meaning | Agent action |
|---|---|---|
| 0 | Success | continue |
| 1 | API error 4xx (Haravan) | inspect stderr, **don't retry** |
| 2 | Auth error (401/403) | re-auth, **don't loop** |
| 3 | Input/validation (CLI side) | fix prompt, **don't retry** |
| 4 | Network/timeout | **retry with backoff** |
| 5 | Internal CLI bug | report, **don't retry** |
| 130 | SIGINT (Ctrl+C) | — |

Stderr emits NDJSON envelope: `{event, level, code, message, timestamp, ...}`.

---

## Multi-shop profiles

Pierre Cardin VN có 2 shops → CLI hỗ trợ ngay:

```yaml
# ~/.config/haravan-cli/config.yml (Linux/macOS)
# %APPDATA%\haravan-cli\config.yml (Windows)
current_profile: pc-shoes
profiles:
  pc-shoes:
    shop_domain: pierrecardinshoes.myharavan.com
    auth_method: private_app
  pc-paris:
    shop_domain: pierrecardinshop.myharavan.com
    auth_method: private_app
```

Token KHÔNG ở config file — chỉ trong **OS keyring** (Windows Credential Manager / macOS Keychain / Linux Secret Service).

---

## Troubleshooting

```bash
# Doctor báo nguyên nhân
haravan doctor --json

# Verbose debug
DEBUG=1 haravan orders list

# Disable retry/rate-limit (testing)
haravan orders list --no-retry

# Rotate token
haravan auth logout --profile pc-shoes
haravan auth login --token <NEW> --shop pierrecardinshoes.myharavan.com --profile pc-shoes
```

Common errors:
- `E_AUTH_NOT_RESOLVED` → run `haravan auth login`
- `E_HARAVAN_429` → rate limit hit, CLI auto-backoff thường handle. Nếu loop, tăng `--limit` to giảm calls
- `E_NETWORK` → kiểm tra mạng / Haravan status

---

## Architecture

2 packages monorepo:

```
@trngthnh369/haravan-cli            ← binary (commander, oclif-style topic+leaf)
└── depends on
@trngthnh369/haravan-api-client     ← reusable lib (axios + middleware + types + smart formulas)
```

`haravan-api-client` dùng được standalone trong n8n custom node, scripts khác — không cần CLI.

Đầy đủ kiến trúc: xem [docs/architecture.md](docs/architecture.md).

---

## Roadmap

**v0.1.0 (current)**: 40+ commands, 4-tier auth, output trio, smart aggregations (3/7), `--dry-run`, doctor preflight, multi-shop profiles, OAuth + auto-refresh.

**v0.2.0 (planned)**:
- Schema introspection (`haravan schema get order`)
- Webhook listen (real-time event push)
- `--watch` polling for change detection
- 4 smart aggregations còn lại (inventory-health, stock-reorder, imbalance, cycle-time)
- Order-cycle-time metric (median/p90 confirm/close)

**v0.3.0**: plugin/extension system kiểu `gh extension install`.

---

## Phát triển

```bash
git clone https://github.com/trngthnh369/haravan-cli.git
cd haravan-cli
npm install
npm run build
npm test           # 82 tests
```

Test fresh install local:
```bash
npm pack --workspace=@trngthnh369/haravan-api-client
npm pack --workspace=@trngthnh369/haravan-cli
npm install -g ./trngthnh369-haravan-api-client-0.1.0.tgz
npm install -g ./trngthnh369-haravan-cli-0.1.0.tgz
haravan doctor
```

---

## Contributing

PR welcome cho:
- Smart aggregations còn thiếu (inventory-health, stock-reorder, imbalance, cycle-time)
- Schema introspection
- Webhook listen
- Tests cho mutations (real test shop)
- Bug fixes

Xem [docs/architecture.md](docs/architecture.md) trước khi PR.

---

## License

MIT — xem [LICENSE](LICENSE).

## Tác giả

Trường Thịnh — `it01@emallvietnam.vn` — [@trngthnh369](https://github.com/trngthnh369)

Cảm ơn [@pluginmd/Haravan-MCP](https://github.com/pluginmd/Haravan-MCP) cho original Smart Tools concept (RFM, DSR, GMROI formulas).
