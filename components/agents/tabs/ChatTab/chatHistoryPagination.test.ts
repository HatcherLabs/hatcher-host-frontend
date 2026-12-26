import { describe, it, expect } from 'vitest';
import { insertLiveMessage, mergeChatHistory } from './chatHistoryPagination';
import type { ChatMsg } from './types';
const msg = (id: string, content = id): ChatMsg => ({ id, role: 'user', content, timestamp: new Date(({ old: 1, recent: 2, new: 3 } as Record<string, number>)[id] ?? 1) });
describe('chat history page reconciliation', () => {
  it('keeps earlier pages when the latest page is polled', () => {
    expect(mergeChatHistory([msg('old'), msg('recent')], [msg('recent'), msg('new')]).map(m => m.id)).toEqual(['old', 'recent', 'new']);
  });
  it('deduplicates by persisted identity, not identical message text', () => {
    expect(mergeChatHistory([msg('one', 'yes')], [msg('one', 'yes'), msg('two', 'yes')])).toHaveLength(2);
  });
  it('updates metadata without replacing earlier history', () => {
    expect(mergeChatHistory([msg('old'), msg('recent')], [{ ...msg('recent'), usage: { credits: 1, inputTokens: 2, outputTokens: 3 } }])[1].usage?.credits).toBe(1);
  });
});

it('keeps the active stream last when files arrive during a turn', () => {
  const stream: ChatMsg = { ...msg('stream'), role: 'assistant', streaming: true };
  const first = insertLiveMessage([msg('question'), stream], msg('file1'));
  const next = insertLiveMessage(first, msg('file2'));
  expect(next.map(m => m.id)).toEqual(['question', 'file1', 'file2', 'stream']);
  expect(next.at(-1)).toBe(stream);
  expect(insertLiveMessage([msg('old')], msg('new')).at(-1)?.id).toBe('new');
});
