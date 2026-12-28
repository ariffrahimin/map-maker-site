import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost } from '../../functions/api/report';
import { page } from '../../tools/site/layout.mjs';
import { KINDS, LIMITS, renderReport } from '../../tools/site/report.mjs';

const HOOK = 'https://discord.com/api/webhooks/123/secret-part';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
let send: ReturnType<typeof vi.fn>, errors: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  send = vi.fn(async () => new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', send);
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

type Fields = Record<string, string | File>;
async function post(fields: Fields, { hook = HOOK as string | undefined, headers = {}, script = true, raw }: { hook?: string; headers?: Record<string, string>; script?: boolean; raw?: BodyInit } = {}) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  const request = new Request('https://site.test/api/report', { method: 'POST', body: raw ?? body, headers: { ...(script ? { Accept: 'application/json' } : {}), ...headers } });
  return onRequestPost({ request, env: { DISCORD_REPORTS: hook }, params: {} } as unknown as Parameters<typeof onRequestPost>[0]);
}
const sent = () => {
  const [url, init] = send.mock.calls[0] as [string, RequestInit], form = init.body as FormData;
  return { url, embed: JSON.parse(form.get('payload_json') as string).embeds[0], payload: JSON.parse(form.get('payload_json') as string), file: form.get('files[0]') as File | null };
};
const GOOD = { kind: 'bug', text: 'The roof stays when I delete the house.' };

describe('POST /api/report', () => {
  it('passes a whole report on', async () => {
    const res = await post({ ...GOOD, system: 'Windows', version: '0.10.0', contact: 'gm#1', picture: new File([PNG], 'my secret name.png', { type: 'image/png' }) });
    expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
    const { url, embed, payload, file } = sent();
    expect(url).toBe(HOOK);
    expect(embed).toMatchObject({ title: KINDS.bug, description: GOOD.text, image: { url: 'attachment://screenshot.png' } });
    expect(embed.fields.map((f: { name: string; value: string }) => [f.name, f.value])).toEqual([['System', 'Windows'], ['App version', '0.10.0'], ['Reach them at', 'gm#1']]);
    expect(payload.allowed_mentions).toEqual({ parse: [] });
    expect([file!.name, file!.size]).toEqual(['screenshot.png', PNG.length]);
  });

  it('needs only the words', async () => {
    // What a browser sends for a file field that was left empty.
    const res = await post({ kind: 'idea', text: '  Hex grids!  ', system: '', version: '', contact: ' ', website: '', picture: new File([], '') });
    expect(res.status).toBe(200);
    expect(sent().embed).toMatchObject({ title: KINDS.idea, description: 'Hex grids!', fields: [] });
    expect(sent().embed.image).toBeUndefined();
    expect(sent().file).toBeNull();
  });

  it.each<[string, Fields, RegExp]>([
    ['without words', { kind: 'bug', text: '  \r\n ' }, /write/i],
    ['with too many words', { kind: 'bug', text: 'a'.repeat(LIMITS.text + 1) }, /2,500/],
    ['of an unknown kind', { kind: 'spam', text: 'x' }, /what it is/i],
    ['with an unknown system', { ...GOOD, system: 'Amiga' }, /system/i],
    ['with an endless version', { ...GOOD, version: '1'.repeat(LIMITS.version + 1) }, /version/i],
    ['with an endless contact', { ...GOOD, contact: 'x'.repeat(LIMITS.contact + 1) }, /reach you/i],
    ['with a file that only says it is a picture', { ...GOOD, picture: new File(['<script>'], 'a.png', { type: 'image/png' }) }, /PNG, JPEG or WebP/],
    ['with a picture that is too large', { ...GOOD, picture: new File([PNG, new Uint8Array(LIMITS.picture)], 'a.png') }, /8 MB/],
  ])('refuses a report %s and says why', async (_, fields, why) => {
    const res = await post(fields);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(why);
    expect(send).not.toHaveBeenCalled();
  });

  it("counts a line break once, as the page's own counter does", async () => {
    expect((await post({ kind: 'bug', text: `${'a\r\n'.repeat(LIMITS.text / 2 - 1)}bb` })).status).toBe(200);
  });

  it('shows where a link really leads, and stays within what Discord takes', async () => {
    await post({ kind: 'other', text: 'See [your bank](https://evil.example)' });
    expect(sent().embed.description).not.toContain('](');
    send.mockClear();
    await post({ kind: 'other', text: ']('.repeat(LIMITS.text / 2) });
    expect(sent().embed.description.length).toBeLessThanOrEqual(4096);
  });

  it('thanks a bot that fills the hidden field, and sends nothing', async () => {
    const res = await post({ ...GOOD, website: 'https://spam.example' });
    expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses posts from other sites, huge ones and ones that are no form', async () => {
    expect((await post(GOOD, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403);
    expect((await post(GOOD, { headers: { 'Content-Length': '50000000' } })).status).toBe(413);
    expect((await post({}, { raw: 'hello', headers: { 'Content-Type': 'text/plain' } })).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it.each<[string, () => void, string | undefined]>([
    ['Discord refuses', () => send.mockResolvedValue(new Response(`no ${HOOK}`, { status: 404 })), HOOK],
    ['Discord cannot be reached', () => send.mockRejectedValue(new Error(`cannot reach ${HOOK}`)), HOOK],
    ['the secret is missing', () => {}, undefined],
    ['the secret is another address', () => {}, 'https://evil.example/hook'],
  ])('says it could not be sent when %s, without giving the address away', async (_, arrange, hook) => {
    arrange();
    const res = await post(GOOD, { hook: hook ?? '' }), body = await res.text();
    expect(res.status).toBe(503);
    expect(body).toMatch(/couldn't be sent/);
    expect(errors).toHaveBeenCalled();
    for (const t of [body, JSON.stringify(errors.mock.calls)]) expect(t).not.toMatch(/secret-part|evil/);
  });

  it('answers with a page when the browser has no scripts', async () => {
    const good = await post(GOOD, { script: false }), bad = await post({ kind: 'bug', text: '' }, { script: false });
    expect(good.headers.get('Content-Type')).toContain('text/html');
    expect(await good.text()).toMatch(/<h1>Thank you<\/h1>[\s\S]*href="\/">/);
    expect(bad.status).toBe(400);
    expect(await bad.text()).toMatch(/Press Back[\s\S]*href="\/report\/"/);
  });
});

describe('the report page', () => {
  const html = renderReport();
  it('has a form that works by itself', () => {
    expect(html).toContain('<form method="post" action="/api/report" enctype="multipart/form-data"');
    for (const [id, name] of Object.entries(KINDS)) expect(html).toMatch(new RegExp(`<label[^>]*><input type="radio" name="kind" value="${id}"[^>]*> ${name}</label>`));
    expect(html).toMatch(new RegExp(`<textarea[^>]*maxlength="${LIMITS.text}"[^>]*required`));
  });
  it('says who reads it', () => {
    expect(html).toContain('private Discord channel');
  });
  it('is in every footer', () => {
    const any = page({ title: 'x', description: 'x', path: '/', main: '' });
    expect(any.slice(any.indexOf('<footer'))).toContain('<a href="/report/">Report something</a>');
  });
});
