import { test, expect } from '@playwright/test';
import en from '../messages/en.json';
import ro from '../messages/ro.json';
import { previewResponse, previewAgent, previewDraft } from './fixtures/simple-experience';

test.beforeEach(async ({ page }) => {
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'api.hatcher.host' || url.port === '3111') {
      await route.fulfill({ json: previewResponse(url.pathname, route.request().method()) });
    } else await route.continue();
  });
  await page.routeWebSocket(/.*/, (socket) => socket.close());
});

test('creation uses suggested settings, keeps editing available, and opens chat after explicit confirmation', async ({ page }) => {
  const writes: { path: string; body: unknown }[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST') writes.push({ path: new URL(r.url()).pathname, body: r.postDataJSON() });
  });
  await page.goto('/create?example=personal');
  await page.getByRole('button', { name: en.chatToHatch.send, exact: true }).click();
  const name = page.getByLabel(en.chatToHatch.labelName, { exact: true });
  await expect(name).toHaveValue(previewDraft.name);
  const advanced = page.locator('details').filter({ has: page.locator('summary', { hasText: en.simpleExperience.advanced }) });
  await expect(advanced).not.toHaveAttribute('open');
  await expect(page.getByText(en.simpleExperience.beforeCreate)).toBeVisible();
  await name.fill('');
  await expect(page.getByRole('button', { name: en.chatToHatch.hatchBtn, exact: true })).toBeDisabled();
  await name.fill('My daily helper');
  await advanced.locator('summary').first().click();
  await expect(page.getByLabel(en.chatToHatch.labelModel, { exact: false }).last()).toBeVisible();
  await advanced.locator('summary').first().click();
  expect(writes.filter((r) => r.path === '/agents')).toHaveLength(0);
  await page.getByRole('button', { name: en.chatToHatch.hatchBtn, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/agent/${previewAgent.id}\\?tab=chat&from=hatch`));
  expect(writes.find((r) => r.path === '/agents')?.body).toMatchObject({
    name: 'My daily helper', framework: previewDraft.framework,
    config: { model: previewDraft.model, personality: previewDraft.personality, systemPrompt: previewDraft.systemPrompt },
  });
  expect(writes.filter((r) => r.path.endsWith('/start'))).toHaveLength(1);
});

test('easy mode has a simple home, editable chat examples and saved Advanced preference', async ({ page }) => {
  const chatWrites: string[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/chat')) chatWrites.push(r.url()); });
  await page.goto(`/dashboard/agent/${previewAgent.id}`);
  await expect(page.getByTestId('simple-agent-overview')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Easy', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('simple-agent-overview').getByRole('button', { name: en.simpleExperience.chat }).click();
  await page.getByRole('button', { name: en.simpleExperience.promptPlan }).click();
  await expect(page.getByTestId('agent-chat-root').locator('textarea')).toHaveValue(en.simpleExperience.promptPlan);
  expect(chatWrites).toEqual([]);
  await page.getByRole('button', { name: 'Advanced', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Advanced', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /(?:Show|Hide) thinking/ })).toBeVisible();
});

test('an advanced tab deep link remains available in easy mode', async ({ page }) => {
  await page.goto(`/dashboard/agent/${previewAgent.id}?tab=config`);
  await expect(page.getByRole('button', { name: 'Easy', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/tab=config/);
  await expect(page.getByRole('button', { name: 'Config', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'General Identity and positioning' })).toBeVisible();
});

test('switching back to Easy updates the URL and keeps chat open after reload', async ({ page }) => {
  await page.goto(`/dashboard/agent/${previewAgent.id}?tab=config`);
  await page.getByRole('button', { name: 'Advanced', exact: true }).click();
  await page.getByRole('button', { name: 'Easy', exact: true }).click();
  await expect(page).toHaveURL(/tab=chat/);
  await page.reload();
  await expect(page.getByTestId('agent-chat-root')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Easy', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('legacy creation links reach chat and Romanian suggestions stay translated', async ({ page }) => {
  await page.goto(`/ro/dashboard/agent/${previewAgent.id}?from=hatch`);
  await expect(page).toHaveURL(/tab=chat/);
  await expect(page.getByRole('button', { name: ro.simpleExperience.promptEmail })).toBeVisible();
});

test('pricing explains usage and keeps technical specifications expandable', async ({ page }) => {
  await page.goto('/pricing');
  await expect(page.getByRole('heading', { name: en.simpleExperience.costTitle })).toBeVisible();
  const details = page.locator('details').filter({ has: page.locator('summary', { hasText: en.simpleExperience.technicalDetails }) });
  await expect(details).toHaveCount(4);
  await expect(details.first()).not.toHaveAttribute('open');
  await details.first().locator('summary').click();
  await expect(details.first()).toHaveAttribute('open');
});

test('account billing retains the balance and explains plan versus usage', async ({ page }) => {
  await page.goto('/dashboard/billing');
  await expect(page.getByRole('heading', { name: en.simpleExperience.costTitle })).toBeVisible();
  await expect(page.getByText('500', { exact: true }).first()).toBeVisible();
});

test('the mobile Romanian dashboard offers chat without a blocking tour', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/ro/dashboard/agent/${previewAgent.id}`);
  await page.getByTestId('simple-agent-overview').getByRole('button', { name: ro.simpleExperience.chat }).click();
  await page.getByRole('button', { name: ro.simpleExperience.promptEmail }).click();
  await expect(page.getByTestId('agent-chat-root').locator('textarea')).toHaveValue(ro.simpleExperience.promptEmail);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the agent list keeps search usable and extra filters closed initially', async ({ page }) => {
  await page.goto('/dashboard/agents');
  const search = page.getByPlaceholder(en.dashboard.agents.searchPlaceholder);
  await expect(search).toBeVisible();
  expect((await search.locator('..').boundingBox())!.height).toBeGreaterThanOrEqual(36);
  const filters = page.locator('details').filter({ has: page.locator('summary', { hasText: en.simpleExperience.filters }) });
  await expect(filters).not.toHaveAttribute('open');
  await search.fill('no-such-agent');
  await expect(page.locator('article').filter({ hasText: previewAgent.name })).toHaveCount(0);
  await search.fill('Daily');
  await expect(page.locator('article').filter({ hasText: previewAgent.name })).toHaveCount(1);
  await filters.locator('summary').click();
  await expect(page.getByLabel('Framework filter')).toBeVisible();
});

