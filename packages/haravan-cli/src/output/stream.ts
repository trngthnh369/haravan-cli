/**
 * Write a single item as NDJSON line + flush. Suitable for streaming pagination.
 */
export function writeNdjsonLine(item: unknown, stream: NodeJS.WritableStream = process.stdout): void {
  stream.write(JSON.stringify(item) + '\n');
}

/**
 * Write whole payload (array or object) as NDJSON: array → one item per line,
 * object → single line.
 */
export function writeNdjson(data: unknown, stream: NodeJS.WritableStream = process.stdout): void {
  if (Array.isArray(data)) {
    for (const item of data) {
      stream.write(JSON.stringify(item) + '\n');
    }
  } else {
    stream.write(JSON.stringify(data) + '\n');
  }
}
