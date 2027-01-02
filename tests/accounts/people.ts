import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';

/** A name nobody else has, as all tests share one database. */
export const someone = (name = 'Mira') => `${name} ${randomUUID().slice(0, 8)}`;

/** From a page with the login buttons through the stand-in, and back. */
export async function continueWith(page: Page, provider: 'Google' | 'Discord', name: string): Promise<void> {
  await page.getByRole('link', { name: `Continue with ${provider}` }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Continue' }).click();
}

export async function logIn(page: Page, name: string, to = 'editor'): Promise<void> {
  await page.goto(`/login/?to=${to}`);
  await continueWith(page, 'Google', name);
  await expect(page).toHaveURL(to === 'editor' ? /\/editor\/$/ : to === 'account' ? /\/account\/$/ : /\/login\/done\/$/);
}

/** What the browser keeps for the app, as the app keeps it. */
export const keep = (page: Page, keys: string[]) => page.evaluate((all) => new Promise<void>((done, failed) => {
  const open = indexedDB.open('map-maker', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('kv');
  open.onerror = () => failed(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('kv', 'readwrite');
    for (const k of all) tx.objectStore('kv').put(new Uint8Array([1]), k);
    tx.oncomplete = () => { open.result.close(); done(); };
  };
}), keys);
export const kept = (page: Page) => page.evaluate(() => new Promise<string[]>((done, failed) => {
  const open = indexedDB.open('map-maker', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('kv');
  open.onerror = () => failed(open.error);
  open.onsuccess = () => {
    const all = open.result.transaction('kv').objectStore('kv').getAllKeys();
    all.onsuccess = () => { open.result.close(); done(all.result as string[]); };
  };
}));
export const myId = async (page: Page) => ((await (await page.request.get('/api/my/account')).json()) as { id: string }).id;
