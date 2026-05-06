# Haravan-CLI — Agent integration patterns

Patterns để gọi Haravan-CLI từ các AI agent runtime phổ biến.

## Claude Code (Bash tool)

Claude Code có Bash tool sẵn. Setup 1 lần:

```bash
npm install -g @trngthnh369/haravan-cli
haravan auth login --token <TOK> --shop yourshop.myharavan.com
```

Sau đó Claude Code tự nhận biết:

> User: "Cho tôi tổng quan đơn hàng tuần này"
>
> Claude Code spawn:
> ```bash
> haravan smart orders-summary --range 7d
> ```
> → parse JSON → format response Vietnamese

### Recipes

Dùng `--jq` để Claude Code lấy đúng trường cần thiết:

```bash
haravan orders list --limit 20 --jq '
  [.[] | {id, name, total_price, status: .financial_status}] |
  group_by(.status) | map({status: .[0].status, count: length, total: (map(.total_price | tonumber) | add)})
'
```

### Permission pattern

Allowlist trong `~/.claude/settings.json`:

```json
{
  "permissions": {
    "allow": [
      "Bash(haravan:*)",
      "Bash(haravan auth status:*)",
      "Bash(haravan orders list:*)",
      "Bash(haravan orders count:*)",
      "Bash(haravan products list:*)",
      "Bash(haravan smart *:*)",
      "Bash(haravan doctor:*)"
    ],
    "deny": [
      "Bash(haravan auth login:*)",
      "Bash(haravan orders cancel:*)",
      "Bash(haravan inventory adjust:*)"
    ]
  }
}
```

→ Read commands tự động OK, mutations cần user confirm. Khuyến khích dùng `--dry-run` trong allowlist riêng.

---

## n8n Execute Command node

```json
{
  "parameters": {
    "command": "haravan",
    "additionalArguments": "orders list --status pending --limit 50 --json",
    "options": {
      "outputBranch": "json"
    }
  },
  "type": "n8n-nodes-base.executeCommand"
}
```

Output stdout JSON tự động parse vào next node.

### Cron pattern

n8n Schedule trigger (mỗi 15 phút) → Execute Command → IF → Slack/Email:

```bash
haravan smart orders-summary --range 1h --no-compare \
  --jq '{orders: .total_orders, cancel_rate: .cancel_rate_pct}'
```

→ IF `cancel_rate > 10` → alert Slack.

### n8n trên Linux server (no keyring)

Container/VPS không có OS keyring → dùng env var:

```bash
# .env
HARAVAN_ACCESS_TOKEN=...
HARAVAN_SHOP_DOMAIN=yourshop.myharavan.com
```

CLI auth resolver tự fallback từ keyring → env var. Không cần `auth login`.

---

## GitHub Actions / CI

```yaml
- name: Daily Haravan summary
  env:
    HARAVAN_ACCESS_TOKEN: ${{ secrets.HARAVAN_ACCESS_TOKEN }}
    HARAVAN_SHOP_DOMAIN: ${{ secrets.HARAVAN_SHOP_DOMAIN }}
  run: |
    npm install -g @trngthnh369/haravan-cli
    haravan smart orders-summary --range 1d --no-compare > summary.json
    haravan smart top-products --range 7d --top 5 > top.json
- uses: actions/upload-artifact@v4
  with:
    name: haravan-daily
    path: '*.json'
```

---

## Custom Python agent

```python
import subprocess
import json

def haravan(args: list[str]) -> dict | list:
    result = subprocess.run(
        ['haravan', *args, '--json'] if '--json' not in args else ['haravan', *args],
        capture_output=True, text=True
    )
    if result.returncode != 0:
        # stderr is NDJSON error envelope
        for line in result.stderr.strip().split('\n'):
            if line.strip():
                err = json.loads(line)
                if err.get('event') == 'error':
                    raise RuntimeError(f"{err['code']}: {err['message']}")
        raise RuntimeError(f"haravan exit {result.returncode}: {result.stderr}")
    return json.loads(result.stdout)


# Usage
shop = haravan(['shop', 'get'])
orders = haravan(['orders', 'list', '--limit', '10', '--output-fields', 'id,name,total_price'])
top = haravan(['smart', 'top-products', '--range', '7d', '--top', '5'])

print(f"{shop['name']}: top SKU = {top['rows'][0]['title']}")
```

### Streaming pattern (large lists)

```python
import subprocess, json

proc = subprocess.Popen(
    ['haravan', 'products', 'list', '--all', '--max-records', '5000',
     '--stream', '--output-fields', 'id,title,vendor'],
    stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True
)

for line in proc.stdout:
    item = json.loads(line)
    # process item incrementally — no OOM for 5000+ items
    print(item['title'])

proc.wait()
```

---

## Custom TypeScript agent (without CLI subprocess)

Nếu agent chạy Node, có thể dùng `@trngthnh369/haravan-api-client` trực tiếp — không cần spawn CLI:

```typescript
import { HaravanClient, getShop, listOrders, computeOrdersSummary } from '@trngthnh369/haravan-api-client';

const client = new HaravanClient({
  shopDomain: 'yourshop.myharavan.com',
  accessToken: process.env.HARAVAN_ACCESS_TOKEN!,
});

const shop = await getShop(client);
const orders = await listOrders(client, { created_at_min: '2026-04-29T00:00:00Z' });
const summary = computeOrdersSummary(orders.data);
console.log(summary);
```

Đây là path nhanh nhất (không có subprocess overhead). CLI chỉ cần thiết khi agent runtime không Node hoặc không có file system access.

---

## Bash one-liners

```bash
# Doanh thu hôm nay (Vietnamese formatted)
haravan smart orders-summary --range 1d --no-compare \
  --template "Hôm nay: {{total_orders}} đơn / {{total_revenue}}đ / AOV {{aov}}đ"

# Top 5 vendor theo doanh thu
haravan orders list --all --max-records 1000 --output-fields line_items.vendor,total_price \
  --jq 'group_by(.line_items[0].vendor) | map({vendor: .[0].line_items[0].vendor, revenue: ([.[].total_price | tonumber] | add)}) | sort_by(-.revenue) | .[:5]'

# Đơn pending > 24h cần xử lý
haravan orders list --status open --financial-status pending \
  --updated-at-max $(date -u -d '24 hours ago' +%Y-%m-%dT%H:%M:%SZ) \
  --jq '.[] | "Order #\(.name) chờ \(.created_at) | \(.total_price)đ"'
```

---

## Troubleshooting agent setups

### `E_AUTH_NOT_RESOLVED`

Agent chạy ở môi trường không có keyring (Docker, CI):
- Dùng env var: `export HARAVAN_ACCESS_TOKEN=... HARAVAN_SHOP_DOMAIN=...`
- Hoặc mount config: `mkdir -p ~/.config/haravan-cli && cp config.yml ~/.config/haravan-cli/`

### `keytar` install fail

Một số headless Linux thiếu `libsecret-1-dev`:
```bash
apt install libsecret-1-dev
npm rebuild keytar
```

Hoặc skip keytar và dùng env var (CLI auto-fallback).

### Permission denied trên Windows

Ngrok/ngrok lite hoặc antivirus chặn `keytar.node`. Chạy với admin lần đầu hoặc allowlist `node_modules\keytar`.

### Rate limit hit `E_HARAVAN_429`

CLI có pre-flight throttle nhưng có thể vẫn hit nếu nhiều shell parallel:
- Tăng `--limit 250` để giảm số calls
- Hoặc serialize calls trong agent loop
- `haravan doctor --json` xem `rate_limit.headroom_pct` trước khi bulk
