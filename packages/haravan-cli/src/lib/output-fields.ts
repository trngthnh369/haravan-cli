/**
 * Pluck a list of dot-paths from an object/array tree.
 * `--fields id,name,line_items.title,line_items.quantity`
 */
export function pluckFields<T = unknown>(data: T, fields: string[] | string | undefined): unknown {
  if (!fields) return data;
  const list = Array.isArray(fields) ? fields : fields.split(',').map((f) => f.trim()).filter(Boolean);
  if (list.length === 0) return data;

  if (Array.isArray(data)) {
    return data.map((item) => pluckOne(item, list));
  }
  return pluckOne(data, list);
}

function pluckOne(item: unknown, fields: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const path of fields) {
    setDotted(out, path, getDotted(item, path));
  }
  return out;
}

function getDotted(obj: unknown, path: string): unknown {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur == null) return undefined;
    if (Array.isArray(cur)) {
      // Map across array → return array of values for this remaining sub-path
      const remaining = parts.slice(parts.indexOf(p)).join('.');
      return cur.map((el) => getDotted(el, remaining));
    }
    if (typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
}

function setDotted(target: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let cur = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i] ?? '';
    if (!(k in cur) || typeof cur[k] !== 'object' || cur[k] === null) {
      cur[k] = {};
    }
    cur = cur[k] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1] ?? ''] = value;
}
