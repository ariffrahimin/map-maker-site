// The site's pages, from what content/ holds. Every render function gives a whole page as text.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { marked } from 'marked';
import { renderAccount, renderLogin, renderLoginDone } from './account.mjs';
import { readReleases, renderIndex, renderLatest, renderRelease, sortReleases } from '../changelog.mjs';
import { readMaps, readPacks } from './content.mjs';
import { escapeHtml as e, page } from './layout.mjs';
import { renderReport } from './report.mjs';

/** What comes with the app besides maps and rooms. Change these by hand when a release adds art. */
const APP = { pieces: 89, grounds: 12 };

/** Everything the pages show: the releases, newest first, the maps, the rooms, and the packs, newest first. */
export const readSite = (root) => ({ releases: sortReleases(readReleases(resolve(root, 'content/changelog'))), ...readMaps(root), ...readPacks(root) });

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const word = (n) => WORDS[n] ?? String(n);
const capital = (s) => s[0].toUpperCase() + s.slice(1);
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);
/** One of the maps by its id, for the pages that show a certain one. */
const mapOf = (site, id) => site.maps.find((m) => m.id === id) ?? (() => { throw new Error(`tools/site/pages.mjs shows the map "${id}", which is not in content/maps.json`); })();
const own = (things) => things.filter((t) => !t.pack);

/** A map's picture; the small one is made for cards, the large one for half a page or more. */
function mapPicture(m, { small = false, lazy = true, alt = `${m.name} seen from above. ${m.line}` } = {}) {
  const w = small ? 640 : 1200;
  return `<img src="/img/maps/${m.id}${small ? '-s' : ''}.webp" width="${w}" height="${Math.round((w * m.height) / m.width)}"${lazy ? ' loading="lazy"' : ''} alt="${e(alt)}">`;
}
/** What a pack holds, without what it hasn't: [100, 'pieces'], [2, 'maps'], [5, 'rooms']. */
const holds = (p) => [[p.count, 'piece'], [p.maps.length, 'map'], [p.rooms.length, 'room']].filter(([n]) => n).map(([n, what]) => [n, n === 1 ? what : `${what}s`]);
const facts = (p) => `<p class="facts">${holds(p).map(([n, what]) => `<b>${n}</b> ${what}`).join(' ')}</p>`;
/** "Two finished maps and five rooms come with it." */
function extras(p) {
  const rest = holds(p).slice(1).map(([n, what]) => `${word(n)} ${what.replace(/^map/, 'finished map')}`);
  return rest.length ? `${capital(list(rest))} ${p.maps.length + p.rooms.length === 1 ? 'comes' : 'come'} with it.` : '';
}
const latest = (site) => `<div class="later">\n${renderLatest(site.releases, 3)}\n</div>`;

export function renderHome(site) {
  const [newest] = site.releases, [pack] = site.packs;
  const map = (id) => mapOf(site, id);
  return page({
    title: 'Cartogrim: battle maps for Roll20',
    description: 'Cartogrim is a battle-map painter for Mac and Windows. Paint houses, dungeons, caves and wilds, or start from a finished map, then export one file with the grid, walls, doors and lights for Roll20.',
    path: '/',
    main: `<div class="wide hero">
<div>
<h1>Paint the battle map. Drop it into Roll20.</h1>
<p class="lede">Raise houses, dig caves, light the torches. One file carries the grid, walls, doors and lights into your game.</p>
<p class="cta"><a class="btn" href="/download/">Download free</a> <a class="quiet" href="/maps/">See the maps</a></p>
<p class="note">For Mac and Windows. Early access.</p>
</div>
<figure class="plate tilt">${mapPicture(map('ashdown-manor'), { lazy: false })}</figure>
</div>
<div class="wide three">
<article><img src="/img/tavern-bar.webp" width="520" height="392" alt="A furnished tavern bar seen from above"><h2>Build it in minutes</h2><p>Drag out a room and its walls go up. Start from ${word(own(site.maps).length)} finished maps and ${word(own(site.rooms).length)} furnished rooms, or a blank page.</p></article>
<article>${mapPicture(map('glimmer-cave'), { small: true })}<h2>Make any place</h2><p>Villages, keeps, caves, crypts, roads and rivers, with ${APP.pieces} pieces to furnish them.</p></article>
<article><img src="/img/editor.webp" width="1600" height="1000" loading="lazy" alt="The Cartogrim editor with a lit manor open"><h2>Play it tonight</h2><p>Walls block sight, doors open and torches glow in Roll20. You don't draw a line twice.</p></article>
</div>
<div class="night"><div class="wide">
<div><p class="kick">New art pack</p><h2>${e(pack.name)}</h2><p>${e(pack.about)} ${extras(pack)}</p><p class="cta"><a class="btn" href="/art-packs/${pack.id}/">See the pack</a> <a class="quiet" href="/art-packs/">All art packs</a></p></div>
${mapPicture(pack.banner)}
</div></div>
<div class="wide lastrow">
<div><h2>What's new</h2><p>Version ${newest.version}: ${e(newest.title)}. <a href="/changelog/${newest.version}/">Read what changed</a></p></div>
${site.soon.length ? `<div><h2>Coming soon</h2><p>More art packs: ${e(list(site.soon.map((s) => s.name)))}. <a href="/art-packs/">See the art packs</a></p></div>` : ''}
</div>`,
  });
}

