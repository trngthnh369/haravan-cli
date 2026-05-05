import { pluckFields } from '../lib/output-fields.js';
import { applyJqFilter } from './jq.js';
import { applyTemplate } from './template.js';
import { writeNdjson } from './stream.js';

export interface FormatOptions {
  outputFields?: string;
  jq?: string;
  template?: string;
  stream?: boolean;
}

/**
 * Apply format pipeline in order: outputFields → jq → template/stream/json.
 * Writes result to stdout.
 */
export async function formatAndWrite(data: unknown, opts: FormatOptions, stream: NodeJS.WritableStream = process.stdout): Promise<void> {
  let result: unknown = data;

  if (opts.outputFields) {
    result = pluckFields(result, opts.outputFields);
  }

  if (opts.jq) {
    result = await applyJqFilter(result, opts.jq);
    // node-jq returns a string when filter emits multiple values (one JSON per line).
    // Pass through directly without re-stringifying.
    if (typeof result === 'string') {
      stream.write(result + (result.endsWith('\n') ? '' : '\n'));
      return;
    }
  }

  if (opts.template) {
    const rendered = applyTemplate(result, opts.template);
    stream.write(rendered + (rendered.endsWith('\n') ? '' : '\n'));
    return;
  }

  if (opts.stream) {
    writeNdjson(result, stream);
    return;
  }

  stream.write(JSON.stringify(result, null, 2) + '\n');
}
