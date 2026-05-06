# Haravan-CLI — Command reference

> Generated for v0.1.0. Run `haravan <topic> --help` for live help.

## Global behavior

- Output: stdout = data (JSON/NDJSON/template), stderr = progress + errors NDJSON
- Exit codes: `0`=ok / `1`=API / `2`=auth / `3`=input / `4`=network / `5`=internal / `130`=SIGINT
- Auth: flag → env (`HARAVAN_ACCESS_TOKEN` + `HARAVAN_SHOP_DOMAIN`) → keyring → config

---

## auth

### `auth login`

```bash
# Private app token
haravan auth login --token <TOK> --shop yourshop.myharavan.com [--profile <name>]

# OAuth 2.0
haravan auth login --oauth --app-id <ID> --app-secret <SECRET> \
  [--shop <domain>] [--profile <name>] [--port 3000] [--scope <csv>]
```

OAuth flow opens browser → callback localhost:3000 → token saved to keyring + profile metadata.

### `auth status`

```bash
haravan auth status
```

→ JSON với `current_profile`, `env_override`, `keyring_available`, profiles list.

### `auth logout`

```bash
haravan auth logout [--profile <name>]   # default: current
haravan auth logout --all                 # remove ALL profiles + keyring entries
```

### `auth refresh`

```bash
haravan auth refresh [--profile <name>]
```

Manually rotate OAuth access token (chỉ áp dụng oauth-method profiles).

---

## profile

```bash
haravan profile list             # all profiles + keyring status
haravan profile current          # print current profile name
haravan profile switch <name>    # change current_profile
haravan profile remove <name>    # delete profile + keyring entries
```

---

## config

```bash
haravan config list              # show paths + parsed config
haravan config paths             # show only directory paths
```

---

## shop

```bash
haravan shop get [--fields <csv>]
```

---

## orders

### Read

```bash
haravan orders list [common-flags] [list-flags] [output-flags]
  --status <s>                # open | closed | cancelled | any
  --financial-status <s>      # paid | pending | refunded | ...
  --fulfillment-status <s>    # fulfilled | partial | unshipped | any

haravan orders get <id> [--fields <csv>]
haravan orders count [--status <s>] [--created-at-min/max <iso>] [--updated-at-min/max <iso>]
```

### Mutations

```bash
haravan orders confirm <id> [--dry-run]
haravan orders close <id> [--dry-run]
haravan orders open <id> [--dry-run]
haravan orders cancel <id> --reason <r> [--restock] [--email] [--dry-run]
  # reason: customer | fraud | inventory | declined | other

haravan orders update <id> [--note <text>] [--tags <csv>] [--email <e>] [--phone <p>] \
  [--body-json '<json>'] [--dry-run]
```

---

## products

### Read

```bash
haravan products list [common-flags] [list-flags] [output-flags]
  --collection-id <n>
  --product-type <t>
  --vendor <v>
  --handle <h>
  --published-status <s>      # published | unpublished | any

haravan products get <id> [--fields <csv>]
haravan products count [--vendor <v>] [--product-type <t>] [--published-status <s>]
```

### Variants sub-topic

```bash
haravan products variants list --product-id <id> [--limit <n>] [--page <n>] [--fields <csv>]
haravan products variants get <id> [--fields <csv>]
haravan products variants count --product-id <id>
```

### Mutations

```bash
haravan products update <id> [--title <t>] [--vendor <v>] [--product-type <t>] \
  [--tags <csv>] [--handle <h>] [--published <bool>] [--body-html <html>] \
  [--body-json '<json>'] [--dry-run]
```

---

## customers

### Read

```bash
haravan customers list [common-flags] [list-flags] [output-flags]
haravan customers search --query <q> [--limit <n>] [--page <n>] [--fields <csv>]
haravan customers get <id> [--fields <csv>]
haravan customers count [--created-at-min/max <iso>] [--updated-at-min/max <iso>]
haravan customers groups
```

