export function writeJson(data: unknown, stream: NodeJS.WritableStream = process.stdout): void {
  stream.write(JSON.stringify(data, null, 2) + '\n');
}
