import { expect, it, vi } from 'vitest';
import { visiblePoll } from './visible-poll';

it('pauses and catches up without accumulating timers', async () => {
  vi.useFakeTimers();
  const doc = Object.assign(new EventTarget(), { hidden: true });
  const win = Object.assign(new EventTarget(), { setInterval, clearInterval });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  const run = vi.fn();
  const stop = visiblePoll(run, 100);
  try {
    await vi.advanceTimersByTimeAsync(500);
    expect(run).not.toHaveBeenCalled();
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(100);
    expect(run).toHaveBeenCalledTimes(2);
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(500);
    stop();
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(run).toHaveBeenCalledTimes(2);
  } finally { stop(); vi.unstubAllGlobals(); vi.useRealTimers(); }
});
