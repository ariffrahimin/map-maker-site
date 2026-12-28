import { KINDS, LIMITS, NOT_SENT, SYSTEMS, TOO_LARGE } from '../../tools/site/report.mjs';
import type { Env } from '../_lib/env';
import { escapeHtml, htmlPage, json } from '../_lib/pages';

type Kind = keyof typeof KINDS;
interface Report { kind: Kind; text: string; system: string; version: string; contact: string; picture: Blob | null; type: string }

/** A message for the visitor about what to change. */
class Refused extends Error {}

/** What a picture is by its first bytes; its name and type are only what the sender says. */
async function pictureType(file: Blob): Promise<string | null> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer()), at = (i: number, text: string) => [...text].every((c, j) => b[i + j] === c.charCodeAt(0));
  if (b[0] === 0x89 && at(1, 'PNG')) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  return at(0, 'RIFF') && at(8, 'WEBP') ? 'webp' : null;
}

async function readReport(form: FormData): Promise<Report> {
  // Browsers send a line break as two characters, but count it as one.
  const field = (name: string) => { const v = form.get(name); return typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : ''; };
  const kind = field('kind'), text = field('text'), system = field('system'), version = field('version'), contact = field('contact');
  if (!Object.hasOwn(KINDS, kind)) throw new Refused('Please choose what it is.');
  if (!text) throw new Refused('Please write what you want to tell us.');
  if (text.length > LIMITS.text) throw new Refused(`Please keep it under ${LIMITS.text.toLocaleString('en')} characters.`);
  if (system && !SYSTEMS.includes(system)) throw new Refused('Please choose your system from the list.');
  if (version.length > LIMITS.version) throw new Refused('Please write only the version, like 0.10.0.');
  if (contact.length > LIMITS.contact) throw new Refused('Please keep how we can reach you under 200 characters.');
  const file = form.get('picture') as File | string | null;
  let picture: Blob | null = null, type = '';
  if (file && typeof file !== 'string' && file.size) {
    if (file.size > LIMITS.picture) throw new Refused(TOO_LARGE);
    const found = await pictureType(file);
    if (!found) throw new Refused('The screenshot must be a PNG, JPEG or WebP picture.');
    picture = file;
    type = found;
  }
  return { kind: kind as Kind, text, system, version, contact, picture, type };
}

/** Taken apart, a link can't show other words than its address. */
const plain = (text: string) => text.replaceAll('](', '] (');

async function send(hook: string | undefined, r: Report): Promise<void> {
  if (!hook || !/^https:\/\/(\w+\.)?discord(app)?\.com\/api\/webhooks\//.test(hook)) throw new Error('DISCORD_REPORTS is not set to a webhook address');
  const name = `screenshot.${r.type}`;
  const fields = [['System', r.system], ['App version', r.version], ['Reach them at', r.contact]].filter(([, value]) => value);
  const body = new FormData();
  body.append('payload_json', JSON.stringify({
    allowed_mentions: { parse: [] },
    embeds: [{
      title: KINDS[r.kind],
      description: plain(r.text),
      color: { bug: 0x8e2b1f, idea: 0x2f6b4f, other: 0xb59a6a }[r.kind],
      fields: fields.map(([label, value]) => ({ name: label, value: plain(value), inline: true })),
      ...(r.picture ? { image: { url: `attachment://${name}` } } : {}),
    }],
  }));
  if (r.picture) body.append('files[0]', r.picture, name);
  let status: number;
  try {
    status = (await fetch(hook, { method: 'POST', body, signal: AbortSignal.timeout(15_000) })).status;
  } catch {
    // The error may hold the address, which is a secret.
    throw new Error('Discord could not be reached');
  }
  if (status < 200 || status > 299) throw new Error(`Discord answered HTTP ${status}`);
}

/** Passes a visitor's report on to the owner's Discord channel. The page's script asks for JSON; a plain form gets a page. */
export const onRequestPost = async ({ request, env }: EventContext<Env, string, unknown>): Promise<Response> => {
  const script = request.headers.get('Accept')?.includes('application/json');
  const thanks = () => (script ? json({ ok: true }) : htmlPage('Thank you', '<p>Your report has arrived.</p>', 200, ['/', 'To the front page']));
  const sorry = (error: string, status: number) => (script
    ? json({ error }, status)
    : htmlPage('Not sent', `<p>${escapeHtml(error)}</p>\n<p>Press Back in your browser: what you wrote should still be there.</p>`, status, ['/report/', 'Start again']));

  if (request.headers.get('Sec-Fetch-Site') === 'cross-site') return sorry('Please send your report from our own page.', 403);
  if (Number(request.headers.get('Content-Length')) > LIMITS.picture + 100_000) return sorry(TOO_LARGE, 413);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return sorry(NOT_SENT, 400);
  }
  if (form.get('website')) return thanks(); // only a bot fills a field that nobody sees
  try {
    await send(env.DISCORD_REPORTS, await readReport(form));
    return thanks();
  } catch (err) {
    if (err instanceof Refused) return sorry(err.message, 400);
    console.error('report: not sent:', err instanceof Error ? err.message : 'unknown error');
    return sorry(NOT_SENT, 503);
  }
};
