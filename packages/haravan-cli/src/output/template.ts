import Handlebars from 'handlebars';

/**
 * Render handlebars template against data.
 * If data is array, render template per-item joined by newline.
 */
export function applyTemplate(data: unknown, templateStr: string): string {
  const compiled = Handlebars.compile(templateStr, { noEscape: true });
  if (Array.isArray(data)) {
    return data.map((item) => compiled(item as Record<string, unknown>)).join('\n');
  }
  return compiled(data as Record<string, unknown>);
}
