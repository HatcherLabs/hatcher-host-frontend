import { expect, test } from '@playwright/test';

for (const width of [390, 1400]) {
  test(`staking retains its server-rendered heading when JS arrives late at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (/hydration failed|react error #418|did not match/i.test(message.text())) errors.push(message.text());
    });

    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let delayed = false;
    await page.route(/\/_next\/static\/chunks\/app\/.*\/staking\/page[^/]*\.js/, async route => {
      delayed = true;
      await gate;
      await route.continue();
    });

    const heading = page.getByRole('heading', { name: 'Hatcher Staking', exact: true });
    try {
      await page.goto('/staking', { waitUntil: 'commit' });
      await expect(heading).toBeVisible();
      await expect.poll(() => delayed).toBe(true);
      await expect(page.locator('main')).toHaveCount(1);
      const original = await heading.elementHandle();
      const hydrated = page.waitForRequest(request => new URL(request.url()).pathname === '/staking/config');
      release();
      await hydrated;
      await expect(heading).toBeVisible();
      expect(await original.evaluate(node => node.isConnected)).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      release();
    }
  });
}

for (const authenticated of [false, true]) {
  test(`staking waits for session before personal data (authenticated=${authenticated})`, async ({ page }) => {
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/auth/session', async route => {
      await gate;
      await route.fulfill({ json: { success: true, data: {
        authenticated, user: authenticated ? { id: 'test', username: 'test', tier: 'free' } : null,
      } } });
    });
    await page.route('**/staking/me', async route => {
      calls++;
      await route.fulfill({ json: { success: false, error: 'Unauthorized' } });
    });
    const config = page.waitForRequest('**/staking/config');
    const session = page.waitForResponse('**/auth/session');
    try {
      await page.goto('/staking', { waitUntil: 'commit' });
      await config;
      expect(calls).toBe(0);
    } finally {
      release();
    }
    await session;
    if (authenticated) await expect.poll(() => calls).toBe(1);
    else await expect(page.getByRole('button', { name: /sign in|log in/i }).first()).toBeVisible();
    expect(calls).toBe(authenticated ? 1 : 0);
  });
}
