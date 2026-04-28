export type LogLevel = 'error' | 'warn' | 'info' | 'debug';

export interface ErrorEnvelope {
  event: 'error' | 'warn' | 'info' | 'progress';
  level: LogLevel;
  code: string;
  message: string;
  timestamp: string;
  [key: string]: unknown;
}

export function emitErrorEnvelope(
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
  stream: NodeJS.WritableStream = process.stderr,
): void {
  const env: ErrorEnvelope = {
    event: 'error',
    level: 'error',
    code,
    message,
    timestamp: new Date().toISOString(),
    ...extra,
  };
  stream.write(JSON.stringify(env) + '\n');
}

export function emitWarn(
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
  stream: NodeJS.WritableStream = process.stderr,
): void {
  const env: ErrorEnvelope = {
    event: 'warn',
    level: 'warn',
    code,
    message,
    timestamp: new Date().toISOString(),
    ...extra,
  };
  stream.write(JSON.stringify(env) + '\n');
}
