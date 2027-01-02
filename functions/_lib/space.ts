import type { R2Bucket } from '@cloudflare/workers-types';
import { Refusal, type My } from './answers';
import { planOf } from './plans';

/** Refuses what an account has no room for: one more project, or `bytes` more. */
export async function makeRoom({ env, data: { account } }: My, want: { project?: boolean; bytes: number }): Promise<void> {
  const plan = planOf(account.plan);
  if (want.project) {
    const n = await env.DB.prepare('SELECT count(*) AS n FROM projects WHERE account = ? AND deleted IS NULL').bind(account.id).first<number>('n');
    if (n! >= plan.projects) throw new Refusal('projects');
  }
  if (want.bytes && account.bytes + want.bytes > plan.bytes) throw new Refusal('space');
}

/** Removes files nothing names any more. One that stays behind costs a little space and harms nothing. */
export async function discard(bucket: R2Bucket, files: string[]): Promise<void> {
  try {
    for (let i = 0; i < files.length; i += 1000) await bucket.delete(files.slice(i, i + 1000));
  } catch (e) {
    console.error('my: files left behind:', e instanceof Error ? e.message : 'unknown error');
  }
}
