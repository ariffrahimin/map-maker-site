import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readMaps, readPacks } from '../../tools/site/content.mjs';

type Data = Record<string, any>;
const map = (id: string, over: Data = {}): Data => ({ id, name: 'The Keep', line: 'A walled keep.', width: 20, height: 10, kind: 'buildings', ...over });
const PACK: Data = {
  id: 'dark-wood', name: 'Dark Wood', kind: 'Gothic', line: 'Woods.', about: 'Dark woods.', date: '2026-12-27', needs: '0.10.0', sizeMB: 1.5,
  cover: 'dell', banner: 'dell', groups: [{ name: 'Trees', pieces: [{ id: 'oak', name: "Hangman's oak" }, { id: 'elm', name: 'Elm' }] }],
};
const made: string[] = [];

/** A site folder with one map of its own, one of the pack's, and every picture they need except `missing`. */
function site(o: { maps?: Data[]; rooms?: Data[]; packs?: Record<string, Data | string>; later?: unknown; missing?: string } = {}) {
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
  put('content/art-packs/later.json', o.later ?? [{ name: 'Jungle tombs', line: 'Traps.' }]);
  for (const [file, p] of Object.entries(packs)) put(`content/art-packs/${file}.json`, p);
  for (const m of maps) for (const s of ['', '-s']) put(`public/img/maps/${m.id}${s}.webp`);
  for (const r of rooms) put(`public/img/rooms/${r.id}.webp`);
  for (const p of ['dark-wood/oak', 'dark-wood/elm', 'a-wood/moss']) put(`public/img/pieces/${p}.webp`);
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
      packs: { 'dark-wood': PACK, 'a-wood': { ...PACK, id: 'a-wood', date: '2025-01-01', groups: [{ name: 'Grounds', pieces: [{ id: 'moss', name: 'Moss' }] }], cover: 'glen', banner: 'glen' } },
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
    ['a date in words', pack({ date: '27 December 2026' }), /dark-wood\.json: .*date/],
    ['a day that does not exist', pack({ date: '2026-02-31' }), /dark-wood\.json: .*date/],
    ['a file with a comma missing', { packs: { 'dark-wood': '{"id": "dark-wood" "name": "x"}' } }, /content\/art-packs\/dark-wood\.json: .*JSON/],
    ['a pack without groups', pack({ groups: undefined }), /dark-wood\.json: groups/],
    ['a pack with no groups in its list', pack({ groups: [] }), /dark-wood\.json: groups/],
    ['a group without a name', pack({ groups: [{ pieces: PACK.groups[0].pieces }] }), /dark-wood\.json: group 1: name is missing/],
    ['a group without pieces', pack({ groups: [...PACK.groups, { name: 'Stones' }] }), /dark-wood\.json: Stones: .*pieces/],
    ['a coming pack without its line', { later: [{ name: 'Jungle tombs' }] }, /later\.json: Jungle tombs: line is missing/],
    ['a coming pack without a name', { later: [{ line: 'Traps.' }] }, /later\.json: pack 1: name is missing/],
    ['a list of coming packs that is none', { later: {} }, /later\.json: .*list/],
  ])('refuses %s, naming the file', (_, change, message) => {
    expect(() => read(site(change))).toThrow(message);
  });
});

it('refuses a list of maps that is none, naming the file', () => {
  const root = site();
  writeFileSync(join(root, 'content/maps.json'), '{"maps": []}');
  expect(() => readMaps(root)).toThrow(/content\/maps\.json: rooms must be a list/);
});

describe('the site itself', () => {
  const { maps, rooms, packs } = read('.');
  it('has the maps and rooms that came with the app when this was written', () => {
    const own = (l: Data[]) => l.filter((x) => !x.pack).length;
    expect(own(maps)).toBeGreaterThanOrEqual(12);
    expect(own(rooms)).toBeGreaterThanOrEqual(10);
  });
  it('has all of Haunted Valley', () => {
    const p = packs.find((x: Data) => x.id === 'haunted-valley');
    expect(p).toMatchObject({ name: 'Haunted Valley', count: 100, needs: '0.10.0', sizeMB: 12.9 });
    expect([p.maps.length, p.rooms.length]).toEqual([2, 5]);
    expect(Object.fromEntries(p.groups.map((g: Data) => [g.name, g.pieces.length])))
      .toEqual({ Grounds: 9, Graveyard: 16, Castle: 22, Crypt: 14, Ritual: 8, Village: 17, Wilds: 14 });
  });
  it('has all of Swallowed Temples', () => {
    const p = packs.find((x: Data) => x.id === 'swallowed-temples');
    expect(p).toMatchObject({ name: 'Swallowed Temples', count: 60, needs: '0.14.0', sizeMB: 9.7 });
    expect([p.maps.map((m: Data) => m.name), p.rooms.length]).toEqual([['The Drowned Sun', 'Heron Crossing'], 5]);
    expect(Object.fromEntries(p.groups.map((g: Data) => [g.name, g.pieces.length])))
      .toEqual({ Grounds: 7, Jungle: 14, Temple: 16, Traps: 8, Expedition: 10, Beasts: 5 });
  });
  it('has all of Wolfwinter', () => {
    const p = packs.find((x: Data) => x.id === 'wolfwinter');
    expect(p).toMatchObject({ name: 'Wolfwinter', count: 60, needs: '0.14.0', sizeMB: 10.1 });
    expect([p.maps.map((m: Data) => m.name), p.rooms.length]).toEqual([['The Ice-Held Ship', 'Stillfjord'], 5]);
    expect(Object.fromEntries(p.groups.map((g: Data) => [g.name, g.pieces.length])))
      .toEqual({ Grounds: 7, 'Winter wilds': 13, Longhouse: 14, 'Ships and hunters': 10, Barrows: 10, Beasts: 6 });
  });
  it('calls the rooms what the app calls them', () => {
    expect(rooms.map((r: Data) => r.name)).toEqual(expect.arrayContaining(['Cells', "The lord's hall"]));
  });
});
