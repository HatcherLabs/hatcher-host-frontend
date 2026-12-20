'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export function CreditPricing() {
  const [current, setCurrent] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    api.adminGetCreditPricing().then(result => {
      if (!active) return;
      if (!result.success) return setNotice(result.error);
      setCurrent(result.data.markupPercent);
      setDraft(String(result.data.markupPercent));
    }).catch(() => { if (active) setNotice('Could not load credit pricing.'); });
    return () => { active = false; };
  }, []);
  const percent = Number(draft);
  const valid = draft !== '' && Number.isInteger(percent) && percent >= 0 && percent <= 100;
  const disabled = busy || !valid || current === null || percent === current;

  async function save() {
    if (disabled || !window.confirm(`Change the platform-wide AI Credit markup from ${current}% to ${percent}%?`)) return;
    setBusy(true);
    try {
      const result = await api.adminSetCreditPricing(percent);
      if (!result.success) return setNotice(result.error);
      setCurrent(result.data.markupPercent);
      setNotice('Saved. Allow up to 30 seconds for prices to refresh.');
    } catch {
      setNotice('Could not save pricing. Refresh to check the current rate.');
    } finally { setBusy(false); }
  }

  return (
    <section className="mb-5 rounded-xl border border-[var(--border-default)] p-4">
      <h3 className="font-semibold">AI Credit pricing</h3>
      <p className="my-2 text-sm text-[var(--text-secondary)]">
        {current === null ? 'Current rate unavailable' : `Current markup ${current}%`} · New usage only. Existing balances stay unchanged.
      </p>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label>Markup (%)
          <input type="number" min={0} max={100} step={1} value={draft} disabled={busy || current === null}
            onChange={event => { setDraft(event.target.value); setNotice(''); }}
            className="ml-2 w-24 rounded-md border border-[var(--border-default)] bg-transparent px-3 py-2" />
        </label>
        <span>{valid ? `${((100 + percent) * 10).toLocaleString()} credits per $1 of provider cost` : 'Enter a whole number from 0 to 100.'}</span>
        <button type="button" className="rounded-md border px-3 py-2 font-semibold disabled:opacity-40" disabled={disabled} onClick={save}>
          {busy ? 'Saving…' : 'Save markup'}
        </button>
      </div>
      <p role="status" className="text-sm">{notice}</p>
    </section>
  );
}
