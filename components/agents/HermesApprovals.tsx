'use client';

import { useEffect, useState } from 'react';
import { req } from '@/lib/api';
import styles from './HermesApprovals.module.css';

export type HermesPrompt = {
  id: string;
  agentId: string;
  agentName: string;
  roomId: string;
  description: string;
  command: string;
  expiresAt: number;
};

const path = '/agents/hermes/approvals';

export function useHermesApprovals(enabled: boolean, agentId?: string, roomId?: string, interval = 4000) {
  const [items, setItems] = useState<HermesPrompt[]>([]);
  const [revision, setRevision] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      const result = await req<{ prompts: HermesPrompt[] }>(path, { cache: 'no-store' }).catch(() => null);
      if (!live) return;
      setUnavailable(!result?.success);
      setItems(result?.success ? result.data.prompts : []);
      timer = setTimeout(poll, interval);
    }
    void poll();
    return () => { live = false; clearTimeout(timer); };
  }, [enabled, interval, revision, agentId, roomId]);
  return {
    prompts: enabled ? items.filter(p => (!agentId || p.agentId === agentId)
      && (!roomId || p.roomId === roomId) && p.expiresAt > Date.now()) : [],
    refresh: () => setRevision(n => n + 1),
    unavailable: enabled && unavailable,
  };
}

export function HermesApprovals({ prompts, refresh, unavailable }: ReturnType<typeof useHermesApprovals>) {
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [answered, setAnswered] = useState<string[]>([]);

  async function decide(id: string, choice: 'once' | 'deny') {
    if (busy) return;
    setBusy(id);
    const result = await req<{ resolved: boolean }>(path + '/' + id, {
      method: 'POST', body: JSON.stringify({ choice }),
    }).catch(() => null);
    setBusy(null);
    setAnswered(previous => [...previous.slice(-24), id]);
    setNotice(result?.success && result.data.resolved
      ? (choice === 'once' ? 'Approved once. Check the chat for the result.' : 'Request rejected.')
      : 'Decision not confirmed. Check the agent conversation before trying again.');
    refresh();
  }

  const visible = prompts.filter(p => !answered.includes(p.id));
  if (!visible.length && !notice && !unavailable) return null;
  return (
    <section className={styles.panel} aria-label="Hermes approvals" aria-live="polite">
      {unavailable && <p>Cannot check live Hermes approvals. <button onClick={refresh} type="button">Retry</button></p>}
      {notice && <p role="status">{notice} <button type="button" onClick={() => setNotice('')}>Dismiss</button></p>}
      {visible.map(p => (
        <article key={p.id}>
          <strong>{p.agentName} needs permission</strong>
          <p>{p.description}</p>
          <pre dir="ltr">{p.command}</pre>
          <p>Review this operation before approving. Permission applies once and expires at {new Date(p.expiresAt).toLocaleTimeString()}.</p>
          <div className={styles.actions}>
            <button type="button" disabled={!!busy} onClick={() => void decide(p.id, 'deny')}>Reject</button>
            <button type="button" disabled={!!busy} onClick={() => void decide(p.id, 'once')}>Approve once</button>
          </div>
        </article>
      ))}
    </section>
  );
}
