import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readSite, renderDownload, renderFeatures, renderGuide, renderHome, renderNotFound, renderTesting } from '../../tools/site/pages.mjs';

const site = readSite('.');
const newest = site.releases[0];
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('home', () => {
  const html = renderHome(site);
  it('names the newest release and the newest pack', () => {
    expect(html).toContain(`Version ${newest.version}`);
    expect(html).toContain(`href="/changelog/${newest.version}/"`);
    expect(html).toContain('href="/art-packs/haunted-valley/"');
    expect(html).toContain('Haunted Valley');
    expect(renderHome({ ...site, packs: [{ ...site.packs[0], id: 'new-one', name: 'New One' }, ...site.packs] })).toContain('href="/art-packs/new-one/"');
  });
  it('lists what is coming soon', () => {
    expect(text(html)).toContain('Coming soon');
    expect(text(html)).toContain('Jungle tombs, Frozen north and Grand city');
  });
  it('counts the maps and rooms that come with the app', () => {
    expect(text(html)).toContain('twelve finished maps and ten furnished rooms');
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
    for (const s of ['More info', 'Run anyway', 'Open Anyway']) expect(html).toContain(s);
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
  it('start with their own title, once', () => {
    for (const html of [guide, testing]) expect(html.match(/<h1/g)).toHaveLength(1);
  });
  it('the guide covers what a new user needs and ends with the testers\' checklist', () => {
    for (const h of ['Install it', 'Your first map', 'Into Roll20', 'Art packs', 'Updates', 'When something goes wrong']) expect(guide).toMatch(new RegExp(`<h2[^>]*>${h}</h2>`));
    expect(guide).toContain('href="/guide/testing/"');
  });
  it('the checklist keeps its boxes to tick', () => {
    expect(testing.match(/type="checkbox"/g)!.length).toBeGreaterThan(20);
    expect(testing).not.toMatch(/type="checkbox"[^>]*disabled|disabled[^>]*type="checkbox"/);
  });
});

const all: Record<string, string> = {
  home: renderHome(site), features: renderFeatures(site), download: renderDownload(site), missing: renderNotFound(),
  guide: renderGuide(readFileSync('content/guide.md', 'utf8'), site), testing: renderTesting(readFileSync('content/testing.md', 'utf8'), site),
};
it.each(Object.keys(all))('%s asks for no code', (name) => {
  expect(all[name]).not.toMatch(/tester gate|break the seal|#gate|your code|tester page/i);
});
