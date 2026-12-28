export interface Env {
  GITHUB_TOKEN: string;
  APP_REPO: string;
  /** The webhook of the Discord channel that gets the reports. */
  DISCORD_REPORTS?: string;
}
