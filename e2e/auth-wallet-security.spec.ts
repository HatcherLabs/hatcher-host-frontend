import { expect,test } from '@playwright/test';
import { previewResponse } from './fixtures/simple-experience';

for (const configured of [false,true]) {
  test('wallet security displays actual credential state: ' + configured, async ({page}) => {
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (!['localhost','127.0.0.1','api.hatcher.host'].includes(url.hostname) ||
          (url.hostname !== 'api.hatcher.host' && url.port !== '3001' && !url.pathname.startsWith('/api/hatcher/'))) return route.continue();
      const path = url.pathname.replace(/^\/api\/hatcher/, '');
      const user = { id:'wallet', username:'test_wallet', email:configured ? 'test@example.test' : null,
        hasPassword:configured, googleConnected:configured, emailVerified:configured,
        signInWallet:{ address:'0x'+'11'.repeat(20),provider:'incentiv' }, tier:'free', needsUsername:false };
      if (path === '/auth/wallet-password') return route.fulfill({ status:403, json:{
        success:false,code:'WALLET_SIGNATURE_REQUIRED',error:'Sign in with your wallet again.' } });
      const data = path === '/auth/session' ? { authenticated:true,user } : path === '/auth/me' ? user :
        path === '/auth/providers' ? {google:true} : path === '/auth/incentiv/config' ? {enabled:true} : undefined;
      return route.fulfill({ json: data ? { success:true,data } : previewResponse(path,route.request().method()) });
    });
    await page.goto('/dashboard/settings?tab=security');
    if (configured) {
      await expect(page.getByText('Google is connected to this account.')).toBeVisible();
      await expect(page.getByRole('button',{name:/Connect Google/})).toHaveCount(0);
      await expect(page.getByRole('heading',{name:'Set your first password'})).toHaveCount(0);
    } else {
      await expect(page.getByRole('heading',{name:'Set your first password'})).toBeVisible();
      await expect(page.getByRole('button',{name:'Connect Google (optional)'})).toBeVisible();
      const inputs=page.locator('input[type=password]');
      await expect(inputs).toHaveCount(2);
      await inputs.nth(0).fill('Test-Only-Password1!');
      await inputs.nth(1).fill('Test-Only-Password1!');
      await page.getByRole('button',{name:'Set password',exact:true}).click();
      await expect(page.getByRole('button',{name:'Continue with Incentiv'})).toBeVisible();
    }
  });
}
