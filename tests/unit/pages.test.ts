import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readSite, renderDownload, renderFeatures, renderGuide, renderHome, renderMaps, renderNotFound, renderPack, renderPackList, renderTesting } from '../../tools/site/pages.mjs';

const site = readSite('.');
const newest = site.releases[0];
const valley = site.packs.find((p: { id: string }) => p.id === 'haunted-valley')!;
const soon = site.soon.map((s: { name: string }) => s.name);
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('home', () => {
  const html = renderHome(site);
  it('names the newest release and the newest pack', () => {
    expect(html).toContain(`Version ${newest.version}`);
    expect(html).toContain(`href="/changelog/${newest.version}/"`);
    expect(html).toContain(`href="/art-packs/${site.packs[0].id}/"`);
    expect(renderHome({ ...site, packs: [{ ...site.packs[0], id: 'new-one', name: 'New One' }, ...site.packs] })).toContain('href="/art-packs/new-one/"');
  });
  it('lists what is coming soon', () => {
    const html = renderHome({ ...site, soon: ['Jungle tombs', 'Frozen north', 'Grand city'].map((name) => ({ name, line: 'x' })) });
    expect(text(html)).toContain('Coming soon More art packs: Jungle tombs, Frozen north and Grand city');
  });
  it('counts the maps and rooms that come with the app', () => {
    const [m, r] = [site.maps, site.rooms].map((l) => l.filter((x: { pack?: string }) => !x.pack));
    expect(text(renderHome({ ...site, maps: m.slice(0, 12), rooms: r.slice(0, 10) }))).toContain('twelve finished maps and ten furnished rooms');
  });
  it('names the map it cannot find when one it shows is gone', () => {
    const without = { ...site, maps: site.maps.filter((m: { id: string }) => m.id !== 'greywatch-keep' && m.id !== 'ashdown-manor') };
    expect(() => renderHome(without)).toThrow(/ashdown-manor.*maps\.json/);
    expect(() => renderFeatures(without)).toThrow(/greywatch-keep.*maps\.json/);
  });
});

describe('features', () => {
  it('shows six crafts, each with a picture', () => {
    const six = /<div class="wide six">([\s\S]*?)<\/div>/.exec(renderFeatures(site))![1];
    expect(six.match(/<article><img [^>]*alt="[^"]+"/g)).toHaveLength(6);
  });
});

describe('download', () => {
  const html = renderDownload(site);
  it('download links work as plain links', () => {
    expect(html).toContain('href="/api/download/windows"');
    expect(html).toContain('href="/api/download/mac"');
  });
  it('helps past the warning of each system', () => {
    for (const s of ['More info', 'Run anyway', 'Applications', 'Open it once', 'Open Anyway', 'href="/guide/#install-the-desktop-app"']) expect(html).toContain(s);
  });
  it('shows the last three releases', () => {
    expect([...html.matchAll(/href="\/changelog\/([\d.]+)\/"/g)].map((m) => m[1])).toEqual(site.releases.slice(0, 3).map((r) => r.version));
  });
});

describe('the guides', () => {
  const guide = renderGuide(readFileSync('content/guide.md', 'utf8'), site), testing = renderTesting(readFileSync('content/testing.md', 'utf8'), site);
  it('show the newest version', () => {
    for (const html of [guide, testing]) expect(html).not.toContain('{{');
    expect(text(testing)).toContain(`version ${newest.version}`);
  });
  it('can be opened at the part about installing', () => {
    expect(guide).toContain('<h2 id="install-the-desktop-app">Install the desktop app</h2>');
  });
  it('start with their own title, once', () => {
    for (const html of [guide, testing]) expect(html.match(/<h1/g)).toHaveLength(1);
  });
  it('the guide covers what a new user needs and ends with the testers\' checklist', () => {
    for (const h of ['In your browser', 'Install the desktop app', 'Your first map', 'Into Roll20', 'Art packs', 'Updates', 'When something goes wrong']) expect(guide).toMatch(new RegExp(`<h2[^>]*>${h}</h2>`));
    expect(guide).toContain('href="/guide/testing/"');
  });
  it('the checklist keeps its boxes to tick', () => {
    expect(testing.match(/type="checkbox"/g)!.length).toBeGreaterThan(20);
    expect(testing).not.toMatch(/type="checkbox"[^>]*disabled|disabled[^>]*type="checkbox"/);
  });
});

const chips = (html: string) => [...html.matchAll(/<button type="button" data-show="([^"]+)"(?: data-only="([^"]+)")? aria-pressed="(true|false)">([^<]+)<\/button>/g)].map((m) => ({ show: m[1], only: m[2], on: m[3] === 'true', name: m[4] }));
const groups = (html: string) => [...html.matchAll(/<section data-group="([^"]+)"( data-on)?>\s*<h2>([^<]+)<\/h2>/g)].map((m) => ({ id: m[1], on: !!m[2], name: m[3] }));

