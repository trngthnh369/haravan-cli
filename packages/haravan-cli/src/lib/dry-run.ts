/**
 * Helper for --dry-run support across mutation commands.
 * If dry-run, print the would-be request envelope to stdout and skip the API call.
 */
export interface DryRunEnvelope {
  dry_run: true;
  method: string;
  path: string;
  body?: unknown;
  preview?: string;
}

export function emitDryRun(env: DryRunEnvelope, stream: NodeJS.WritableStream = process.stdout): void {
  stream.write(JSON.stringify(env, null, 2) + '\n');
}