export function renderFeatures(site) {
  const craft = (picture, name, words) => `<article>${picture}<h2>${name}</h2><p>${words}</p></article>`;
  const map = (id) => mapPicture(mapOf(site, id), { small: true });
  return page({
    title: 'Features - Cartogrim',
    description: 'What Cartogrim does: paint the ground, raise houses and castles, dig caves, furnish and light them, save rooms to use again, and send it all to Roll20 in one file.',
    path: '/features/',
    main: `<div class="wide head"><h1>What you can do with it</h1><p class="lede">Six crafts, one desk.</p></div>
<div class="wide"><figure class="plate"><img src="/img/editor.webp" width="1600" height="1000" alt="The Cartogrim editor with Ashdown Manor open and its lights glowing"><figcaption>Tools and art on the left, your map in the middle, layers and settings on the right.</figcaption></figure></div>
<div class="wide six">
${[
    craft(map('forest-crossroads'), 'The land', `${capital(word(APP.grounds))} grounds to paint with. Scatter a wood, then cut a road and a river through it.`),
    craft(map('greywatch-keep'), 'The house', 'Stone, timber or battlements, under four kinds of roof. Drag a wall and the room grows with it. Add floors above and cellars below.'),
    craft(map('sunken-crypt'), 'The deep', 'Dig caves with a brush. Pillars and rock block sight without extra work.'),
    craft(map('crossing-inn'), 'The furnishing', `${APP.pieces} pieces, with torches, candles and moonlight. Bring your own art too, and write names over it all.`),
    craft('<img src="/img/kitchen.webp" width="392" height="328" loading="lazy" alt="A furnished kitchen seen from above">', 'The repeating', 'Save a room or a whole house, set it down on any map with one click, or send it to a friend.'),
    craft(map('alder-bridge'), 'The sending', 'One Universal VTT file with picture, grid, walls, doors, windows and lights. Traps, secret doors and your notes stay with you.'),
  ].join('\n')}
</div>
<p class="wide center end"><a class="btn" href="/download/">Download free</a></p>`,
  });
}

/** What the script needs to show one part of a gallery at a time; the first one shows at the start. Without it, all show. */
const chips = (label, all) => `<div class="chips" role="group" aria-label="${label}">
${all.map((c, i) => `<button type="button" data-show="${c.show}"${c.only ? ` data-only="${c.only}"` : ''} aria-pressed="${i === 0}">${e(c.name)}</button>`).join('\n')}
</div>`;
const group = (id, name, body, first) => `<section data-group="${id}"${first ? ' data-on' : ''}>
<h2>${e(name)}</h2>
${body}
</section>`;
/** With many cards they stand closer together, so that the page stays short. */
const grid = (cards) => `<div class="grid${cards.length > 15 ? ' many' : ''}">\n${cards.join('\n')}\n</div>`;
/** Opens the large picture by itself; the script shows it over the page, with the ones beside it. */
const mapCard = (site) => (m) => `<a href="/img/maps/${m.id}.webp" data-map data-kind="${m.kind}" data-name="${e(m.name)}" data-line="${e(m.line)}">${mapPicture(m, { small: true, alt: m.line })}<b>${e(m.name)}</b> <span>${m.width} × ${m.height} squares${m.pack ? `, in ${e(packName(site, m.pack))}` : ''}</span></a>`;
const roomCard = (site) => (r) => `<div class="room"><img src="/img/rooms/${r.id}.webp" loading="lazy" alt="${e(r.name)} seen from above"><b>${e(r.name)}</b> <span>${r.pack ? `In ${e(packName(site, r.pack))}` : 'Comes with the app'}</span></div>`;
const packName = (site, id) => site.packs.find((p) => p.id === id).name;

