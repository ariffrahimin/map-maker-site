// The art packs the app downloads. The files are in the R2 bucket map-maker-packs, not in this repository.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet } from '../../functions/packs/[file]';
import { fakeR2 } from './fakeR2';

const ZIP = new Uint8Array([80, 75, 3, 4, 0, 255]);
const files = { 'packs.json': '{"format":1,"packs":[]}', 'haunted-valley-1.zip': ZIP, 'haunted-valley-1.webp': 'RIFF', 'notes.txt': 'not for everyone' };
const ask = (file: string, PACKS: unknown = fakeR2(files)) => onRequestGet({ env: { PACKS }, params: { file } } as never);

afterEach(() => vi.restoreAllMocks());

describe('the art packs', () => {
  it.each([
    ['packs.json', 'application/json', 23],
    ['haunted-valley-1.zip', 'application/zip', 6],
    ['haunted-valley-1.webp', 'image/webp', 4],
  ])('%s comes from the bucket, and the app may read it', async (file, type, size) => {
    const res = await ask(file);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe(type);
    expect(res.headers.get('Content-Length')).toBe(String(size));
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect((await res.arrayBuffer()).byteLength).toBe(size);
  });

  it('gives the bytes as they are', async () => {
    expect(new Uint8Array(await (await ask('haunted-valley-1.zip')).arrayBuffer())).toEqual(ZIP);
  });

  it.each(['gone-1.zip', 'notes.txt', '../packs.json', 'HAUNTED.zip', ''])('has nothing at "%s"', async (file) => {
    const res = await ask(file);
    expect([res.status, res.headers.get('Access-Control-Allow-Origin')]).toEqual([404, '*']);
  });

  it.each([
    ['fails', { get: async () => { throw new Error('down'); } }],
    ['is not connected', undefined],
  ])('says so when the bucket %s', async (_how, bucket) => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await onRequestGet({ env: { PACKS: bucket }, params: { file: 'packs.json' } } as never);
    expect([res.status, res.headers.get('Access-Control-Allow-Origin')]).toEqual([503, '*']);
    expect(said).toHaveBeenCalledOnce();
  });

  it('are not in this public repository', () => {
    expect(existsSync(join(__dirname, '../../public/packs'))).toBe(false);
  });
});
