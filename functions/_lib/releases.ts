import type { Env } from './env';

export interface Installer {
  id: number;
  name: string;
  size: number;
}

export interface ReadyRelease {
  version: string;
  mac: Installer;
  windows: Installer;
}

export interface GitHubRelease {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  assets: { id: number; name: string; size: number }[];
}

export class ReleaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReleaseError';
  }
}

const FETCH_TIMEOUT_MS = 8000;
const CACHE_MS = 5 * 60 * 1000;
let cache: { atMs: number; value: ReadyRelease | null } | null = null;

export function resetReleaseCache(): void {
  cache = null;
}

function githubHeaders(env: Env, accept: string): Record<string, string> {
  return {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    'User-Agent': 'map-maker-site',
    'X-GitHub-Api-Version': '2022-11-28',
    Accept: accept,
  };
}

export function pickRelease(releases: GitHubRelease[]): ReadyRelease | null {
  for (const release of releases) {
    if (release.draft || release.prerelease) continue;
    const mac = release.assets.find((a) => a.name.toLowerCase().endsWith('.dmg'));
    const windows = release.assets.find((a) => /-setup\.exe$/i.test(a.name));
    if (!mac || !windows) continue;
    const pick = ({ id, name, size }: Installer): Installer => ({ id, name, size });
    return {
      version: release.tag_name.replace(/^v/, ''),
      mac: pick(mac),
      windows: pick(windows),
    };
  }
  return null;
}

export async function getReadyRelease(
  env: Env,
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<ReadyRelease | null> {
  if (cache && nowMs - cache.atMs < CACHE_MS) return cache.value;

  let res: Response;
  try {
    res = await fetchImpl(`https://api.github.com/repos/${env.APP_REPO}/releases?per_page=10`, {
      headers: githubHeaders(env, 'application/vnd.github+json'),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new ReleaseError('GitHub release list request failed (network error)');
  }
  if (!res.ok) {
    throw new ReleaseError(`GitHub release list answered HTTP ${res.status}`);
  }
  let releases: GitHubRelease[];
  try {
    releases = (await res.json()) as GitHubRelease[];
  } catch {
    throw new ReleaseError('GitHub release list was not valid JSON');
  }
  if (!Array.isArray(releases)) {
    throw new ReleaseError('GitHub release list had an unexpected shape');
  }
  const value = pickRelease(releases);
  cache = { atMs: nowMs, value };
  return value;
}

export async function assetRedirect(
  env: Env,
  assetId: number,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  let res: Response;
  try {
    res = await fetchImpl(`https://api.github.com/repos/${env.APP_REPO}/releases/assets/${assetId}`, {
      headers: githubHeaders(env, 'application/octet-stream'),
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new ReleaseError(`GitHub asset ${assetId} request failed (network error)`);
  }
  if (res.status !== 302) {
    throw new ReleaseError(`GitHub asset ${assetId} answered HTTP ${res.status}, expected 302`);
  }
  const location = res.headers.get('Location');
  if (!location) {
    throw new ReleaseError(`GitHub asset ${assetId} answered 302 without a Location`);
  }
  return location;
}