export function renderMaps(site) {
  return page({
    title: 'Maps and rooms - Cartogrim',
    description: `${capital(word(own(site.maps).length))} finished battle maps and ${word(own(site.rooms).length)} furnished rooms come with Cartogrim, and more with its art packs. Start from one and change anything on it.`,
    path: '/maps/',
    main: `<div class="wide head"><h1>Maps and rooms</h1><p class="lede">Every one opens in the app, ready to change.</p></div>
<div class="wide" data-filter>
${chips('Show', [
    { show: 'maps', name: 'All maps' }, { show: 'maps', only: 'buildings', name: 'Buildings' }, { show: 'maps', only: 'deep', name: 'Caves and crypts' },
    { show: 'maps', only: 'wilds', name: 'Wilds' }, { show: 'rooms', name: 'Rooms' },
  ])}
${group('maps', 'Maps', grid(site.maps.map(mapCard(site))), true)}
${group('rooms', 'Rooms', grid(site.rooms.map(roomCard(site))))}
</div>`,
  });
}

export function renderPackList(site) {
  const card = (p) => `<a class="packcard" href="/art-packs/${p.id}/">${mapPicture(p.cover, { lazy: false })}<div><p class="kick">${e(p.kind)}</p><h2>${e(p.name)}</h2><p>${e(p.line)}</p>${facts(p)}<p class="price">Free</p></div></a>`;
  return page({
    title: 'Art packs - Cartogrim',
    description: 'Art packs bring a whole setting to Cartogrim: pieces, grounds, finished maps and furnished rooms. Download only the ones you play.',
    path: '/art-packs/',
    main: `<div class="wide head"><h1>Art packs</h1><p class="lede">Download only the settings you play. They go straight into your library in the app.</p></div>
<div class="wide">
${site.packs.map(card).join('\n')}
${site.soon.length ? `<h2 class="sub">Coming soon</h2>
<div class="later">
${site.soon.map((s) => `<div><h3>${e(s.name)}</h3><p>${e(s.line)}</p></div>`).join('\n')}
</div>` : ''}
</div>`,
  });
}

export function renderPack(p, site) {
  const pieces = (g) => `<ul class="pieces">\n${g.pieces.map((x) => `<li><img src="/img/pieces/${p.id}/${x.id}.webp" loading="lazy" alt="">${e(x.name)}</li>`).join('\n')}\n</ul>`;
  const parts = [
    { show: 'maps', name: 'Maps and rooms', body: grid([...p.maps.map(mapCard(site)), ...p.rooms.map(roomCard(site))]) },
    ...p.groups.map((g, i) => ({ show: `pieces-${i + 1}`, name: `${g.name} (${g.pieces.length})`, body: pieces(g) })),
  ];
  return page({
    title: `${p.name} - Cartogrim art pack`,
    description: `${p.about} ${extras(p)} Free, for Cartogrim.`,
    path: `/art-packs/${p.id}/`,
    picture: `/img/maps/${p.banner.id}.webp`,
    main: `<div class="night"><div class="wide">
<div><p class="crumb"><a href="/art-packs/">Art packs</a></p><h1>${e(p.name)}</h1><p>${e(p.about)}</p>${facts(p)}<p class="price">Free <span>${p.sizeMB} MB, needs Cartogrim ${p.needs} or newer</span></p></div>
${mapPicture(p.banner, { lazy: false })}
</div></div>
<div class="wide" data-filter>
<p class="how"><b>To get it:</b> open Cartogrim, press <b>Art packs…</b> at the bottom of the Library, then <b>Download</b>. <a href="/download/">Don't have the app yet?</a></p>
${chips('Show', parts)}
${parts.map((x, i) => group(x.show, x.name, x.body, i === 0)).join('\n')}
</div>`,
  });
}

