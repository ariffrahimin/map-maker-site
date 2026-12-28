import type { Env } from './env';
import { FETCH_TIMEOUT_MS, ReleaseError, assetRedirect, isOut, listReleases, versionOf, type GitHubRelease, type Installer } from './releases';

export type System = 'windows' | 'mac';

/** GitHub's latest.json, which the installers' build writes and the app's updater reads. */
export interface UpdateFile {
  version: string;
  notes?: string;
  pub_date?: string;
  platforms: Record<string, { signature: string; url: string }>;
}

const FILES: Record<System, RegExp> = { windows: /-setup\.exe$/i, mac: /\.app\.tar\.gz$/i };
const NEEDED = ['windows-x86_64', 'darwin-x86_64', 'darwin-aarch64'];
const systemOf = (platform: string): System | null => (platform.startsWith('windows-') ? 'windows' : platform.startsWith('darwin-') ? 'mac' : null);

export const isSystem = (s: unknown): s is System => s === 'windows' || s === 'mac';

/** The release's file the updater installs: the setup program, or the packed app on a Mac. */
export function updateAsset(release: GitHubRelease, system: System): Installer | null {
  return release.assets.find((a) => FILES[system].test(a.name)) ?? null;
}

/** The last file read. The build writes it again for each system, and then it has another id. */
let read: { id: number; file: UpdateFile } | null = null;

export function resetUpdateCache(): void {
  read = null;
}

async function readFile(env: Env, id: number, fetchImpl: typeof fetch): Promise<UpdateFile> {
  if (read?.id === id) return read.file;
  const at = await assetRedirect(env, id, fetchImpl);
  let file: UpdateFile;
  try {
    // A signed address: it takes no token, and none may go there. It stays out of the messages too.
    const res = await fetchImpl(at, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) throw new Error();
    file = (await res.json()) as UpdateFile;
  } catch {
    throw new ReleaseError(`latest.json (asset ${id}) could not be read`);
  }
  if (typeof file?.platforms !== 'object' || !file.platforms) throw new ReleaseError(`latest.json (asset ${id}) had an unexpected shape`);
  read = { id, file };
  return file;
}

/** Whether every system is there, with the very files that this site hands out. */
function isWhole(file: UpdateFile, release: GitHubRelease): boolean {
  return file.version === versionOf(release) && NEEDED.every((p) => file.platforms[p]) &&
    Object.entries(file.platforms).every(([platform, p]) => {
      const system = systemOf(platform);
      return !!system && !!p.signature && typeof p.url === 'string' && p.url.split('/').pop() === updateAsset(release, system)?.name;
    });
}

/** The newest whole release's latest.json, with download addresses under `origin`; null when there is none. */
export async function getUpdate(env: Env, origin: string, fetchImpl: typeof fetch = fetch, nowMs: number = Date.now()): Promise<UpdateFile | null> {
  for (const release of await listReleases(env, fetchImpl, nowMs)) {
    const asset = isOut(release) && release.assets.find((a) => a.name === 'latest.json');
    if (!asset) continue;
    const file = await readFile(env, asset.id, fetchImpl);
    if (!isWhole(file, release)) continue;
    const ours = Object.entries(file.platforms).map(([platform, p]) => [platform, { ...p, url: `${origin}/api/update/${file.version}/${systemOf(platform)}` }]);
    return { ...file, platforms: Object.fromEntries(ours) };
  }
  return null;
}
