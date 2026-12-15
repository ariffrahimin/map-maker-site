const CODE_FORMAT = /^[A-Z]{2,12}-[A-Z]{2,12}-[0-9]{4}$/;
const MAX_INPUT_LENGTH = 64;

/** Returns the canonical tester code, or null when the input is not one. */
export function normalizeCode(input: string): string | null {
  if (input.length > MAX_INPUT_LENGTH) return null;
  const code = input.trim().toUpperCase().replace(/[\s_-]+/g, '-');
  return CODE_FORMAT.test(code) ? code : null;
}
