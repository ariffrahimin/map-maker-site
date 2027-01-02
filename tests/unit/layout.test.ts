import { describe, expect, it } from 'vitest';
import { NAV, page } from '../../tools/site/layout.mjs';
import { parseRelease, renderIndex, renderRelease } from '../../tools/changelog.mjs';
import { htmlPage } from '../../functions/_lib/pages';

const make = (over = {}) => page({ title: 'Maps - Cartogrim', description: 'Every map.', path: '/maps/', main: '<h1>Maps</h1>', ...over });
const current = (html: string) => [...html.matchAll(/<a href="([^"]+)" aria-current="page">/g)].map((m) => m[1]);
const header = (html: string) => /<header class="top">[\s\S]*?<\/header>/.exec(html)![0].replaceAll(' aria-current="page"', '');

describe('page', () => {
  it('marks where you are', () => {
    expect(current(make())).toEqual(['/maps/']);
    expect(current(make({ path: '/art-packs/haunted-valley/' }))).toEqual(['/art-packs/']);
    expect(current(make({ path: '/' }))).toEqual([]);
  });

  it('leads to every page from the footer, and to the main ones from the header', () => {
    expect(NAV.map((n) => n[0])).toEqual(['/features/', '/maps/', '/art-packs/']);
    const html = make(), foot = html.slice(html.indexOf('<footer'));
    for (const to of ['/features/', '/maps/', '/art-packs/', '/download/']) for (const part of [header(html), foot]) expect(part).toContain(`href="${to}"`);
    expect(header(html)).toContain('href="/login/"');
    for (const to of ['/guide/', '/changelog/', '/privacy/', '/terms/']) expect(foot).toContain(`href="${to}"`);
  });

  it('escapes the title and description', () => {
    const html = make({ title: 'Fish & <chips>', description: 'Say "hi"' });
    expect(html).toContain('<title>Fish &amp; &lt;chips&gt;</title>');
    expect(html).toContain('content="Say &quot;hi&quot;"');
    expect(html).not.toContain('<chips>');
  });

  it('gives full addresses for sharing', () => {
    const html = make({ picture: '/img/maps/keep.webp' });
    expect(html).toContain('<meta property="og:url" content="https://cartogrim.com/maps/">');
    expect(html).toContain('<meta property="og:image" content="https://cartogrim.com/img/maps/keep.webp">');
    expect(make()).toContain('content="https://cartogrim.com/og.jpg"');
    // The site answers at its older address too; search engines are to know one.
    expect(html).toContain('<link rel="canonical" href="https://cartogrim.com/maps/">');
  });

  it('shows everything again when the script does not load', () => {
    expect(make()).toMatch(/<script type="module" src="\/site\.js" onerror="[^"]*classList\.remove\('js'\)[^"]*"><\/script>/);
  });

  it('holds no word about artists', () => {
    expect(make()).not.toMatch(/artist/i);
  });
});

it('every page has the same header, those of the change log and a failed download too', async () => {
  const r = parseRelease('0.1.0.md', '---\ntitle: First\ndate: 2026-12-15\nsummary: A start.\n---\n\nText.');
  const wanted = header(make());
  for (const html of [renderIndex([r]), renderRelease(r, [r]), await htmlPage('Not ready', '<p>Later.</p>', 503).text()]) expect(header(html)).toBe(wanted);
});
