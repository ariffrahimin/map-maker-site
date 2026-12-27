// The art packs the app downloads: public/packs/, made in the app's repository (docs/packs.md there).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = join(__dirname, '../../public/packs');
const list = JSON.parse(readFileSync(join(dir, 'packs.json'), 'utf8')) as { format: number; packs: { id: string; version: number; file: string; picture: string; size: number; sha256: string }[] };

describe('the art packs', () => {
  it('lists Haunted Valley', () => {
    expect(list.format).toBe(1);
    expect(list.packs.map((p) => p.id)).toEqual(['haunted-valley']);
  });

  it.each(list.packs.map((p) => [p.id, p] as const))('%s is there as listed, with its picture', (_id, p) => {
    const zip = readFileSync(join(dir, p.file));
    expect(zip.length).toBe(p.size);
    expect(createHash('sha256').update(zip).digest('hex')).toBe(p.sha256);
    const picture = readFileSync(join(dir, p.picture));
    expect(picture.toString('latin1', 0, 4) + picture.toString('latin1', 8, 12)).toBe('RIFFWEBP');
  });

  it('has no file larger than Cloudflare Pages takes', () => {
    for (const f of readdirSync(dir)) expect(statSync(join(dir, f)).size, f).toBeLessThanOrEqual(25_000_000);
  });

  it('may be read from the app, which is another origin', () => {
    const headers = readFileSync(join(__dirname, '../../public/_headers'), 'utf8');
    expect(headers).toMatch(/^\/packs\/\*\n(?: {2}.+\n)* {2}Access-Control-Allow-Origin: \*$/m);
  });
});
