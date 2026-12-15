export const SESSION_DAYS = 30;
const COOKIE_NAME = 'mm_session';
const encoder = new TextEncoder();

function hmacKey(key: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Returns null for anything that is not canonical unpadded base64url. */
function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** Builds `<CODE>.<expiresAtMs>.<base64url HMAC-SHA-256>`. */
export async function signSession(code: string, expiresAtMs: number, key: string): Promise<string> {
  const payload = `${code}.${expiresAtMs}`;
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(key, 'sign'), encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(sig))}`;
}

/** Returns the code when the value is genuine and unexpired; null for anything else, never throws. */
export async function verifySession(value: string, key: string, nowMs: number): Promise<string | null> {
  try {
    const parts = value.split('.');
    if (parts.length !== 3) return null;
    const [code, expires, sigText] = parts;
    if (!code || !/^[0-9]{1,16}$/.test(expires)) return null;
    const sig = fromBase64Url(sigText);
    if (!sig) return null;
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(key, 'verify'), sig, encoder.encode(`${code}.${expires}`));
    if (!ok) return null;
    return Number(expires) < nowMs ? null : code;
  } catch {
    return null;
  }
}

export function sessionCookie(value: string): string {
  return `${COOKIE_NAME}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 24 * 60 * 60}`;
}

export function clearSessionCookie(): string {
  return `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}
