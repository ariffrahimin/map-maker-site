// Prints tester codes (WORD-WORD-NNNN), one per line: node tools/make-codes.mjs [count=5]
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';

const words = JSON.parse(readFileSync(new URL('./words.json', import.meta.url), 'utf8'));
const count = process.argv[2] === undefined ? 5 : Number(process.argv[2]);
if (!Number.isInteger(count) || count < 1) {
  console.error('Usage: node tools/make-codes.mjs [count]');
  process.exit(1);
}

const codes = new Set();
while (codes.size < count) {
  const a = randomInt(words.length);
  const b = randomInt(words.length);
  if (a === b) continue;
  const digits = String(randomInt(10000)).padStart(4, '0');
  codes.add(`${words[a]}-${words[b]}-${digits}`);
}
console.log([...codes].join('\n'));
