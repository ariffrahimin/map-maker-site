import type { KVNamespace } from '@cloudflare/workers-types';

interface Entry {
  value: string;
  /** Epoch seconds after which the key no longer exists. */
  expiresAtS?: number;
}

interface PutOptions {
  expiration?: number;
  expirationTtl?: number;
}

/** Minimal in-memory KV that honours expiry against an injectable clock (epoch seconds). */
export class FakeKv {
  readonly map = new Map<string, Entry>();

  constructor(public nowS: () => number = () => Math.floor(Date.now() / 1000)) {}

  async get(key: string): Promise<string | null> {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (entry.expiresAtS !== undefined && entry.expiresAtS <= this.nowS()) {
      this.map.delete(key);
      return null;
    }
    return entry.value;
  }

  async put(key: string, value: string, options: PutOptions = {}): Promise<void> {
    const now = this.nowS();
    let expiresAtS: number | undefined;
    if (options.expiration !== undefined) {
      // Real KV rejects expirations less than 60 s in the future.
      if (options.expiration < now + 60) {
        throw new Error('KV PUT failed: 400 Invalid expiration of ' + options.expiration);
      }
      expiresAtS = options.expiration;
    } else if (options.expirationTtl !== undefined) {
      if (options.expirationTtl < 60) {
        throw new Error('KV PUT failed: 400 Invalid expiration_ttl of ' + options.expirationTtl);
      }
      expiresAtS = now + options.expirationTtl;
    }
    this.map.set(key, { value, expiresAtS });
  }

  async delete(key: string): Promise<void> {
    this.map.delete(key);
  }

  asKv(): KVNamespace {
    return this as unknown as KVNamespace;
  }
}
