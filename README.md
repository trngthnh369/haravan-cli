# Haravan-CLI

Agent-only CLI cho Haravan e-commerce — JSON/NDJSON output, semantic exit codes, schema introspection, webhook listen.

> **Status**: v0.1.0 dưới phát triển. Phase 1 (skeleton) hoàn thành 2026-04-28. Xem [plan.md](./plans/) cho roadmap.

## Cài đặt

```bash
npm install -g @trngthnh369/haravan-cli
```

Yêu cầu Node ≥20.

## Quickstart (sẽ có khi v0.1.0 ra)

```bash
haravan auth login --token <YOUR_TOKEN> --shop <shop-domain>.myharavan.com
haravan shop get --json
haravan orders list --since 2026-04-01 --json id,name,total_price
haravan doctor --json
```

## Tinh thần thiết kế

- **Agent-only**: thiết kế cho AI agent (Claude Code, n8n, Cursor, custom agent) gọi qua subprocess, không cho người gõ tay.
- **Machine-readable**: JSON/NDJSON output, exit codes 0/1/2/3/4/5 có semantic, stderr NDJSON cho progress + error envelope.
- **5 capabilities moat**: schema introspection, webhook listen, `--watch`, `--fields/--stream`, `doctor --json`.
- **Pattern n8nctl**: monorepo + extracted reusable lib + auth 4-tier (flag → env → keytar → config) + multi-shop profile.

## Workspace

```
haravan-cli/
├── packages/
│   ├── haravan-cli/                 ← @trngthnh369/haravan-cli (binary)
│   └── haravan-api-client/          ← @trngthnh369/haravan-api-client (lib)
├── docs/
│   └── specs/                       ← design spec
└── plans/                           ← phase plans
```

## Phát triển

```bash
git clone https://github.com/trngthnh369/haravan-cli.git
cd haravan-cli
npm install
npm run build
npm test
```

## License

MIT — xem [LICENSE](./LICENSE).

## Tác giả

Trường Thịnh — `it01@emallvietnam.vn` — [@trngthnh369](https://github.com/trngthnh369)
