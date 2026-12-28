import { escapeHtml, page } from '../../tools/site/layout.mjs';

export { escapeHtml };

export const NOT_READY_MESSAGE = "The downloads aren't ready right now. Please try again in a few minutes.";

export function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  const h = new Headers(headers);
  h.set('Content-Type', 'application/json; charset=utf-8');
  h.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(body), { status, headers: h });
}

/** `bodyHtml` is trusted markup: callers must escape any text they put in it. */
export function htmlPage(title: string, bodyHtml: string, status: number, [to, name] = ['/download/', 'Back to the downloads']): Response {
  const html = page({
    title: `${title} - Map Maker`,
    description: 'Map Maker, a battle-map painter for Roll20.',
    path: to,
    main: `<div class="column">
<h1>${escapeHtml(title)}</h1>
${bodyHtml}
<p><a href="${to}">${name}</a></p>
</div>`,
  });
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
