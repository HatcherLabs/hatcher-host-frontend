import type { ChatMsg } from './types';

/** Merge persisted pages by identity, retaining earlier pages during polling. */
export function mergeChatHistory(existing: ChatMsg[], incoming: ChatMsg[]): ChatMsg[] {
  const messages = new Map(existing.map(message => [message.id, message]));
  for (const message of incoming) messages.set(message.id, message);
  return [...messages.values()].sort((a, b) =>
    (a.timestamp?.getTime() ?? 0) - (b.timestamp?.getTime() ?? 0)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

// Stream handlers update the last item until the turn completes. A callback
// delivered mid-turn belongs before that item, in its persisted order.
export function insertLiveMessage(existing: ChatMsg[], message: ChatMsg): ChatMsg[] {
  const tail = existing.at(-1);
  return tail?.streaming ? [...existing.slice(0, -1), message, tail] : [...existing, message];
}