test('wallet and providers are separate and legacy links open the correct surface', async ({ page }) => {
  const agent = `/dashboard/agent/${previewAgent.id}`;
  const requests: string[] = [];
  page.on('request', req => requests.push(new URL(req.url()).pathname));
  await page.route('**/agents/*/wallets', route => route.fulfill({ json: {
    success: true, data: {
      networks: [{
        id: 'robinhood', label: 'Robinhood Chain', address: '0x0000000000000000000000000000000000000001',
        status: 'wallet-ready', chainType: 'evm', chainId: '4663', tokenBalances: [],
        nativeBalance: { symbol: 'ETH', formatted: '1.23', raw: '1230000000000000000', decimals: 18 },
      }],
      runtime: { transactionNetworks: [], notes: [] },
    },
  } }));
  await page.goto(agent + '?tab=robinhood');
  await expect(page.getByRole('heading', { name: 'Robinhood Chain wallet' })).toBeVisible();
  await expect(page.getByText(/1\.23/).first()).toBeVisible();
  await expect(page.getByText(/BOT Chain|Equifold|Launch token/i)).toHaveCount(0);
  await page.getByRole('button', { name: 'Providers', exact: true }).first().click();
  await expect(page.getByText('Provider integrations')).toBeVisible();
  await expect(page.locator('select option[value="virtuals"]')).toHaveCount(0);
  for (const id of ['metaplex', 'xona', 'mpp32']) {
    await expect(page.locator(`select option[value="${id}"]`)).toHaveCount(1);
  }
  await page.goto(agent + '?tab=wallet&walletSection=providers&walletProvider=mpp32');
  await expect(page.locator('select:has(option[value="mpp32"])')).toHaveValue('mpp32');
  await page.getByRole('button', { name: 'Wallet', exact: true }).first().click();
  await expect(page.getByText('Managed wallets')).toBeVisible();
  expect(requests.filter(path => /\/(robinhood|virtuals)(\/|$)/.test(path))).toEqual([]);
});

