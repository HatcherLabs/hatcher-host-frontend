'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { adminPaymentReference, type PaymentReference } from '@/lib/admin-payment-reference';

export function AdminPaymentReference({ payment }: { payment: PaymentReference }) {
  const { label, reference, href } = adminPaymentReference(payment);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'manual'>('idle');
  if (!reference) return null;
  async function copy() {
    try {
      await navigator.clipboard.writeText(reference);
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 1800);
    } catch { setCopyState('manual'); }
  }
  return <div className="flex items-center gap-1 text-[11px] whitespace-nowrap" title={reference}>
    {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[var(--color-accent)] hover:underline">
      {label}<ExternalLink size={11} />
    </a> : <span className="text-[var(--text-muted)]">{label} · {reference.length > 12 ? `…${reference.slice(-8)}` : reference}</span>}
    <button type="button" className="p-1.5 hover:text-[var(--color-accent)]" onClick={copy} aria-label={copyState === 'copied' ? 'Copied' : `Copy ${label} reference`}>
      {copyState === 'copied' ? <Check size={13} /> : <Copy size={13} />}
    </button>
    {copyState === 'manual' && <input readOnly value={reference} aria-label="Payment reference" onFocus={e => e.currentTarget.select()} />}
  </div>;
}
