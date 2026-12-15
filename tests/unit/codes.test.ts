import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeCode } from '../../functions/_lib/codes';

describe('normalizeCode', () => {
  it('accepts and normalises valid codes', () => {
    expect(normalizeCode('EMBER-WYVERN-4821')).toBe('EMBER-WYVERN-4821');
    expect(normalizeCode('  ember wyvern 4821\n')).toBe('EMBER-WYVERN-4821');
    expect(normalizeCode('ember_wyvern__4821')).toBe('EMBER-WYVERN-4821');
    expect(normalizeCode('Ember--Wyvern-4821')).toBe('EMBER-WYVERN-4821');
  });

  it('rejects malformed input', () => {
    expect(normalizeCode('')).toBeNull();
    expect(normalizeCode('EMBER-WYVERN-482')).toBeNull();
    expect(normalizeCode('EMBER-4821')).toBeNull();
    expect(normalizeCode('code:EMBER-WYVERN-4821')).toBeNull();
    expect(normalizeCode('x'.repeat(500))).toBeNull();
  });
});

describe('make-codes', () => {
  it('prints the asked number of distinct valid codes from the word list', () => {
    const out = execFileSync('node', ['tools/make-codes.mjs', '25'], { encoding: 'utf8' });
    const lines = out.split('\n').filter(Boolean);
    const words: string[] = JSON.parse(readFileSync('tools/words.json', 'utf8'));
    expect(lines).toHaveLength(25);
    expect(new Set(lines).size).toBe(25);
    for (const line of lines) {
      expect(normalizeCode(line)).toBe(line);
      const [a, b] = line.split('-');
      expect(words).toContain(a);
      expect(words).toContain(b);
    }
  });
});
