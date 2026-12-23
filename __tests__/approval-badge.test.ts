import { afterEach, expect, it, vi } from 'vitest';
import { watchApprovalBadge, invalidateApprovalBadge } from '@/lib/approval-badge';
import { alertAgentReply } from '@/lib/browser-alerts';

const prefs = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ api: { getNotificationPreferences: prefs } }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('pauses hidden tabs, refreshes immediately after decisions and cleans up', async () => {
  vi.useFakeTimers();
  const doc = Object.assign(new EventTarget(), { hidden: true });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setInterval, clearInterval }));
  vi.stubGlobal('BroadcastChannel', undefined);
  const read = vi.fn().mockResolvedValueOnce(4).mockResolvedValue(0);
  const update = vi.fn();
  const stop = watchApprovalBadge(read, update);
  await vi.advanceTimersByTimeAsync(120000);
  expect(read).not.toHaveBeenCalled();
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  await Promise.resolve();
  expect(update).toHaveBeenLastCalledWith(4);
  invalidateApprovalBadge();
  await Promise.resolve();
  expect(update).toHaveBeenLastCalledWith(0);
  stop();
  await vi.advanceTimersByTimeAsync(120000);
  expect(read).toHaveBeenCalledTimes(2);
});

it('requires both browser permission and saved consent before alerting in a hidden chat', async () => {
  const calls = vi.fn();
  class TestNotification {
    static permission = 'denied';
    constructor(...args: unknown[]) { calls(...args); }
  }
  vi.stubGlobal('Notification', TestNotification);
  const doc = { hidden: true };
  vi.stubGlobal('document', doc);
  await alertAgentReply();
  expect(prefs).not.toHaveBeenCalled();
  TestNotification.permission = 'granted';
  prefs.mockResolvedValueOnce({ success: true, data: { browserAlerts: false } })
    .mockResolvedValue({ success: true, data: { browserAlerts: true } });
  await alertAgentReply();
  expect(calls).not.toHaveBeenCalled();
  await alertAgentReply();
  doc.hidden = false;
  await alertAgentReply();
  expect(calls).toHaveBeenCalledTimes(1);
});

it('shares reads within a scope while isolating accounts and disposing idle channels',async()=>{
 vi.useFakeTimers();
 vi.stubGlobal('document', Object.assign(new EventTarget(),{hidden:false}));
 vi.stubGlobal('window',Object.assign(new EventTarget(),{setInterval,clearInterval}));
 vi.stubGlobal('BroadcastChannel',undefined);
 const {sharedInboxPoll}=await import('@/lib/inbox-poll');
 const read=vi.fn().mockResolvedValue(1);
 const sub=sharedInboxPoll(read);
 const first=sub('owner','agent',vi.fn());
 const second=sub('owner','agent',vi.fn());
 const other=sub('other','agent',vi.fn());
 expect(read).toHaveBeenCalledTimes(2);
 first();other();
 await vi.advanceTimersByTimeAsync(20000);
 expect(read).toHaveBeenCalledTimes(3);
 second();
 await vi.advanceTimersByTimeAsync(20000);
 expect(read).toHaveBeenCalledTimes(3);
});
