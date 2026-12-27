import type { R2Bucket } from '@cloudflare/workers-types';

const TYPES: Record<string, string> = { json: 'application/json', webp: 'image/webp', zip: 'application/zip' };

/** `/packs/packs.json`, and the zips and pictures it lists, from the R2 bucket. The app reads them from another origin. */
export const onRequestGet = async ({ env, params }: EventContext<{ PACKS: R2Bucket }, 'file', unknown>): Promise<Response> => {
  const headers = new Headers({ 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
  const kind = /^[a-z0-9-]+\.(json|webp|zip)$/.exec(String(params.file))?.[1];
  if (!kind) return new Response('Not found', { status: 404, headers });
  try {
    const found = await env.PACKS.get(String(params.file));
    if (!found) return new Response('Not found', { status: 404, headers });
    headers.set('Content-Type', TYPES[kind]);
    headers.set('Content-Length', String(found.size));
    headers.set('ETag', found.httpEtag);
    return new Response(found.body as unknown as BodyInit, { headers });
  } catch (err) {
    console.error('packs: bucket not read:', err instanceof Error ? err.message : 'unknown error');
    return new Response('Not available', { status: 503, headers });
  }
};
