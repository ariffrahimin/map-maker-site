import { expect, it } from 'vitest';
import { cleanName } from '../../functions/_lib/names';

it.each([['\u200b', '-'], [' \u200b\u2060 ', '-'], ['\u3164', '-'], ['', '-'], ['👩‍🚀', '👩‍🚀'], ['می‌خواهم', 'می‌خواهم'], ['.', '.']])('a name that can be seen: %j', (name, is) => {
  expect(cleanName(name, '-')).toBe(is);
});
