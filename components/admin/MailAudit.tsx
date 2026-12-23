'use client';
import { useState } from 'react';
import { api } from '@/lib/api';

export default function MailAudit() {
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<Awaited<ReturnType<typeof api.adminMailAudit>>>();
  async function load() {
    setBusy(true);
    try {
      setData(await api.adminMailAudit(day));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="rounded-xl border border-[var(--border-default)] p-4 bg-[var(--bg-elevated)]"
      onToggle={(e) => {
        if (e.currentTarget.open && !data && !busy) void load();
      }}
    >
      <summary className="cursor-pointer text-sm font-semibold">Agent Mail security</summary>
      <div className="flex items-center gap-3 my-3">
        <label>
          UTC day{' '}
          <input
            type="date"
            disabled={busy}
            value={day}
            onChange={(e) => {
              setDay(e.target.value);
              setData(undefined);
            }}
          />
        </label>
        <button type="button" disabled={!day || busy} onClick={() => void load()}>
          {busy ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      {data?.success === false && <p role="alert">{data.error}</p>}
      {data?.success && (
        <div className="max-h-80 overflow-auto text-xs">
          {data.data.events.length === 0
            ? 'No mail security events for this day.'
            : 'Latest 500 events · UTC'}
          {data.data.events.map((e) => (
            <div className="py-2 border-b border-[var(--border-default)] break-all" key={e.id}>
              <time>{e.at.slice(11, 19)}</time> · <strong>{e.result.reason.replaceAll('_', ' ')}</strong> ·
              Agent {e.agentId} {e.result.reference && ' · ' + e.result.reference}
            </div>
          ))}
        </div>
      )}
    </details>
  );
}