export function renderDownload(site) {
  const card = (platform, name, needs, warning, help) => `<div class="card" data-platform="${platform}"><h2>${name}</h2><p class="note">${needs}<span data-size="${platform}"></span></p><a class="btn" href="/api/download/${platform}">Download for ${name}</a>
<details><summary>${warning}</summary><p>${help}</p></details></div>`;
  return page({
    title: 'Download - Cartogrim',
    description: 'Download Cartogrim for Mac and Windows. It is free, and needs no account.',
    path: '/download/',
    main: `<div class="wide head"><h1>Download Cartogrim</h1><p class="lede">Free. No account, no code. Once installed it is still called <b>Map Maker</b>, its old name.</p></div>
<div class="wide get">
${card('windows', 'Windows', 'Windows 10 or 11', 'Windows shows a warning', "We haven't paid for Microsoft's certificate yet. Press <b>More info</b>, then <b>Run anyway</b>. You only do this once.")}
${card('mac', 'Mac', 'macOS 11 or later', "Mac says it can't check the app", "We haven't paid for Apple's certificate yet. Drag <b>Map Maker</b> into <b>Applications</b>. Open it once and close the message. Then open <b>System Settings</b>, then <b>Privacy &amp; Security</b>, scroll down and press <b>Open Anyway</b>. If it still won't open, <a href=\"/guide/#install-the-desktop-app\">see the guide</a>.")}
</div>
<p class="wide center note">Version <span data-version>${site.releases[0].version}</span>. The app tells you when a new version is ready. New here? <a href="/guide/">Read the guide</a></p>
<div class="wide"><h2 class="sub">Last releases</h2>
${latest(site)}
</div>`,
  });
}

/** A Markdown file that starts with its own title, as a page. `{{version}}` becomes the newest release's. */
function article(markdown, site, about) {
  const html = marked.parse(markdown.replaceAll('{{version}}', site.releases[0].version), { gfm: true, async: false })
    .replaceAll('<input disabled="" type="checkbox">', '<input type="checkbox" aria-label="Done">')
    .replace(/<h2>([^<]+)<\/h2>/g, (_, name) => `<h2 id="${name.toLowerCase().replace(/&[^;]+;/g, '').replace(/[^a-z0-9]+/g, '-')}">${name}</h2>`);
  return page({ ...about, main: `<div class="column prose">\n${html}</div>` });
}

export const renderGuide = (markdown, site) => article(markdown, site, {
  title: 'Guide - Cartogrim', description: 'Install Cartogrim, make your first battle map and put it into Roll20.', path: '/guide/',
});
export const renderTesting = (markdown, site) => article(markdown, site, {
  title: "Testers' checklist - Cartogrim", description: 'What to try in Cartogrim, and how to report what you find.', path: '/guide/testing/',
});
export const renderPrivacy = (markdown, site) => article(markdown, site, {
  title: 'Privacy - Cartogrim', description: 'What Cartogrim keeps about you, what it does not, and how to have it deleted.', path: '/privacy/',
});
export const renderTerms = (markdown, site) => article(markdown, site, {
  title: 'Terms - Cartogrim', description: 'What you can expect from Cartogrim, and what it expects from you.', path: '/terms/',
});

export const renderNotFound = () => page({
  title: 'Not found - Cartogrim',
  description: 'There is no such page.',
  path: '/',
  main: `<div class="column">
<h1>This place isn't on the map</h1>
<p>The page you asked for doesn't exist, or it has moved. <a href="/">Go to the front page</a></p>
</div>`,
});

/** Every page of the site: its file under public/, and its text. */
export function allPages(root) {
  const site = readSite(root), text = (file) => readFileSync(resolve(root, 'content', file), 'utf8');
  return {
    'index.html': renderHome(site),
    '404.html': renderNotFound(),
    'features/index.html': renderFeatures(site),
    'maps/index.html': renderMaps(site),
    'art-packs/index.html': renderPackList(site),
    ...Object.fromEntries(site.packs.map((p) => [`art-packs/${p.id}/index.html`, renderPack(p, site)])),
    'download/index.html': renderDownload(site),
    'guide/index.html': renderGuide(text('guide.md'), site),
    'guide/testing/index.html': renderTesting(text('testing.md'), site),
    'report/index.html': renderReport(),
    'login/index.html': renderLogin(),
    'login/done/index.html': renderLoginDone(),
    'account/index.html': renderAccount(),
    'privacy/index.html': renderPrivacy(text('privacy.md'), site),
    'terms/index.html': renderTerms(text('terms.md'), site),
    'changelog/index.html': renderIndex(site.releases),
    ...Object.fromEntries(site.releases.map((r) => [`changelog/${r.version}/index.html`, renderRelease(r, site.releases)])),
  };
}
