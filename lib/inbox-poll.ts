import { watchApprovalBadge } from './approval-badge';

// One visibility-aware timer and one in-flight request per owner and scope.
// Dispose the subscription when the last mounted consumer leaves.
export function sharedInboxPoll<T>(read: (scope?: string) => Promise<T | null>) {
  type Listener = (value: T) => void;
  type Channel = { listeners: Set<Listener>; stop: () => void; last?: T };
  const channels = new Map<string, Channel>();
  return (owner: string, scope: string | undefined, listener: Listener) => {
    const key = JSON.stringify([owner, scope]);
    let channel = channels.get(key);
    if (!channel) {
      const current: Channel = { listeners: new Set(), stop: () => {} };
      channels.set(key, current);
      current.stop = watchApprovalBadge(
        () => read(scope),
        (value) => {
          current.last = value;
          for (const fn of current.listeners) fn(value);
        },
        20000,
      );
      channel = current;
    }
    channel.listeners.add(listener);
    if (channel.last !== undefined) listener(channel.last);
    return () => {
      channel.listeners.delete(listener);
      if (!channel.listeners.size) {
        channel.stop();
        channels.delete(key);
      }
    };
  };
}
