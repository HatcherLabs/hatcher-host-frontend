import { test, expect } from '@playwright/test';

test('a wallet user can attach a verified email in security settings', async ({ page }) => {
  const email = 'wallet@example.test';
  let verified = false;
  let sent = false;
  await page.route(/\/auth\/(session|me|providers)(?:\?|$)/, route => {
    const user = { id: 'fixture-wallet', username: 'wallet_owner', email: verified ? email : null,
      emailVerified: verified, tier: 'free', isAdmin: false, needsUsername: false, createdAt: '2026-10-01T00:00:00Z' };
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith('/session') ? { authenticated: true, user } : path.endsWith('/me') ? user : { google: true };
    return route.fulfill({ json: { success: true, data } });
  });
  await page.route('**/auth/wallet-email/*', route => {
    const body = route.request().postDataJSON();
    expect(body.email).toBe(email);
    if (route.request().url().endsWith('/confirm')) {
      expect(sent).toBe(true);
      expect(body.code).toBe('12345678');
      verified = true;
    } else { sent = true; }
    return route.fulfill({ json: { success: true, data: { sent, verified } } });
  });
  await page.goto('/dashboard/settings?tab=security');
  await page.getByLabel('Email address', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Send verification code' }).click();
  await page.getByLabel('Verification code', { exact: true }).fill('12345678');
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Add a verified email' })).toHaveCount(0);
  expect(verified).toBe(true);
});
