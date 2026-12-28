// Reads the maps, rooms and art packs the site shows from content/. A mistake in a file stops the build and names the file.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const KINDS = ['buildings', 'deep', 'wilds'];
const later = 'later.json';

/** Whether a text is a day that exists, as YYYY-MM-DD. */
export function isDay(text) {
  const day = new Date(`${text}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === text;
}

function reader(root, file) {
  const fail = (why) => { throw new Error(`content/${file}: ${why}`); };
  /** Checks one thing's fields and pictures. `who` opens the message, if the file holds several things. */
  const check = (thing, who, { texts = [], numbers = [], pictures = [] }) => {
    const at = who ? `${who}: ` : '';
    for (const f of texts) if (typeof thing[f] !== 'string' || !thing[f].trim()) fail(`${at}${f} is missing`);
    for (const f of numbers) if (!(typeof thing[f] === 'number' && thing[f] > 0)) fail(`${at}${f} must be a number above 0`);
    if (texts.includes('id') && !/^[a-z0-9-]+$/.test(thing.id)) fail(`${at}the id may only have a-z, 0-9 and -`);
    for (const p of pictures) if (!existsSync(resolve(root, 'public/img', p))) fail(`${at}public/img/${p} doesn't exist`);
  };
  const once = (list) => {
    const seen = new Set();
    for (const { id } of list) seen.has(id) ? fail(`${id}: is there twice`) : seen.add(id);
  };
  const list = (what, name) => { if (!Array.isArray(what)) fail(`${name} must be a list`); };
  let data;
  try {
    data = JSON.parse(readFileSync(resolve(root, 'content', file), 'utf8'));
  } catch (err) {
    fail(`this is not JSON (${err.message})`);
  }
  return { data, fail, check, once, list };
}

const packFiles = (root) => readdirSync(resolve(root, 'content/art-packs')).filter((f) => f.endsWith('.json') && f !== later);

/** Every finished map and furnished room, those of the packs included, in the order they show. */
export function readMaps(root) {
  const { data: { maps, rooms }, fail, check, once, list } = reader(root, 'maps.json');
  list(maps, 'maps'); list(rooms, 'rooms');
  const packs = packFiles(root).map((f) => f.replace('.json', ''));
  const known = ({ id, pack }) => { if (pack !== undefined && !packs.includes(pack)) fail(`${id}: there is no pack "${pack}"`); };
  for (const m of maps) {
    check(m, m.id, { texts: ['id', 'name', 'line', 'kind'], numbers: ['width', 'height'], pictures: [`maps/${m.id}.webp`, `maps/${m.id}-s.webp`] });
    if (!KINDS.includes(m.kind)) fail(`${m.id}: the kind "${m.kind}" is none of ${KINDS.join(', ')}`);
    known(m);
  }
  for (const r of rooms) { check(r, r.id, { texts: ['id', 'name'], pictures: [`rooms/${r.id}.webp`] }); known(r); }
  once(maps); once(rooms);
  return { maps, rooms };
}

/** The packs, newest first, each with its maps, its rooms and the count of its pieces; and the ones to come. */
export function readPacks(root) {
  const { maps, rooms } = readMaps(root);
  const packs = packFiles(root).map((file) => {
    const { data: p, fail, check, once, list } = reader(root, `art-packs/${file}`);
    if (`${p.id}.json` !== file) fail(`its id is "${p.id}", so the file must be called ${p.id}.json, not ${file}`);
    check(p, '', { texts: ['id', 'name', 'kind', 'line', 'about', 'date', 'needs', 'cover', 'banner'], numbers: ['sizeMB'] });
    if (!isDay(p.date)) fail(`"${p.date}" is not a date (YYYY-MM-DD)`);
    list(p.groups, 'groups');
    if (!p.groups.length) fail('groups is empty');
    p.groups.forEach((g, i) => { check(g, `group ${i + 1}`, { texts: ['name'] }); list(g.pieces, `${g.name}: its pieces`); });
    const pieces = p.groups.flatMap((g) => g.pieces);
    for (const x of pieces) check(x, x.id, { texts: ['id', 'name'], pictures: [`pieces/${p.id}/${x.id}.webp`] });
    once(pieces);
    const own = maps.filter((m) => m.pack === p.id);
    const show = (id) => own.find((m) => m.id === id) ?? fail(`"${id}" is none of its maps`);
    return { ...p, cover: show(p.cover), banner: show(p.banner), maps: own, rooms: rooms.filter((r) => r.pack === p.id), count: pieces.length };
  }).sort((a, b) => b.date.localeCompare(a.date));
  const { data: soon, check, list } = reader(root, `art-packs/${later}`);
  list(soon, 'the file');
  soon.forEach((s, i) => check(s, s.name || `pack ${i + 1}`, { texts: ['name', 'line'] }));
  return { packs, soon };
}
