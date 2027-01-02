import type { D1Database, R2Bucket } from '@cloudflare/workers-types';

export interface Env {
  GITHUB_TOKEN: string;
  APP_REPO: string;
  /** The webhook of the Discord channel that gets the reports. */
  DISCORD_REPORTS?: string;
  /** Accounts: the lists, and the files. */
  DB?: D1Database;
  FILES?: R2Bucket;
  /** The most that all accounts together may hold, in GB (1,000,000,000 bytes). */
  CEILING_GB?: string;
  GOOGLE_ID?: string;
  GOOGLE_SECRET?: string;
  DISCORD_ID?: string;
  DISCORD_SECRET?: string;
  /** Tests only: where a stand-in for Google and Discord is. */
  SIGN_IN_AT?: string;
}
