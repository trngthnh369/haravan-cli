import { describe, it, expect } from 'vitest';
import { applyTemplate } from '../src/output/template.js';
import { writeNdjsonLine, writeNdjson } from '../src/output/stream.js';
import { formatAndWrite } from '../src/output/format.js';
import { Writable } from 'node:stream';

function captureStream(): { stream: Writable; chunks: string[] } {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, cb) {
      chunks.push(chunk.toString());
      cb();
    },
  });
  return { stream, chunks };
}

describe('template (handlebars)', () => {
  it('renders single object', () => {
    const out = applyTemplate({ name: 'A', price: 100 }, '{{name}}: {{price}}đ');
    expect(out).toBe('A: 100đ');
  });

  it('renders array per-item joined by newline', () => {
    const out = applyTemplate(
      [{ name: 'A' }, { name: 'B' }],
      '- {{name}}',
    );
    expect(out).toBe('- A\n- B');
  });
});

describe('NDJSON stream', () => {
  it('writeNdjsonLine writes one JSON line', () => {
    const { stream, chunks } = captureStream();
    writeNdjsonLine({ id: 1 }, stream);
    expect(chunks.join('')).toBe('{"id":1}\n');
  });

  it('writeNdjson writes one line per item for array', () => {
    const { stream, chunks } = captureStream();
    writeNdjson([{ id: 1 }, { id: 2 }, { id: 3 }], stream);
    expect(chunks.join('')).toBe('{"id":1}\n{"id":2}\n{"id":3}\n');
  });

  it('writeNdjson writes single line for non-array', () => {
    const { stream, chunks } = captureStream();
    writeNdjson({ count: 42 }, stream);
    expect(chunks.join('')).toBe('{"count":42}\n');
  });
});

describe('format pipeline', () => {
  it('default: pretty JSON', async () => {
    const { stream, chunks } = captureStream();
    await formatAndWrite([{ id: 1, name: 'A' }], {}, stream);
    expect(chunks.join('')).toContain('"id": 1');
    expect(chunks.join('')).toContain('"name": "A"');
  });

  it('outputFields plucks before write', async () => {
    const { stream, chunks } = captureStream();
    await formatAndWrite(
      [{ id: 1, name: 'A', secret: 'x' }, { id: 2, name: 'B', secret: 'y' }],
      { outputFields: 'id,name' },
      stream,
    );
    const out = chunks.join('');
    expect(out).toContain('"id": 1');
    expect(out).toContain('"name": "A"');
    expect(out).not.toContain('secret');
  });

  it('stream mode emits NDJSON', async () => {
    const { stream, chunks } = captureStream();
    await formatAndWrite(
      [{ id: 1 }, { id: 2 }],
      { stream: true },
      stream,
    );
    expect(chunks.join('')).toBe('{"id":1}\n{"id":2}\n');
  });

  it('template mode renders handlebars', async () => {
    const { stream, chunks } = captureStream();
    await formatAndWrite(
      [{ name: 'A' }, { name: 'B' }],
      { template: '* {{name}}' },
      stream,
    );
    expect(chunks.join('')).toBe('* A\n* B\n');
  });

  it('outputFields composes with stream', async () => {
    const { stream, chunks } = captureStream();
    await formatAndWrite(
      [{ id: 1, name: 'A', secret: 'x' }, { id: 2, name: 'B', secret: 'y' }],
      { outputFields: 'id', stream: true },
      stream,
    );
    expect(chunks.join('')).toBe('{"id":1}\n{"id":2}\n');
  });
});
