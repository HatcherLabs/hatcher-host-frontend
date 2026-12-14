import { isSignature } from '@solana/kit';
import { API_URL } from './config';

export type PaymentReference = { id: string; paymentToken: string | null; txSignature: string };

const solanaRails = new Set(['sol', 'usdc', 'hatch', 'ansem', 'kausa', 'solana-x402-usdc']);

export function adminPaymentReference({ id, paymentToken, txSignature }: PaymentReference) {
  const raw = txSignature || '';
  const provider = `${API_URL}/admin/payments/${encodeURIComponent(id)}/provider`;
  if (paymentToken === 'stripe') {
    const reference = raw.replace(/^stripe[-_](?:pi-failed-|inv-failed-)?/, '');
    if (/^cs_(live|test)_[a-zA-Z0-9]+$/.test(reference) && /^stripe[-_]/.test(raw))
      return { label: 'Stripe', reference, href: provider };
    if (/^pi_[a-zA-Z0-9]+$/.test(reference))
      return { label: 'Stripe', reference, href: `https://dashboard.stripe.com/payments/${reference}` };
    if (/^in_[a-zA-Z0-9]+$/.test(reference))
      return { label: 'Invoice', reference, href: `https://dashboard.stripe.com/invoices/${reference}` };
    return { label: 'Stripe', reference };
  }
  if (paymentToken === 'usdc' && raw.startsWith('incentiv:'))
    return { label: 'Incentiv', reference: raw.slice('incentiv:'.length), href: provider };
  if (paymentToken === 'app_store')
    return { label: raw.startsWith('app-store-sandbox-') ? 'Apple Sandbox' : 'App Store', reference: raw.replace(/^app-store-(sandbox|production)-/, '') };
  if (paymentToken === 'google_play')
    return { label: 'Google Play', reference: raw.replace(/^google-play:/, '') };
  if (paymentToken?.startsWith('cryptnow-'))
    return { label: 'CryptoNow', reference: raw.replace(/^cryptnow-/, '') };
  if ((!paymentToken || solanaRails.has(paymentToken)) && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(raw) && isSignature(raw))
    return { label: 'Solscan', reference: raw, href: `https://solscan.io/tx/${raw}` };
  return { label: paymentToken === 'credits' ? 'Credits' : 'Reference', reference: raw };
}
