/** A name as people wrote it, in any script: one line, at most 80 characters, no half emoji, and something in it that can be seen. */
export function cleanName(name: unknown, instead: string): string {
  const text = typeof name === 'string' ? name.replace(/\p{Cs}/gu, '').replace(/\s+/g, ' ').replace(/\p{Cc}/gu, '').trim() : '';
  const short = Array.from(text).slice(0, 80).join('').trim();
  return /[^\p{Cf}\p{Z}\p{Default_Ignorable_Code_Point}]/u.test(short) ? short : instead;
}