### Addresses sub-topic

```bash
haravan customers addresses list --customer-id <id>
haravan customers addresses get <addressId> --customer-id <id>
```

### Mutations

```bash
haravan customers update <id> [--email <e>] [--phone <p>] \
  [--first-name <name>] [--last-name <name>] [--note <text>] [--tags <csv>] \
  [--accepts-marketing <bool>] [--body-json '<json>'] [--dry-run]
```

---

## inventory

```bash
haravan inventory locations
haravan inventory location-get <id>

haravan inventory adjust --location-id <id> [--type adjust|set] [--reason <r>] \
  [--note <t>] [--tags <csv>] \
  (--product-id <id> --variant-id <id> --quantity <n>) | --line-items '<json>' \
  [--dry-run]
  # reason: newproduct | returned | productionofgoods | damaged | shrinkage | promotion | transfer
  # type: adjust (default, +/-) | set (replace)
  # max 200 line items per request
```

---

## smart (aggregations)

```bash
haravan smart orders-summary [--range 7d|14d|30d|90d|today|yesterday] \
  [--date-from <iso>] [--date-to <iso>] [--no-compare]

haravan smart top-products [--range <r>] [--top <n>] \
  [--group-by product|variant] [--include-cancelled]

haravan smart customer-segments [--min-orders <n>] [--include-records]
  # 8 segments: Champions/Loyal/Potential_Loyalists/New/At_Risk/Hibernating/Lost/Others
```

---

## doctor

```bash
haravan doctor [--json] [--check <name>] [--profile <name>]
  # checks: auth | rate_limit | latency | shop_info | schemas | config
  # exit: 0=ok / 1=warn / 2=critical
```

---

## Common flags (reused across topics)

### auth flags (mọi command có hit API)

```
-t, --access-token <token>    override auth chain
-s, --shop <domain>           override shop
-p, --profile <name>          select non-default profile
```

### list flags (orders/products/customers list)

```
--page <n>                    page number (default 1)
--limit <n>                   per page (default 50, max 250)
--since-id <id>               results after this ID
--fields <csv>                Haravan-side projection
--created-at-min/max <iso>    date filter
--updated-at-min/max <iso>    date filter
```

### output flags (orders/products/customers list)

```
--output-fields <csv>         CLI-side dot-path pluck (e.g. id,line_items.title)
--jq '<expr>'                 in-process node-jq filter
--template '<hbs>'            handlebars per-item
--stream                      NDJSON, flush per item
--all                         auto-paginate (cap 5000 records, 20 pages)
--max-records <n>             override --all max records
--max-pages <n>               override --all max pages
```

### retry flags (mọi command)

```
--no-retry                    disable retry middleware
--max-retries <n>             override (default 3)
--timeout <ms>                request timeout (default 30000)
```

---

## Examples

### Daily ops dashboard

```bash
TODAY=$(date -u +%Y-%m-%dT00:00:00Z)
haravan smart orders-summary --date-from $TODAY --no-compare > today.json
haravan smart top-products --range 1d --top 10 > top.json
haravan smart customer-segments --min-orders 1 > segments.json
```

### Bulk export 5000 products

```bash
haravan products list --all --max-records 5000 --stream \
  --output-fields id,title,vendor,product_type,handle \
  > products.ndjson 2> progress.log
```

### Cancel pending orders > 7 days old

```bash
haravan orders list --status open --financial-status pending \
  --updated-at-max $(date -u -d '7 days ago' +%Y-%m-%dT00:00:00Z) \
  --jq '.[].id' \
  | while read id; do
      haravan orders cancel $id --reason customer --restock --dry-run
    done
```

### Multi-shop revenue compare

```bash
for profile in pc-shoes pc-paris; do
  haravan smart orders-summary --profile $profile --range 7d --no-compare \
    --jq "{shop: \"$profile\", revenue: .total_revenue, orders: .total_orders}"
done
```
