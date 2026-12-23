const changed = 'hatcher:mcp-inbox-changed';

export function invalidateApprovalBadge() {
  window.dispatchEvent(new Event(changed));
  try {
    const channel = new BroadcastChannel(changed);
    channel.postMessage(null);
    channel.close();
  } catch { /* BroadcastChannel is optional. */ }
}

export function watchApprovalBadge(read: () => Promise<number | null>, update: (value: number) => void) {
  let disposed = false;
  let loading = false;
  let dirty = false;
  let last = -Infinity;
  const refresh = async (force = false) => {
    if (disposed || document.hidden) return;
    if (loading) { dirty ||= force; return; }
    if (!force && Date.now() - last < 1000) return;
    last = Date.now();
    loading = true;
    try {
      const count = await read();
      if (!disposed && !dirty && count !== null) update(count);
    } catch { /* Retain the last known count on transient errors. */ }
    finally {
      loading = false;
      if (dirty) { dirty = false; void refresh(true); }
    }
  };
  const wake = () => { void refresh(); };
  const invalidate = () => { void refresh(true); };
  let channel: BroadcastChannel | undefined;
  try {
    channel = new BroadcastChannel(changed);
    channel.onmessage = invalidate;
  } catch { /* Same-tab updates still work. */ }
  wake();
  const timer = window.setInterval(wake, 60_000);
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  window.addEventListener(changed, invalidate);
  return () => {
    disposed = true;
    channel?.close();
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('focus', wake);
    window.removeEventListener(changed, invalidate);
  };
}
