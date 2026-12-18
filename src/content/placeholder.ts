/**
 * Placeholder helper. Every unknown personal fact is written as
 * `[PLACEHOLDER: what goes here]` so it is searchable across the repo.
 * In dev mode (`npm run dev`) placeholders render with a dashed amber outline.
 */
export const P = (what: string) => `[PLACEHOLDER: ${what}]`;

export const isPlaceholder = (value: unknown): boolean =>
  typeof value === 'string' && value.includes('[PLACEHOLDER:');

/** True when a URL is real (not empty, not a placeholder). */
export const isRealUrl = (value?: string): value is string =>
  !!value && !isPlaceholder(value) && /^(https?:|mailto:|\/)/.test(value);

/** Short label for 3D text, where a long placeholder sentence would not fit. */
export const short3D = (value: string, fallback = '— — —') => (isPlaceholder(value) ? fallback : value);
