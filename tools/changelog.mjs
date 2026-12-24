// Reads content/changelog/<version>.md and renders the change log pages.
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Marked } from 'marked';

const FIELDS = ['title', 'date', 'summary'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** One release from its file. Throws, naming the file, when something is missing or malformed. */
export function parseRelease(fileName, text) {
  const fail = (why) => { throw new Error(`content/changelog/${fileName}: ${why}`); };
  const version = fileName.replace(/\.md$/, '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) fail('the file name must be a version, like 0.2.2.md');
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text);
  if (!m) fail('no front matter (title, date and summary between --- lines)');
  const fields = {};
  for (const line of m[1].split(/\r?\n/)) {
    const at = line.indexOf(':');
    if (at > 0) fields[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  for (const f of FIELDS) if (!fields[f]) fail(`${f} is missing`);
  const day = new Date(`${fields.date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date) || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== fields.date) {
    fail(`the date "${fields.date}" is not a real YYYY-MM-DD date`);
  }
  return { version, title: fields.title, date: fields.date, summary: fields.summary, body: m[2].trim() };
}

/** Every release in a folder of `<version>.md` files. */
export const readReleases = (dir) => readdirSync(dir).map((f) => parseRelease(f, readFileSync(resolve(dir, f), 'utf8')));

/** Newest first, comparing versions number by number. */
export function sortReleases(releases) {
  const n = (r) => r.version.split('.').map(Number);
  return [...releases].sort((a, b) => n(b)[0] - n(a)[0] || n(b)[1] - n(a)[1] || n(b)[2] - n(a)[2]);
}

const markdown = new Marked({ gfm: true, async: false }, {
  renderer: {
    // A picture on its own line becomes a plate, as on the landing page; its title is the caption.
    paragraph({ tokens }) {
      if (tokens.length !== 1 || tokens[0].type !== 'image') return false;
      const { href, title, text } = tokens[0];
      const caption = title ? `<figcaption>${escapeHtml(title)}</figcaption>` : '';
      return `<figure class="plate"><img src="${escapeHtml(href)}" alt="${escapeHtml(text)}">${caption}</figure>\n`;
    },
  },
});

function time(date) {
  const [y, m, d] = date.split('-').map(Number);
  return `<time datetime="${date}">${d} ${MONTHS[m - 1]} ${y}</time>`;
}

function page({ title, description, main }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:image" content="/og.jpg">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="stylesheet" href="/site.css">
</head>
<body>
<div class="page">

<nav class="nav">
<a href="/" class="brand">Map Maker</a>
<div class="nav-links">
<a href="/changelog/">Change Log</a>
<a href="/#gate">Tester Gate</a>
</div>
</nav>

<main class="changelog">
${main}
</main>

<footer class="footer">
<span>Map Maker, a battle-map painter in early testing.</span>
<span>Not affiliated with Roll20.</span>
</footer>
</div>
</body>
</html>
`;
}

/** The list of every release. */
export function renderIndex(releases) {
  const entries = sortReleases(releases).map((r) => `<article class="release-entry">
<p class="release-meta"><span class="release-version">${r.version}</span> · ${time(r.date)}</p>
<h2><a href="/changelog/${r.version}/">${escapeHtml(r.title)}</a></h2>
<p>${escapeHtml(r.summary)}</p>
</article>`);
  return page({
    title: 'Change log - Map Maker',
    description: 'What each release of Map Maker added, changed and fixed.',
    main: `<header class="changelog-head">
<h1>The Change Log</h1>
<p class="lede">What each release added, changed and fixed, newest first.</p>
</header>
${entries.join('\n')}`,
  });
}

/** The newest `count` releases, for the landing page. */
export function renderLatest(releases, count) {
  return sortReleases(releases).slice(0, count).map((r) => `<article class="latest-entry">
<p class="release-meta"><span class="release-version">${r.version}</span> · ${time(r.date)}</p>
<h3><a href="/changelog/${r.version}/">${escapeHtml(r.title)}</a></h3>
<p>${escapeHtml(r.summary)}</p>
</article>`).join('\n');
}

/** One release's own page, with links to its neighbours in `releases`. */
export function renderRelease(release, releases) {
  const sorted = sortReleases(releases);
  const i = sorted.findIndex((r) => r.version === release.version);
  const link = (r, rel, label) => (r ? `<a href="/changelog/${r.version}/" rel="${rel}">${label} ${r.version}</a>` : '<span></span>');
  return page({
    title: `${release.version}: ${release.title} - Map Maker`,
    description: release.summary,
    main: `<header class="changelog-head">
<p class="release-meta">${time(release.date)}</p>
<h1>${release.version}: ${escapeHtml(release.title)}</h1>
</header>
<div class="release-notes">
${markdown.parse(release.body)}</div>
<nav class="release-nav" aria-label="Other releases">
${link(sorted[i + 1], 'prev', 'Older:')}
<a href="/changelog/">All releases</a>
${link(sorted[i - 1], 'next', 'Newer:')}
</nav>`,
  });
}
