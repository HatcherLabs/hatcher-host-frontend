'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { ShieldCheck } from 'lucide-react';

export default function TrustedContacts({ agentId }: { agentId: string }) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof api.mailContacts>>>();
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [days, setDays] = useState(7);
  const [file, setFile] = useState(false);
  const [confirm, setConfirm] = useState(false);
  async function load(action?: Parameters<typeof api.mailContacts>[1]) {
    if (busy) return;
    setBusy(true);
    try {
      const next = await api.mailContacts(agentId, action);
      setResult(next);
      if (next.success && action?.action === 'grant') {
        setEmail('');
        setFile(false);
        setConfirm(false);
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
      className="rounded-xl border border-[var(--border-default)] p-4 text-sm bg-[var(--bg-surface)]"
    >
      <summary className="cursor-pointer font-semibold">
        <ShieldCheck size={16} className="inline mr-2" />
        Trusted Contacts
      </summary>
      <p className="my-3 text-xs text-[var(--text-secondary)]">
        Allow this agent to send ordinary text to one address without asking each time. This does not
        authorize incoming commands. Sensitive messages still require review or are blocked.
      </p>
      {busy && <p role="status">Updating…</p>}
      {result && !result.success && (
        <p role="alert">{result.error || 'Only the owner can manage permissions.'}</p>
      )}
      {result?.success && (
        <>
          {result.data.items.map((c) => (
            <div
              key={c.address}
              className="flex flex-wrap items-center justify-between gap-2 py-3 border-b border-[var(--border-default)]"
            >
              <div className="min-w-0">
                <strong className="break-all">
                  <bdi>{c.address}</bdi>
                </strong>
                <p className="text-xs">
                  {c.allowTextFile ? 'Text + one TXT' : 'Text only'} ·{' '}
                  {c.source === 'existing' ? 'Existing delivery' : 'Owner approved'} · Expires{' '}
                  {new Date(c.expires).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                className="underline"
                disabled={busy}
                onClick={() => void load({ action: 'revoke', address: c.address })}
              >
                Revoke
              </button>
            </div>
          ))}
          <form
            className="mt-4 flex flex-wrap items-center gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!confirm) {
                setConfirm(true);
                return;
              }
              void load({ action: 'grant', address: email.trim(), days, allowTextFile: file });
            }}
          >
            <input
              type="email"
              aria-label="Trusted email address"
              className="min-w-0 grow rounded-lg border p-2 bg-[var(--bg-elevated)]"
              placeholder="name@example.com"
              value={email}
              required
              maxLength={254}
              disabled={busy}
              onChange={(e) => {
                setConfirm(false);
                setEmail(e.target.value);
              }}
            />
            <select
              aria-label="Permission duration"
              className="rounded-lg border p-2 bg-[var(--bg-elevated)]"
              value={days}
              disabled={busy}
              onChange={(e) => {
                setConfirm(false);
                setDays(Number(e.target.value));
              }}
            >
              {[1, 7, 30, 90].map((n) => (
                <option value={n} key={n}>
                  {n} {n === 1 ? 'day' : 'days'}
                </option>
              ))}
            </select>
            <label className="text-xs">
              <input
                type="checkbox"
                checked={file}
                disabled={busy}
                onChange={(e) => {
                  setConfirm(false);
                  setFile(e.target.checked);
                }}
              />{' '}
              Allow one plain TXT file up to 128 KiB per message
            </label>
            {confirm && (
              <p role="status" className="w-full break-all">
                Allow {file ? 'text and one TXT file' : 'text only'} to <bdi>{email}</bdi> for {days} days?
                This replaces any previous permission.
              </p>
            )}
            <button
              className="rounded-lg px-3 py-2 bg-[var(--accent)] text-[var(--bg-base)] font-semibold"
              type="submit"
              disabled={busy}
            >
              {confirm ? 'Confirm permission' : 'Review permission'}
            </button>
          </form>
        </>
      )}
    </details>
  );
}
