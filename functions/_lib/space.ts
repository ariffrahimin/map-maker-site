import type { R2Bucket } from '@cloudflare/workers-types';
import { Refusal, type My } from './answers';
import { toDiscord } from './discord';
import { planOf } from './plans';

const GB = 1_000_000_000, COUNT_MS = 10 * 60_000;

/** Refuses what there is no room for: one more project, or `bytes` more, in the account or in all accounts together. */
export async function makeRoom(c: My, want: { project?: boolean; bytes: number }): Promise<void> {
  const { env, data: { account } } = c, plan = planOf(account.plan);
  if (want.project) {
    const n = await env.DB.prepare('SELECT count(*) AS n FROM projects WHERE account = ? AND deleted IS NULL').bind(account.id).first<number>('n');
    if (n! >= plan.projects) throw new Refusal('projects');
  }
  if (want.bytes <= 0) return;
  if (account.bytes + want.bytes > plan.bytes) throw new Refusal('space');
  const ceiling = (Number(env.CEILING_GB) || 8) * GB;
  if ((await total(c, ceiling)) + want.bytes > ceiling) throw new Refusal('ceiling');
}

/** What all accounts hold, counted at most every ten minutes. The owner hears when it reaches half of the ceiling, and the whole. */
async function total({ env, data: { now } }: My, ceiling: number): Promise<number> {
  const { DB } = env, last = await DB.prepare("SELECT value, at FROM numbers WHERE name = 'total'").first<{ value: number; at: number }>();
  if (last && now - last.at < COUNT_MS) return last.value;
  const bytes = (await DB.prepare('SELECT sum(bytes) AS n FROM accounts').first<number>('n'))!;
  // Near the whole, a large picture is refused already.
  const level = bytes + 15_000_000 > ceiling ? 2 : bytes * 2 >= ceiling ? 1 : 0;
  const results = await DB.batch([
    DB.prepare("INSERT INTO numbers VALUES ('total', ?1, ?2) ON CONFLICT DO UPDATE SET value = ?1, at = ?2").bind(bytes, now),
    DB.prepare("INSERT OR IGNORE INTO numbers VALUES ('told', 0, ?)").bind(now),
    DB.prepare("UPDATE numbers SET value = ?1, at = ?2 WHERE name = 'told' AND value < ?1 RETURNING value").bind(level, now),
    DB.prepare("UPDATE numbers SET value = ?1, at = ?2 WHERE name = 'told' AND value > ?1").bind(level, now),
  ]);
  if (results[2].results.length) {
    const held = `Map Maker accounts hold ${(bytes / GB).toFixed(1)} GB now`, most = `${ceiling / GB} GB`;
    const content = level === 2 ? `${held}. New projects and pictures are refused at ${most}; saving goes on.` : `${held}, half of the ${most} they may hold together.`;
    await toDiscord(env.DISCORD_REPORTS, { body: JSON.stringify({ content, allowed_mentions: { parse: [] } }), headers: { 'Content-Type': 'application/json' } }, 3000)
      .catch((e: Error) => console.error('my: the owner was not told:', e.message));
  }
  return bytes;
}

/** The file a row names. A save may put another file in its place at this very moment: then the row is read again. */
export async function openFile<Row extends { file: string }>(bucket: R2Bucket, find: () => Promise<Row | null>): Promise<{ row: Row; body: BodyInit }> {
  for (let tries = 0; tries < 2; tries++) {
    const row = await find();
    if (!row) throw new Refusal('not-found');
    const file = await bucket.get(row.file);
    if (file) return { row, body: file.body as unknown as BodyInit };
  }
  throw new Error('a row without its file');
}

/** Removes files nothing names any more. One that stays behind costs a little space and harms nothing. */
export async function discard(bucket: R2Bucket, files: string[]): Promise<void> {
  try {
    for (let i = 0; i < files.length; i += 1000) await bucket.delete(files.slice(i, i + 1000));
  } catch (e) {
    console.error('my: files left behind:', e instanceof Error ? e.message : 'unknown error');
  }
}
