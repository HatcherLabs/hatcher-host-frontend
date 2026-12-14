import { expect, it } from 'vitest';
import { adminPaymentReference } from '../lib/admin-payment-reference';

const lookup = (paymentToken: string, txSignature: string) =>
  adminPaymentReference({ id: 'local-id', paymentToken, txSignature });

it('only sends valid Solana signatures to Solscan', () => {
  const sig = '1'.repeat(64);
  expect(lookup('hatch', sig).href).toBe('https://solscan.io/tx/' + sig);
  expect(lookup('sol', '1'.repeat(67)).href).toBeUndefined();
  for (const token of ['unknown', 'credits', 'app_store', 'google_play', 'cryptnow-sol', 'stripe'])
    expect(lookup(token, sig).href).toBeUndefined();
});

it('resolves Checkout sessions and Incentiv proofs through internal payment IDs', () => {
  expect(lookup('stripe', 'stripe-cs_live_abc').href).toMatch(/\/admin\/payments\/local-id\/provider$/);
  expect(lookup('usdc', 'incentiv:proof').href).toMatch(/\/admin\/payments\/local-id\/provider$/);
});

it('links Stripe failures to payment or invoice details', () => {
  expect(lookup('stripe', 'stripe-pi-failed-pi_123').href).toBe('https://dashboard.stripe.com/payments/pi_123');
  expect(lookup('stripe', 'stripe-inv-failed-in_123').href).toBe('https://dashboard.stripe.com/invoices/in_123');
});
