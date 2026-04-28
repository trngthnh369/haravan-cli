export const ExitCode = {
  OK: 0,
  API_ERROR: 1,
  AUTH_ERROR: 2,
  INPUT_ERROR: 3,
  NETWORK_ERROR: 4,
  INTERNAL: 5,
  SIGINT: 130,
} as const;

export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];