test('scroll agent history with the wheel and arrow keys without losing the reading position', async ({ page }) => {
  const messages = Array.from({ length: 64 }, (_, i) => ({
    id: String(i), role: i % 2 ? 'assistant' : 'user', ts: 1797900000000 + i * 60000,
    content: `Planning note ${i + 1} — Review the project milestones for this week.`,
  }));
  await page.route('**/chat/history**', route =>
    route.fulfill({ json: { success: true, data: { messages, nextCursor: null } } }));
  await page.goto(`/dashboard/agent/${previewAgent.id}?tab=chat`);
  const history = page.getByTestId('agent-chat-messages');
  const input = page.getByTestId('agent-chat-root').locator('textarea');
  const top = () => history.evaluate(el => el.scrollTop);
  const gap = () => history.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop);
  await expect(history.getByText(/Planning note 64/)).toBeVisible({ timeout: 30000 });
  await expect.poll(top).toBeGreaterThan(300);
  await expect.poll(gap).toBeLessThan(2);
  const pageTop = await page.evaluate(() => window.scrollY);
  await history.hover();
  await page.mouse.wheel(0, -110);
  await expect.poll(gap).toBeGreaterThan(90);
  const note = history.getByText(/Planning note 63/);
  const position = () => note.evaluate(el => el.getBoundingClientRect().top);
  const reading = await position();
  messages.push({ id: '64', role: 'assistant', ts: 1797903840000, content: 'Updated schedule' });
  await expect(history.getByText('Updated schedule')).toBeAttached({ timeout: 15000 });
  expect(Math.abs(await position() - reading)).toBeLessThan(2);

  await page.mouse.wheel(0, 800);
  await expect.poll(gap).toBeLessThan(2);
  await history.focus();
  await expect(history).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect.poll(gap).toBeGreaterThan(30);
  await page.keyboard.press('ArrowDown');
  await expect.poll(gap).toBeLessThan(2);

  await input.focus();
  await input.press('ArrowUp');
  await expect.poll(gap).toBeGreaterThan(20);
  await input.press('ArrowDown');
  await expect.poll(gap).toBeLessThan(2);
  expect(await page.evaluate(() => window.scrollY)).toBe(pageTop);
  await input.fill('First line\nSecond line');
  await input.press('ArrowUp');
  expect(await input.evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBeLessThanOrEqual(10);
  await expect.poll(gap).toBeLessThan(2);
});

test('scroll agent threads independently of messages and sidebar navigation', async ({ page }) => {
  const sessions = Array.from({ length: 42 }, (_, i) => ({
    id: 'thread-' + i, title: 'Conversation ' + (i + 1), current: i === 0, messageCount: 6,
  }));
  await page.route('**/chat/sessions', route =>
    route.fulfill({ json: { success: true, data: { sessions } } }));
  await page.goto(`/dashboard/agent/${previewAgent.id}?tab=chat`);
  const first = page.getByTitle('Conversation 1', { exact: true });
  await expect(first).toBeVisible({ timeout: 30000 });
  const header = page.getByRole('button', { name: 'Refresh chat sessions' });
  const headerTop = () => header.evaluate(el => el.getBoundingClientRect().top);
  const initial = await headerTop();
  await first.hover();
  await page.mouse.wheel(0, 320);
  await expect(first).not.toBeInViewport();
  expect(await headerTop()).toBeCloseTo(initial, 0);

  const threads = page.getByRole('region', { name: 'Chats', exact: true });
  await page.getByRole('button', { name: 'Start new chat', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(threads).toBeFocused();
  const top = () => threads.evaluate(el => el.scrollTop);
  const scrolled = await top();
  await page.keyboard.press('ArrowDown');
  await expect.poll(top).toBeGreaterThan(scrolled + 30);
  await page.keyboard.press('ArrowUp');
  await expect.poll(top).toBeLessThan(scrolled + 5);
  await page.keyboard.press('End');
  await expect(page.getByTitle('Conversation 42', { exact: true })).toBeInViewport();
  await page.mouse.wheel(0, -5000);
  await expect(first).toBeInViewport();
  expect(await headerTop()).toBeCloseTo(initial, 0);
});

test('scroll general Chats without moving the search field', async ({ page }) => {
  const conversations = Array.from({ length: 42 }, (_, i) => ({
    id: 'chat-' + i, title: 'Topic ' + (i + 1), updatedAt: new Date().toISOString(), model: 'test/fast',
  }));
  await page.route('**/chat/conversations**', route =>
    route.fulfill({ json: { success: true, data: { conversations } } }));
  await page.goto('/dashboard/chat');
  const sidebar = page.locator('#workspace-sidebar');
  const first = sidebar.getByText('Topic 1', { exact: true });
  await expect(first).toBeVisible({ timeout: 30000 });
  const search = sidebar.getByRole('textbox');
  const position = () => search.evaluate(el => el.getBoundingClientRect().top);
  const initial = await position();
  await first.hover();
  await page.mouse.wheel(0, 340);
  await expect(first).not.toBeInViewport();
  expect(await position()).toBeCloseTo(initial, 0);
  const list = sidebar.getByRole('region', { name: 'Chats', exact: true });
  await sidebar.getByRole('button', { name: 'Archived', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(list).toBeFocused();
  await page.keyboard.press('End');
  await expect(sidebar.getByText('Topic 42', { exact: true })).toBeInViewport();
  await page.keyboard.press('Home');
  await expect(first).toBeInViewport();
});
