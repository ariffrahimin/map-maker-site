import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseRelease, renderIndex, renderLatest, renderRelease, sortReleases } from '../../tools/changelog.mjs';

const file = (over: Record<string, string> = {}, body = '## New\n\n- A thing.') => {
  const f: Record<string, string> = { title: 'Map templates', date: '2026-12-21', summary: 'Start from a finished map.', ...over };
  return `---\n${Object.entries(f).filter(([, v]) => v !== '').map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n${body}\n`;
};
const rel = (version: string, over = {}, body?: string) => parseRelease(`${version}.md`, file(over, body));

describe('parseRelease', () => {
  it('reads the version from the file name and the fields from the front matter', () => {
    expect(rel('0.2.2')).toMatchObject({ version: '0.2.2', title: 'Map templates', date: '2026-12-21', summary: 'Start from a finished map.' });
  });
  it('keeps a colon inside a field', () => {
    expect(rel('0.2.2', { summary: 'Two things: maps and updates.' }).summary).toBe('Two things: maps and updates.');
  });
  it.each(['title', 'date', 'summary'])('refuses a file without %s, naming the file', (field) => {
    expect(() => rel('0.2.2', { [field]: '' })).toThrow(new RegExp(`0\\.2\\.2\\.md.*${field}`));
  });
  it.each(['2026-13-01', '2026-02-30', '21 December'])('refuses the date %s', (date) => {
    expect(() => rel('0.2.2', { date })).toThrow(/date/);
  });
  it.each(['v0.2.2', '0.2', 'notes'])('refuses the file name %s.md', (name) => {
    expect(() => rel(name)).toThrow(/version/);
  });
  it('refuses a file without front matter', () => {
    expect(() => parseRelease('0.2.2.md', '## New')).toThrow(/front matter/);
  });
});

it('sorts newest first by number, not by text', () => {
  expect(sortReleases(['0.2.2', '0.10.0', '0.1.0', '0.2.10'].map((v) => rel(v))).map((r: { version: string }) => r.version))
    .toEqual(['0.10.0', '0.2.10', '0.2.2', '0.1.0']);
});

describe('renderIndex', () => {
  const html: string = renderIndex([rel('0.1.0', { title: 'First' }), rel('0.2.2', { title: 'Fish & <chips>' })]);
  it('lists every release, newest first, with its date, summary and link', () => {
    expect(html.indexOf('/changelog/0.2.2/')).toBeGreaterThan(-1);
    expect(html.indexOf('/changelog/0.2.2/')).toBeLessThan(html.indexOf('/changelog/0.1.0/'));
    expect(html).toContain('<time datetime="2026-12-21">21 December 2026</time>');
    expect(html).toContain('Start from a finished map.');
  });
  it('escapes the front matter', () => {
    expect(html).toContain('Fish &amp; &lt;chips&gt;');
    expect(html).not.toContain('<chips>');
  });
});

it('the list folds away all but the newest eight releases', () => {
  const html = renderIndex(Array.from({ length: 10 }, (_, i) => rel(`0.${i}.0`)));
  const [open, folded] = html.split('<details class="older">');
  expect(open.match(/release-entry/g)).toHaveLength(8);
  expect(folded).toContain('<summary>Older releases</summary>');
  expect(folded.match(/release-entry/g)).toHaveLength(2);
  expect(renderIndex([rel('0.1.0')])).not.toContain('Older releases');
});

describe('renderRelease', () => {
  const all = ['0.1.0', '0.2.0', '0.2.1'].map((v) => rel(v));
  it('links to the older and newer release', () => {
    const html: string = renderRelease(all[1], all);
    expect(html).toMatch(/href="\/changelog\/0\.1\.0\/" rel="prev"/);
    expect(html).toMatch(/href="\/changelog\/0\.2\.1\/" rel="next"/);
  });
  it('leaves out the link that would lead nowhere', () => {
    expect(renderRelease(all[0], all)).not.toContain('rel="prev"');
    expect(renderRelease(all[2], all)).not.toContain('rel="next"');
  });
  it('shows a picture as a plate with its caption', () => {
    const r = rel('0.2.2', {}, '![A keep](/img/keep.webp "Greywatch Keep")');
    expect(renderRelease(r, [r])).toContain('<figure class="plate"><img src="/img/keep.webp" alt="A keep"><figcaption>Greywatch Keep</figcaption></figure>');
  });
});

describe('the release notes in content/changelog', () => {
  const dir = 'content/changelog';
  const files = readdirSync(dir);
  const releases = files.map((f) => parseRelease(f, readFileSync(`${dir}/${f}`, 'utf8')));
  it('cover every release so far', () => {
    expect(releases.map((r) => r.version)).toEqual(expect.arrayContaining(['0.1.0', '0.2.0', '0.2.1', '0.2.2']));
  });
  it('only use pictures that exist, each with alt text', () => {
    for (const r of releases) {
      for (const [, src, alt] of renderRelease(r, releases).matchAll(/<img src="([^"]*)" alt="([^"]*)"/g) as Iterable<string[]>) {
        expect(src).toMatch(/^\/img\//);
        expect(existsSync(`public${src}`), src).toBe(true);
        expect(alt.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('renderLatest', () => {
  const release = (version: string, title = `Title ${version}`) => ({ version, title, date: '2026-12-24', summary: `About ${version}`, body: '' });

  it('lists the newest releases first, each linked to its page', () => {
    const html = renderLatest([release('0.9.0'), release('0.10.0'), release('0.2.1'), release('0.8.0')], 3);
    expect([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(['/changelog/0.10.0/', '/changelog/0.9.0/', '/changelog/0.8.0/']);
    expect(html).toContain('24 December 2026');
    expect(html).toContain('About 0.10.0');
    expect(html).not.toContain('0.2.1');
  });

  it('escapes the text', () => {
    expect(renderLatest([release('1.0.0', 'Walls & <b>doors</b>')], 3)).toContain('Walls &amp; &lt;b&gt;doors&lt;/b&gt;');
  });
});
