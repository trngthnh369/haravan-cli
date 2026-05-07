import { Command } from 'commander';
import { HaravanClient, getShop, listLocations } from '@trngthnh369/haravan-api-client';
import { resolveAuth, AuthResolutionError } from '../auth/resolver.js';
import { loadConfig } from '../config/loader.js';
import { listKeyringAccounts, isKeyringAvailable } from '../auth/keyring.js';
import { ExitCode } from '../lib/exit-codes.js';

const VERSION = '0.1.1';

type CheckStatus = 'ok' | 'warn' | 'fail' | 'pending';

interface CheckResult {
  status: CheckStatus;
  [key: string]: unknown;
}

interface Recommendation {
  severity: 'warn' | 'critical';
  check: string;
  message: string;
  suggested_action?: string;
}

interface DoctorReport {
  version: string;
  timestamp: string;
  profile: string | null;
  checks: Record<string, CheckResult>;
  recommendations: Recommendation[];
}

const CHECK_NAMES = ['auth', 'rate_limit', 'latency', 'shop_info', 'schemas', 'config'] as const;
type CheckName = (typeof CHECK_NAMES)[number];

export function buildDoctorCommand(): Command {
  return new Command('doctor')
    .description('Preflight health check — auth, rate-limit headroom, latency, shop info, config')
    .option('--json', 'output structured JSON (default for agents)', true)
    .option('--check <name>', `run a single check: ${CHECK_NAMES.join(', ')}`)
    .option('-p, --profile <name>', 'profile to check (default: current)')
    .option('-t, --access-token <token>', 'access token override')
    .option('-s, --shop <domain>', 'shop domain override')
    .action(async (opts: { check?: string; profile?: string; accessToken?: string; shop?: string }) => {
      const which = (opts.check ?? 'all') as CheckName | 'all';
      if (which !== 'all' && !CHECK_NAMES.includes(which)) {
        process.stderr.write(JSON.stringify({
          event: 'error',
          level: 'error',
          code: 'E_INVALID_CHECK',
          message: `Unknown check "${which}". Valid: ${CHECK_NAMES.join(', ')}`,
        }) + '\n');
        process.exit(ExitCode.INPUT_ERROR);
      }

      const report: DoctorReport = {
        version: VERSION,
        timestamp: new Date().toISOString(),
        profile: null,
        checks: {},
        recommendations: [],
      };

      // Resolve auth (may fail → captured into auth check)
      let client: HaravanClient | null = null;
      let authResolved: { profileName: string | null; shopDomain: string; method: string } | null = null;

      try {
        const auth = await resolveAuth({
          flagToken: opts.accessToken,
          flagShop: opts.shop,
          flagProfile: opts.profile,
        });
        report.profile = auth.profileName;
        const cfg = await loadConfig();
        const profileEntry = auth.profileName && cfg.profiles?.[auth.profileName];
        const method = profileEntry ? profileEntry.auth_method : auth.source;
        authResolved = { profileName: auth.profileName, shopDomain: auth.shopDomain, method };
        client = new HaravanClient({
          shopDomain: auth.shopDomain,
          accessToken: auth.accessToken,
          retry: { disabled: true },
        });
        if (which === 'all' || which === 'auth') {
          report.checks['auth'] = {
            status: 'ok',
            method,
            shop_domain: auth.shopDomain,
            source: auth.source,
            ...(auth.profileName ? { profile: auth.profileName } : {}),
          };
        }
      } catch (err: unknown) {
        if (which === 'all' || which === 'auth') {
          if (err instanceof AuthResolutionError) {
            report.checks['auth'] = { status: 'fail', error: err.message, hint: err.hint };
          } else {
            report.checks['auth'] = { status: 'fail', error: (err as Error).message };
          }
          report.recommendations.push({
            severity: 'critical',
            check: 'auth',
            message: 'Authentication not resolved — cannot run downstream checks',
            suggested_action: 'haravan auth login --token <TOKEN> --shop <SHOP>.myharavan.com',
          });
        }
      }

      // Config check (independent of auth)
      if (which === 'all' || which === 'config') {
        try {
          const cfg = await loadConfig();
          const profilesCount = Object.keys(cfg.profiles ?? {}).length;
          const keyringAccounts = await listKeyringAccounts();
          report.checks['config'] = {
            status: 'ok',
            current_profile: cfg.current_profile ?? null,
            profiles_count: profilesCount,
            keyring_available: await isKeyringAvailable(),
            keyring_entries_count: keyringAccounts.length,
          };
          if (profilesCount === 0) {
            report.recommendations.push({
              severity: 'warn',
              check: 'config',
              message: 'No profiles configured',
              suggested_action: 'haravan auth login --token <TOKEN> --shop <SHOP>.myharavan.com',
            });
          }
        } catch (err: unknown) {
          report.checks['config'] = { status: 'fail', error: (err as Error).message };
        }
      }

      // Schemas check (Phase 7 will populate)
      if (which === 'all' || which === 'schemas') {
        report.checks['schemas'] = {
          status: 'pending',
          bundled_count: 0,
          message: 'Schema introspection ships in Phase 7',
        };
      }

      // Live checks require client
      if (client && authResolved) {
        // Latency: 3 ping avg
        if (which === 'all' || which === 'latency') {
          const samples: number[] = [];
          let latencyError: string | undefined;
          for (let i = 0; i < 3; i++) {
            const t0 = Date.now();
            try {
              await getShop(client);
              samples.push(Date.now() - t0);
            } catch (err: unknown) {
              latencyError = (err as Error).message;
              break;
            }
          }
          if (samples.length === 3) {
            const avg = Math.round(samples.reduce((a, b) => a + b, 0) / 3);
            const min = Math.min(...samples);
            const status: CheckStatus = avg > 2000 ? 'warn' : 'ok';
            report.checks['latency'] = {
              status,
              ping_ms_avg: avg,
              ping_ms_min: min,
              samples,
            };
            if (status === 'warn') {
              report.recommendations.push({
                severity: 'warn',
                check: 'latency',
                message: `Average latency ${avg}ms exceeds 2000ms — consider checking network / Haravan status`,
              });
            }
          } else {
            report.checks['latency'] = { status: 'fail', error: latencyError ?? 'no samples' };
          }
        }

        // Rate limit headroom (use bucket snapshot from client after latency pings)
        if (which === 'all' || which === 'rate_limit') {
          const snap = client.getBucketSnapshot();
          const headroomPct = Math.round(((snap.max - snap.used) / snap.max) * 100);
          const status: CheckStatus = headroomPct < 30 ? 'warn' : 'ok';
          report.checks['rate_limit'] = {
            status,
            used: snap.used,
            max: snap.max,
            headroom_pct: headroomPct,
            leak_rate_per_sec: snap.leakRatePerSec,
          };
          if (status === 'warn') {
            report.recommendations.push({
              severity: 'warn',
              check: 'rate_limit',
              message: `Rate-limit headroom ${headroomPct}% — agent should batch or sleep before bulk ops`,
              suggested_action: `wait_seconds:${Math.ceil(snap.used / snap.leakRatePerSec)}`,
            });
          }
        }

        // Shop info
        if (which === 'all' || which === 'shop_info') {
          try {
            const [shopRes, locRes] = await Promise.all([
              getShop(client),
              listLocations(client).catch(() => ({ data: [], status: 0, rateLimit: { used: 0, max: 80 } })),
            ]);
            report.checks['shop_info'] = {
              status: 'ok',
              shop_id: shopRes.data.id,
              shop_name: shopRes.data.name,
              currency: shopRes.data.currency,
              plan: shopRes.data['plan_name'],
              timezone: shopRes.data.timezone,
              locations_count: Array.isArray(locRes.data) ? locRes.data.length : 0,
            };
          } catch (err: unknown) {
            report.checks['shop_info'] = { status: 'fail', error: (err as Error).message };
          }
        }
      } else {
        for (const c of ['latency', 'rate_limit', 'shop_info'] as const) {
          if ((which === 'all' || which === c) && !report.checks[c]) {
            report.checks[c] = { status: 'pending', message: 'skipped — auth not resolved' };
          }
        }
      }

      process.stdout.write(JSON.stringify(report, null, 2) + '\n');

      // Compute exit code
      const statuses = Object.values(report.checks).map((c) => c.status);
      const hasCritical = report.recommendations.some((r) => r.severity === 'critical') || statuses.includes('fail');
      const hasWarn = statuses.includes('warn');
      if (hasCritical) process.exit(2);
      if (hasWarn) process.exit(1);
      process.exit(0);
    });
}
