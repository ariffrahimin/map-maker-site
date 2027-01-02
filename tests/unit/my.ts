import { readdirSync } from 'node:fs';
import { newSession } from '../../functions/_lib/sessions';
import { onRequest as gate } from '../../functions/api/my/_middleware';
import { fakeD1 } from './fakeD1';
import { fakeBucket } from './fakeR2';

export const SITE = 'https://site.test', T0 = Date.UTC(2027, 0, 2, 12), DAY = 86_400_000;
const DIR = new URL('../../functions/api/my/', import.meta.url);

/** Every address under /api/my, from the files there. */
export const ROUTES = readdirSync(DIR, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.ts') && !f.includes('_middleware'))
  .map((file) => {
    const path = file.replace(/\.ts$/, '').replace(/(^|\/)index$/, ''), names = [...path.matchAll(/\[(\w+)\]/g)].map((m) => m[1]);
    return { file, path: `/api/my/${path}`, names, test: new RegExp(`^/api/my/${path.replace(/\[\w+\]/g, '([^/]+)')}$`) };
  });
const TITLE = { GET: 'Get', PUT: 'Put', POST: 'Post', PATCH: 'Patch', DELETE: 'Delete' } as const;
export type Method = keyof typeof TITLE;

export interface Asked { method?: Method; body?: BodyInit | object; headers?: Record<string, string> }

/** The functions as Cloudflare calls them, on a database and a bucket in memory. */
export async function world(env: Record<string, unknown> = {}) {
  const db = fakeD1(), bucket = fakeBucket(), all = { DB: db, FILES: bucket, ...env };
  const join = async (id: string, name = id) => {
    await db.prepare('INSERT INTO accounts (id, name, joined, seen) VALUES (?, ?, ?, ?)').bind(id, name, Date.now(), Date.now()).run();
    await db.prepare("INSERT INTO logins VALUES ('google', ?, ?)").bind(id, id).run();
    return login(id);
  };
  const login = async (id: string) => {
    const cookie = (await newSession(db, id, Date.now())).split(';')[0];
    return (path: string, asked: Asked = {}) => call(path, { ...asked, headers: { Cookie: cookie, ...asked.headers } });
  };
  async function call(path: string, { method = 'GET', body, headers = {} }: Asked = {}): Promise<Response> {
    const url = new URL(path, SITE), route = ROUTES.find((r) => r.test.test(url.pathname));
    if (!route) return new Response('no such page', { status: 404 });
    const values = route.test.exec(url.pathname)!.slice(1), params = Object.fromEntries(route.names.map((n, i) => [n, decodeURIComponent(values[i])]));
    const plain = body && Object.getPrototypeOf(body) === Object.prototype;
    const request = new Request(url, { method, body: plain ? JSON.stringify(body) : (body as BodyInit), headers: { ...(method === 'GET' ? {} : { Origin: SITE }), ...headers } });
    const data: Record<string, unknown> = {}, mod = (await import(/* @vite-ignore */ new URL(route.file, DIR).href)) as Record<string, (c: unknown) => Promise<Response>>;
    const later: Promise<unknown>[] = [], context = { request, env: all, params, data, waitUntil: (p: Promise<unknown>) => void later.push(p) };
    const run = mod[`onRequest${TITLE[method]}`];
    const res = await gate({ ...context, next: async () => (run ? run(context) : new Response(null, { status: 405 })) } as never);
    await Promise.all(later);
    return res;
  }
  return {
    db, bucket, env: all, join, login, call,
    rows: async (sql: string, ...args: (string | number)[]) => (await db.prepare(sql).bind(...args).all<Record<string, unknown>>()).results,
  };
}
export type World = Awaited<ReturnType<typeof world>>;
export const answer = async (res: Response) => [res.status, await res.json()];
