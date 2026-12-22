'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { toCanvas } from 'qrcode';
import { useAuth } from '@/lib/auth-context';
import { req } from '@/lib/api/core';
import styles from './verification.module.css';

type Stage = 'start' | 'email' | 'pair' | 'verify' | 'verified';
type State = { stage: Stage; secret?: string; remaining?: number };
const prompts = {
  start: ['Protect your admin account', 'Enter your Hatcher password to send a setup code to your verified email.', 'Password'],
  email: ['Check your email', 'Enter the eight-digit setup code within 10 minutes.', 'Email code'],
  pair: ['Add Hatcher to your authenticator', 'Scan the QR code in your authenticator app, then enter its six-digit code to finish setup. Keep a secure backup of your authenticator.', 'Authenticator code'],
  verify: ['Verify admin access', 'Enter the current six-digit code from your authenticator. Access lasts 30 minutes.', 'Authenticator code'],
} as const;

function send(action: string, value?: string) {
  return req<State>('/auth/admin-verification', {
    method: 'POST', cache: 'no-store',
    body: JSON.stringify(action === 'start' ? { action, password: value } : { action, code: value }),
  });
}

function Pairing({ secret }: {secret: string}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) void toCanvas(ref.current, 'otpauth://totp/Hatcher:Admin?issuer=Hatcher&secret=' + secret,
      { width: 200, margin: 4 }).catch(() => undefined);
  }, [secret]);
  return <div className="ph-no-capture ph-mask">
    <canvas aria-label="Authenticator setup QR code" ref={ref} />
    <details><summary>Enter a setup key instead</summary><code>{secret}</code></details>
  </div>;
}

function Challenge({ children }: {children: ReactNode}) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    void send('status').then(res => {
      if (!current) return;
      if (res.success) setState(res.data);
      else setError(res.error);
    });
    return () => { current = false; };
  }, []);
  useEffect(() => {
    if (state?.stage !== 'verified') return;
    const expires = Date.now() + (state.remaining ?? 0) * 1000;
    const expire = () => setState({stage:'verify'});
    const check = () => { if (Date.now() >= expires) expire(); };
    const timer = window.setTimeout(expire, Math.max(0, expires - Date.now()));
    document.addEventListener('visibilitychange', check);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', check); };
  }, [state]);
  if (state?.stage === 'verified') return <>{children}</>;
  const stage = state?.stage;
  const prompt = stage && prompts[stage];
  const password = stage === 'start';
  const digits = stage === 'email' ? 8 : 6;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!stage || busy) return;
    const value = String(new FormData(e.currentTarget).get('proof') ?? '');
    e.currentTarget.reset();
    setBusy(true);
    setError('');
    try {
      const result = await send(stage === 'pair' ? 'verify' : stage, value);
      if (result.success) setState(result.data);
      else setError(result.error || 'Verification failed. Try a new code.');
    } finally { setBusy(false); }
  }
  return <main className={styles.page}>
    <section className={styles.card}>
      <ShieldCheck size={30} aria-hidden />
      <strong>Hatcher Admin</strong>
      {!state && !error && <p role="status">Checking access…</p>}
      {prompt && <form key={stage} onSubmit={submit} className="ph-no-capture">
        <h1>{prompt[0]}</h1>
        <p>{prompt[1]}</p>
        {stage === 'pair' && state?.secret && <Pairing secret={state.secret} />}
        <label>{prompt[2]}
          <input required name="proof" type={password ? 'password' : 'text'}
            autoComplete={password ? 'current-password' : 'one-time-code'}
            maxLength={password ? 512 : digits} inputMode={password ? 'text' : 'numeric'}
            pattern={password ? undefined : '[0-9]{' + digits + '}'} />
        </label>
        <button disabled={busy}>{busy ? 'Checking…' : password ? 'Send setup code' : stage === 'email' ? 'Continue' : 'Verify'}</button>
      </form>}
      {error && <p role="alert">{error}</p>}
      {(error || stage === 'pair' || stage === 'email') && <button className={styles.reset} disabled={busy} onClick={() => location.reload()}>Start again</button>}
    </section>
  </main>;
}

export default function AdminVerification({children}: {children: ReactNode}) {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user?.isAdmin) return <>{children}</>;
  return <Challenge key={user.id}>{children}</Challenge>;
}
