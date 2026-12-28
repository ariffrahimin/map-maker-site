export const NOT_READY_MESSAGE = "The downloads aren't ready right now. Please try again in a few minutes.";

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
<p><a href="/download/">Back to the downloads</a></p>
</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
