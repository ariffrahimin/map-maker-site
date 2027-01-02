/** A name as people wrote it, in any script: one line, at most 80 characters, no half emoji. */
export function cleanName(name: unknown, instead: string): string {
  const text = typeof name === 'string' ? name.replace(/\p{Cs}/gu, '').replace(/\s+/g, ' ').replace(/\p{Cc}/gu, '').trim() : '';
  return Array.from(text).slice(0, 80).join('').trim() || instead;
}
