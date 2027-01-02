import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { D1Database } from '@cloudflare/workers-types';

const SCHEMA = readFileSync(new URL('../../db/schema.sql', import.meta.url), 'utf8');
type Value = string | number | null;

/** D1 as the functions use it, on Node's own SQLite. `writes` counts the statements that changed something. */
export type FakeD1 = D1Database & { writes: number; raw: DatabaseSync };

export function fakeD1(): FakeD1 {
  const raw = new DatabaseSync(':memory:');
  raw.exec(SCHEMA);
  const d1 = { raw, writes: 0 } as FakeD1;
  const run = (sql: string, args: Value[]) => {
    if (args.some((a) => a === undefined || typeof a === 'boolean')) throw new Error('D1_TYPE_ERROR');
    const before = raw.prepare('SELECT total_changes() AS n').get()!.n as number;
    const results = raw.prepare(sql).all(...args).map((r) => ({ ...r }));
    const after = raw.prepare('SELECT total_changes() AS n').get()!.n as number;
    if (after > before) d1.writes++;
    return { success: true, results, meta: { changes: after > before ? (raw.prepare('SELECT changes() AS n').get()!.n as number) : 0 } };
  };
  const statement = (sql: string, args: Value[] = []) => ({
    sql, args,
    bind: (...now: Value[]) => statement(sql, now),
    run: async () => run(sql, args),
    all: async () => run(sql, args),
    first: async (column?: string) => {
      const row = run(sql, args).results[0] as Record<string, unknown> | undefined;
      return row ? (column ? row[column] : row) : null;
    },
  });
  d1.prepare = ((sql: string) => statement(sql)) as never;
  d1.batch = (async (list: ReturnType<typeof statement>[]) => {
    raw.exec('BEGIN');
    try {
      const all = list.map((s) => run(s.sql, s.args));
      raw.exec('COMMIT');
      return all;
    } catch (e) {
      raw.exec('ROLLBACK');
      throw e;
    }
  }) as never;
  return d1;
}
