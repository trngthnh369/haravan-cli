# Changelog

Tất cả thay đổi đáng chú ý của project sẽ được ghi nhận trong file này.

Format theo [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
project tuân thủ [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- 2026-04-28: **Phase 2** hoàn thành — vertical slice `auth login` + `shop get` end-to-end:
  - `@trngthnh369/haravan-api-client`: HaravanClient (axios + Bearer), HaravanError (auth/rate/server flags), parse `x-haravan-api-call-limit`, getShop resource.
  - `@trngthnh369/haravan-cli`: config layer (XDG/APPDATA paths, atomic YAML write `0o600`), keytar wrapper (graceful fallback), 4-tier auth resolver (flag→env→keyring→config), JSON output, NDJSON error envelope.
  - 4 commands: `auth login`, `auth status`, `auth logout` (+ `--all`), `shop get` (warn khi `--access-token` qua flag).
  - 23 tests pass (8 api-client + 15 cli, vitest + axios-mock-adapter).
- 2026-04-28: Phase 1 hoàn thành — monorepo skeleton + tooling (workspaces, TypeScript ESM, vitest, commander, exit codes enum, dummy tests).

## [0.1.0] - TBD

### Added

- v0.1.0 MVP target (4-5 tuần): 50+ commands, auth 4-tier, output trio, 5 capabilities (schema/webhook/watch/fields-stream/doctor).
