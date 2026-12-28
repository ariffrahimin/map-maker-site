import { formatSize } from './format';

/** The download page: the version and sizes that are there now, and the visitor's own system first. */
export function startDownload(): void {
  const mac = document.querySelector('[data-platform="mac"]');
  if (!mac) return;
  if (/Macintosh/.test(navigator.userAgent)) mac.parentElement!.insertBefore(mac, mac.parentElement!.firstChild);
  void showVersion();
}

async function showVersion(): Promise<void> {
  try {
    const res = await fetch('/api/version');
    if (!res.ok) return;
    const { version, files } = (await res.json()) as { version?: unknown; files?: unknown };
    if (typeof version !== 'string' || !version || !Array.isArray(files)) return;
    for (const el of document.querySelectorAll('[data-version]')) el.textContent = version;
    for (const { platform, sizeBytes } of files) {
      const size = document.querySelector(`[data-size="${platform}"]`);
      if (size && Number.isFinite(sizeBytes)) size.textContent = `, ${formatSize(sizeBytes)}`;
    }
  } catch {
    // The page already names the newest version it was built with, and both links work without this.
  }
}
