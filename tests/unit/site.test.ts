import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { allPages } from '../../tools/site/pages.mjs';

const pages: Record<string, string> = allPages('.');
const css = readFileSync('public/site.css', 'utf8');

it('every picture in public/img is used, and every picture used is there', () => {
  const files = readdirSync('public/img', { recursive: true, encoding: 'utf8' }).filter((f) => /\.\w+$/.test(f)).map((f) => `/img/${f.replaceAll('\\', '/')}`);
  const used = new Set([...Object.values(pages), css].flatMap((t) => t.match(/\/img\/[\w./-]+\.\w+/g) ?? []));
  expect(files.filter((f) => !used.has(f))).toEqual([]);
  expect([...used].filter((f) => !existsSync(`public${f}`))).toEqual([]);
});

it('asks search engines to leave the downloads alone', () => {
  expect(readFileSync('public/robots.txt', 'utf8')).toBe('User-agent: *\nDisallow: /api/\n');
});

const shown = Object.keys(pages).filter((f) => !f.startsWith('changelog/') && f !== 'guide/testing/index.html');
it.each(shown)('%s mentions no artists, AI, selling or tester code', (file) => {
  // The terms alone say that there may be some; what they cost or hold is said nowhere.
  const text = pages[file].replace(/<[^>]+>/g, ' ').replace(file === 'terms/index.html' ? 'There may be paid plans later.' : '\0', '');
  expect(text).not.toMatch(/\b(artists?|AI|sell|sale|buy|price|paid plan|tester code|Coming later)\b/i);
  expect(text).not.toMatch(/hand-?\s?(painted|drawn)/i);
});
it('no page at all calls the art hand-painted', () => {
  for (const [file, html] of Object.entries(pages)) expect(html, file).not.toMatch(/hand-?\s?(painted|drawn)/i);
});

it('calls the app Cartogrim, and by its old name only where people still meet that', () => {
  for (const [file, html] of Object.entries(pages)) {
    expect(html, file).toMatch(/<a class="brand" href="\/"><svg class="logo"[^>]*aria-hidden="true".*<\/svg>Cartogrim<\/a>/);
    expect(html, file).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png">');
    expect(html, file).toMatch(/<title>[^<]*Cartogrim[^<]*<\/title>/);
    // The releases so far keep the words they came with. The app to download is still installed under the old name.
    if (file.startsWith('changelog/')) continue;
    const left = html.replaceAll('Called Map Maker until January 2027.', '').replaceAll('<strong>Map Maker</strong>', '').replaceAll('<b>Map Maker</b>', '').replaceAll('/Applications/Map Maker.app', '');
    expect(left, file).not.toContain('Map Maker');
  }
});
