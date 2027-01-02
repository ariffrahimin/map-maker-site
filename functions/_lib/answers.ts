import type { D1Database, R2Bucket } from '@cloudflare/workers-types';
import type { Env } from './env';
import { json } from './pages';
import type { Account } from './sessions';

/** Every reason a call can be refused for. */
const STATUS = {
  bad: 400,
  login: 401,
  origin: 403,
  'other-account': 403,
  'not-found': 404,
  newer: 409,
  deleted: 410,
  large: 413,
  kind: 415,
  down: 503,
  projects: 507,
  space: 507,
  ceiling: 507,
} as const;
export type Code = keyof typeof STATUS;

export const refuse = (code: Code, more: object = {}): Response => json({ error: code, ...more }, STATUS[code]);

/** What a function under /api/my gets: the gate has checked the login and that there is a database and a bucket. */
export type My = EventContext<Env & { DB: D1Database; FILES: R2Bucket }, string, { account: Account; now: number }>;

/** The JSON object of a small call, {} when there is none. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}

/** Thrown anywhere under /api/my, the gate answers with it. */
export class Refusal extends Error {
  constructor(readonly code: Code, readonly more: object = {}) {
    super(code);
    this.name = 'Refusal';
  }
}
