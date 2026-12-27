import type { R2Bucket } from '@cloudflare/workers-types';

/** As much of a bucket as the site uses: `get` by name. */
export function fakeR2(files: Record<string, string | Uint8Array<ArrayBuffer>>): R2Bucket {
  return {
    get: async (key: string) => {
      if (!Object.hasOwn(files, key)) return null;
      const body = new Response(files[key]).body, size = new Blob([files[key]]).size;
      return { key, size, httpEtag: `"${key}"`, body };
    },
  } as unknown as R2Bucket;
}
