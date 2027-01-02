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

/** `at`: when each file was uploaded. */
export type FakeBucket = R2Bucket & { files: Map<string, Uint8Array>; at: Map<string, number> };

/** A bucket that can be written to. Like the real one it refuses bytes that don't have the SHA-256 they are said to have. */
export function fakeBucket(): FakeBucket {
  const files = new Map<string, Uint8Array>(), at = new Map<string, number>();
  const bytesOf = async (v: unknown) => (v instanceof Uint8Array ? v.slice() : new Uint8Array(await new Response(v as BodyInit).arrayBuffer()));
  return {
    files, at,
    get: async (key: string) => {
      const b = files.get(key);
      return b ? { key, size: b.length, httpEtag: `"${key}"`, body: new Response(b.slice()).body } : null;
    },
    put: async (key: string, value: unknown, options?: { sha256?: string }) => {
      const b = await bytesOf(value);
      if (options?.sha256) {
        const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource))].map((x) => x.toString(16).padStart(2, '0')).join('');
        if (hash !== options.sha256) throw new Error('put: The SHA-256 checksum you specified did not match what we received. (10037)');
      }
      files.set(key, b);
      at.set(key, Date.now());
      return { key, size: b.length };
    },
    delete: async (keys: string | string[]) => { for (const k of [keys].flat()) files.delete(k); },
    list: async ({ prefix = '', limit = 1000, cursor }: { prefix?: string; limit?: number; cursor?: string } = {}) => {
      const all = [...files.keys()].filter((k) => k.startsWith(prefix) && (!cursor || k > cursor)).sort(), some = all.slice(0, limit);
      return { objects: some.map((key) => ({ key, uploaded: new Date(at.get(key) ?? 0) })), truncated: all.length > some.length, cursor: some.at(-1) };
    },
  } as unknown as FakeBucket;
}
