import type { Env } from './env';
import { getReadyRelease } from './releases';

export type GateBody = {
  name: string;
  version: string | null;
  files: { platform: 'mac' | 'windows'; sizeBytes: number }[];
};

export const NOT_READY_MESSAGE = "The downloads aren't ready yet. Please try again later.";

export function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  const h = new Headers(headers);
  h.set('Content-Type', 'application/json; charset=utf-8');
  h.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(body), { status, headers: h });
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** `bodyHtml` is trusted markup: callers must escape any text they put in it. */
export function htmlPage(title: string, bodyHtml: string, status: number): Response {
  const safeTitle = escapeHtml(title);
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle} - Map Maker</title>
<link rel="stylesheet" href="/site.css">
</head>
<body>
<main class="message-page">
<h1>${safeTitle}</h1>
${bodyHtml}
<p><a href="/#gate">Back to the tester gate</a></p>
</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/** True when an Origin header is present and names a different site than the request. */
export function isCrossOrigin(request: Request): boolean {
  const origin = request.headers.get('Origin');
  return origin !== null && origin !== new URL(request.url).origin;
}

/** Release info for the gate; any GitHub failure yields an empty list rather than an error. */
export async function gateBody(env: Env, name: string): Promise<GateBody> {
  try {
    const release = await getReadyRelease(env);
    if (!release) {
      console.error('gate: no release with both installers among the newest 10');
      return { name, version: null, files: [] };
    }
    return {
      name,
      version: release.version,
      files: [
        { platform: 'mac', sizeBytes: release.mac.size },
        { platform: 'windows', sizeBytes: release.windows.size },
      ],
    };
  } catch (err) {
    console.error('gate: release lookup failed:', err instanceof Error ? err.message : 'unknown error');
    return { name, version: null, files: [] };
  }
}
