import { expect, test } from '@playwright/test';
import editor from '../../content/editor.json' with { type: 'json' };

test('the editor is there, its files for good and its page never kept', async ({ page, request }) => {
  const res = await request.get('/editor/'), file = /src="(\/editor\/[0-9a-f]{10}\/assets\/[^"]+)"/.exec(await res.text())![1];
  expect([res.status(), res.headers()['cache-control'], res.headers()['x-frame-options'], file.split('/')[2]]).toEqual([200, 'no-store', 'DENY', editor.now.slice(0, 10)]);
  expect((await request.get(file)).headers()['cache-control']).toBe('public, max-age=31536000, immutable');
  await page.goto('/editor/');
  await expect(page).toHaveURL('/login/');
});
