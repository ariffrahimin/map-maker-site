import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error plain JS build tool
import { readMaps, readPacks } from '../../tools/site/content.mjs';

type Data = Record<string, any>;
const map = (id: string, over: Data = {}): Data => ({ id, name: 'The Keep', line: 'A walled keep.', width: 20, height: 10, kind: 'buildings', ...over });
const PACK: Data = {
  id: 'dark-wood', name: 'Dark Wood', kind: 'Gothic', line: 'Woods.', about: 'Dark woods.', date: '2026-12-27', needs: '0.10.0', sizeMB: 1.5,
  cover: 'dell', banner: 'dell', groups: [{ name: 'Trees', pieces: [{ id: 'oak', name: "Hangman's oak" }, { id: 'elm', name: 'Elm' }] }],
};
const made: string[] = [];

/** A site folder with one map of its own, one of the pack's, and every picture they need except `missing`. */
function site(o: { maps?: Data[]; rooms?: Data[]; packs?: Record<string, Data>; missing?: string } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'site-'));
  made.push(root);
  const put = (path: string, data: unknown = '') => {
    if (path === o.missing) return;
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof data === 'string' ? data : JSON.stringify(data));
  };
  const maps = o.maps ?? [map('keep'), map('dell', { pack: 'dark-wood' })], rooms = o.rooms ?? [{ id: 'den', name: 'Den', pack: 'dark-wood' }];
  const packs = o.packs ?? { 'dark-wood': PACK };
  put('content/maps.json', { maps, rooms });
  put('content/art-packs/later.json', [{ name: 'Jungle tombs', line: 'Traps.' }]);
  for (const [file, p] of Object.entries(packs)) put(`content/art-packs/${file}.json`, p);
  for (const m of maps) for (const s of ['', '-s']) put(`public/img/maps/${m.id}${s}.webp`);
  for (const r of rooms) put(`public/img/rooms/${r.id}.webp`);
  for (const p of ['oak', 'elm']) put(`public/img/pieces/dark-wood/${p}.webp`);
  return root;
}
const read = (root: string) => ({ ...readMaps(root), ...readPacks(root) });
afterEach(() => { for (const d of made.splice(0)) rmSync(d, { recursive: true }); });

describe('the content files', () => {
  it('reads a pack with its maps, rooms and count of pieces', () => {
    const { packs, soon } = read(site());
    expect(packs).toHaveLength(1);
    expect(packs[0]).toMatchObject({ id: 'dark-wood', count: 2, cover: { id: 'dell' }, banner: { id: 'dell' } });
    expect(packs[0].maps.map((m: Data) => m.id)).toEqual(['dell']);
    expect(packs[0].rooms.map((r: Data) => r.id)).toEqual(['den']);
    expect(soon).toEqual([{ name: 'Jungle tombs', line: 'Traps.' }]);
  });

  it('puts the newest pack first', () => {
    const { packs } = read(site({
      maps: [map('dell', { pack: 'dark-wood' }), map('glen', { pack: 'a-wood' })],
      packs: { 'dark-wood': PACK, 'a-wood': { ...PACK, id: 'a-wood', date: '2025-01-01', groups: [], cover: 'glen', banner: 'glen' } },
    }));
    expect(packs.map((p: Data) => p.id)).toEqual(['dark-wood', 'a-wood']);
  });

  const maps = (...m: Data[]) => ({ maps: [...m, map('dell', { pack: 'dark-wood' })] });
  const pack = (over: Data) => ({ packs: { 'dark-wood': { ...PACK, ...over } } });
  it.each<[string, Parameters<typeof site>[0], RegExp]>([
    ['a missing field', maps(map('keep', { line: '' })), /maps\.json: keep: line is missing/],
    ['a size that is no number', maps(map('keep', { width: '20' })), /maps\.json: keep: width/],
    ['an unknown kind', maps(map('keep', { kind: 'space' })), /maps\.json: keep: .*space/],
    ['a map of a pack that does not exist', maps(map('keep', { pack: 'nowhere' })), /maps\.json: keep: .*nowhere/],
    ['a room of a pack that does not exist', { rooms: [{ id: 'den', name: 'Den', pack: 'nowhere' }] }, /maps\.json: den: .*nowhere/],
    ['the same map twice', maps(map('keep'), map('keep')), /maps\.json: keep: .*twice/],
    ['an id that is not an address', maps(map('The Keep')), /maps\.json: The Keep: .*id/],
    ['a map without its small picture', { missing: 'public/img/maps/keep-s.webp' }, /maps\.json: keep: .*keep-s\.webp/],
    ['a piece without its picture', { missing: 'public/img/pieces/dark-wood/elm.webp' }, /dark-wood\.json: elm: .*elm\.webp/],
    ['a pack under another file name', { packs: { 'dark-wood': PACK, other: { ...PACK, id: 'else' } } }, /other\.json: .*other/],
    ['a pack without what it needs', pack({ needs: '' }), /dark-wood\.json: needs is missing/],
    ['a cover that is none of its maps', pack({ cover: 'keep' }), /dark-wood\.json: .*keep/],
    ['a date that is none', pack({ date: 'soon' }), /dark-wood\.json: .*date/],
  ])('refuses %s, naming the file', (_, change, message) => {
    expect(() => read(site(change))).toThrow(message);
  });
});

describe('the site itself', () => {
  const { maps, rooms, packs, soon } = read('.');
  it('has every map and room of the app and of Haunted Valley', () => {
    expect([maps.length, rooms.length]).toEqual([14, 15]);
    expect([maps, rooms].map((l) => l.filter((x: Data) => !x.pack).length)).toEqual([12, 10]);
  });
  it("has all of Haunted Valley's pieces", () => {
    expect(packs[0]).toMatchObject({ name: 'Haunted Valley', count: 100, needs: '0.10.0', sizeMB: 12.9 });
    expect(Object.fromEntries(packs[0].groups.map((g: Data) => [g.name, g.pieces.length])))
      .toEqual({ Grounds: 9, Graveyard: 16, Castle: 22, Crypt: 14, Ritual: 8, Village: 17, Wilds: 14 });
  });
  it('names the packs that are coming soon', () => {
    expect(soon.map((s: Data) => s.name)).toEqual(['Jungle tombs', 'Frozen north', 'Grand city']);
  });
});
