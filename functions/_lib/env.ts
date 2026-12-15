import type { KVNamespace } from '@cloudflare/workers-types';

export interface Env {
  TESTERS: KVNamespace;
  GITHUB_TOKEN: string;
  SESSION_KEY: string;
  APP_REPO: string;
}
