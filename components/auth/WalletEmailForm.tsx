'use client';

import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';

export function WalletEmailForm({ onVerified }: { onVerified: () => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const result = sent ? await api.confirmWalletEmail(email, code) : await api.requestWalletEmail(email);
      if (!result.success) { setMessage(result.error || 'Could not verify the email. Please try again.'); return; }
      if (sent) {
        setMessage('Email verified.');
        await onVerified();
      } else {
        setSent(true);
        setMessage('Check your inbox for the eight-digit code.');
      }
    } catch { setMessage('Could not reach Hatcher. Please try again.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="space-y-3 rounded-lg border border-[var(--border-default)] p-4">
    <h3 className="font-semibold">Add a verified email</h3>
    <label className="block">Email address
      <input type="email" autoComplete="email" required readOnly={sent} value={email} onChange={e => setEmail(e.target.value)}
        className="mt-1 block w-full rounded border p-2 text-sm" />
    </label>
    {sent && <label className="block">Verification code
      <input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{8}" required maxLength={8}
        value={code} onChange={e => setCode(e.target.value)} className="mt-1 block w-full rounded border p-2 text-sm" />
    </label>}
    <button className="clay-btn-primary px-4 py-2" disabled={busy}>{sent ? 'Verify email' : 'Send verification code'}</button>
    {sent && <button type="button" className="ml-3 underline" disabled={busy} onClick={() => {
      setSent(false); setCode(''); setMessage('');
    }}>Change email or request a new code</button>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>;
}