describe('the maps page', () => {
  const html = renderMaps(site);
  it('lists every map and room, and says which come with a pack', () => {
    const cards = [...html.matchAll(/<a href="\/img\/maps\/([^"]+)\.webp" data-map data-kind="(\w+)" data-name="([^"]+)" data-line="([^"]+)">([\s\S]*?)<\/a>/g)];
    expect(cards.map((c) => c[1])).toEqual(site.maps.map((m: { id: string }) => m.id));
    expect(html.match(/<div class="room">/g)).toHaveLength(site.rooms.length);
    const castle = cards.find((c) => c[1] === 'castle-nightfall')!;
    expect(text(castle[5])).toContain('Castle Nightfall 40 × 32 squares, in Haunted Valley');
    expect(html.match(/In Haunted Valley/g)).toHaveLength(5);
  });
  it('sets the cards closer together once there are many', () => {
    const some = (n: number) => renderMaps({ ...site, maps: Array.from({ length: n }, () => site.maps[0]), rooms: [] });
    expect(some(15)).not.toContain('grid many');
    expect(some(16)).toContain('grid many');
  });
  it('has a chip for each kind of map and for the rooms, the first one on', () => {
    expect(chips(html)).toEqual([
      { show: 'maps', only: undefined, on: true, name: 'All maps' }, { show: 'maps', only: 'buildings', on: false, name: 'Buildings' },
      { show: 'maps', only: 'deep', on: false, name: 'Caves and crypts' }, { show: 'maps', only: 'wilds', on: false, name: 'Wilds' },
      { show: 'rooms', only: undefined, on: false, name: 'Rooms' },
    ]);
    expect(groups(html)).toEqual([{ id: 'maps', on: true, name: 'Maps' }, { id: 'rooms', on: false, name: 'Rooms' }]);
  });
});

it('says nothing of packs to come when there are none', () => {
  for (const html of [renderHome({ ...site, soon: [] }), renderPackList({ ...site, soon: [] })]) expect(html).not.toMatch(/coming soon|undefined/i);
});
it('counts one map as one', () => {
  const one = { ...valley, maps: valley.maps.slice(0, 1), rooms: [] };
  expect(text(renderPack(one, site))).toContain('100 pieces 1 map Free');
  expect(text(renderHome({ ...site, packs: [one] }))).toContain('One finished map comes with it.');
});

describe('the art packs', () => {
  const pack = valley, html = renderPack(pack, site);
  it('the library has a card for each pack and the coming ones', () => {
    const library = renderPackList(site), said = text(library);
    expect(library).toContain('<a class="packcard" href="/art-packs/haunted-valley/">');
    expect(said).toContain('100 pieces 2 maps 5 rooms Free');
    expect(said).toContain('Coming soon');
    for (const name of soon) expect(said).toContain(name);
  });
  it("a pack's page shows every piece under its group, with counts", () => {
    expect(html.match(/<li>/g)).toHaveLength(100);
    expect(groups(html).map((g) => g.name)).toEqual(['Maps and rooms', 'Grounds (9)', 'Graveyard (16)', 'Castle (22)', 'Crypt (14)', 'Ritual (8)', 'Village (17)', 'Wilds (14)']);
    expect(chips(html).map((c) => [c.show, c.name])).toEqual(groups(html).map((g) => [g.id, g.name]));
    expect(html.match(/data-map /g)).toHaveLength(2);
    expect(html.match(/<div class="room">/g)).toHaveLength(5);
  });
  it("a pack's page tells how to get it", () => {
    for (const s of ['Art packs…', 'Download', '12.9 MB', 'Map Maker 0.10.0 or newer']) expect(text(html)).toContain(s);
  });
  it('shows Wolfwinter first, as the new one, and the older ones after it', () => {
    expect([...renderPackList(site).matchAll(/class="packcard" href="\/art-packs\/([^/]+)\//g)].map((m) => m[1])).toEqual(['wolfwinter', 'swallowed-temples', 'haunted-valley']);
    expect(text(renderHome(site))).toMatch(/New art pack Wolfwinter .* Two finished maps and five rooms come with it\./);
    expect(soon).toEqual(['Grand city']);
    expect(text(renderPack(site.packs[0], site))).toContain('Map Maker 0.14.0 or newer');
  });
  it('a name with an apostrophe or & shows right', () => {
    const odd = { ...pack, name: 'Fish & Chips', groups: [{ name: "Cook's", pieces: [{ id: 'x', name: 'Pots & <pans>' }] }] };
    const page = renderPack(odd, site);
    expect(page).toContain('Fish &amp; Chips');
    expect(page).toContain('Cook&#39;s (1)');
    expect(page).toContain('Pots &amp; &lt;pans&gt;');
  });
});

const all: Record<string, string> = {
  maps: renderMaps(site), library: renderPackList(site), pack: renderPack(site.packs[0], site),
  home: renderHome(site), features: renderFeatures(site), download: renderDownload(site), missing: renderNotFound(),
  guide: renderGuide(readFileSync('content/guide.md', 'utf8'), site), testing: renderTesting(readFileSync('content/testing.md', 'utf8'), site),
};
it.each(Object.keys(all))('%s asks for no code', (name) => {
  expect(all[name]).not.toMatch(/tester gate|break the seal|#gate|your code|tester page/i);
});
