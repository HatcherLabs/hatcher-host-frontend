/** Pause background work and catch up once when the page becomes visible. */
export function visiblePoll(run: () => void | Promise<unknown>, delay: number, immediate = false) {
  let timer: number | undefined;
  let busy = false;
  async function tick() {
    if (busy || document.hidden) return;
    busy = true;
    try { await run(); } finally { busy = false; }
  }
  function stop() { window.clearInterval(timer); }
  function resume() {
    stop();
    if (document.hidden) return;
    void tick();
    timer = window.setInterval(tick, delay);
  }
  if (immediate) resume();
  else if (!document.hidden) timer = window.setInterval(tick, delay);
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('online', resume);
  return () => {
    stop();
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('online', resume);
  };
}
