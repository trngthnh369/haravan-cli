import { run as nodeJqRun } from 'node-jq';

type JqJson = Parameters<typeof nodeJqRun>[1];

/**
 * Apply jq filter to data using node-jq.
 */
export async function applyJqFilter(data: unknown, filter: string): Promise<unknown> {
  const result = await nodeJqRun(filter, data as JqJson, { input: 'json', output: 'json' });
  return result;
}
