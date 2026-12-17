import { afterEach, describe, expect, it, vi } from 'vitest';
import { Connection } from '@solana/web3.js';
import { pollSignature, withHttpConfirmation } from '../lib/solana-http-confirmation';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
const status = (confirmationStatus: 'processed' | 'confirmed' | 'finalized', err: string | null = null) =>
  ({ context: { slot: 1 }, value: [{ slot: 1, confirmations: 1, confirmationStatus, err }] });

describe('HTTP signature observation', () => {
  it('recovers without opening a subscription, signing or broadcasting', async () => {
    vi.useFakeTimers();
    const connection = withHttpConfirmation(new Connection('https://hatcher.host/api/solana-rpc'));
    const ws = vi.spyOn(connection, 'onSignature');
    const send = vi.spyOn(connection, 'sendRawTransaction');
    const lookup = vi.spyOn(connection, 'getSignatureStatuses')
      .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(status('processed'))
      .mockResolvedValueOnce(status('confirmed'));
    const result = connection.confirmTransaction('example', 'confirmed');
    await vi.advanceTimersByTimeAsync(3100);
    expect((await result).value.err).toBeNull();
    expect(lookup).toHaveBeenCalledTimes(3);
    expect(ws).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('preserves finalized errors and waits past confirmed when required', async () => {
    vi.useFakeTimers();
    const lookup = vi.fn().mockResolvedValueOnce(status('confirmed')).mockResolvedValue(status('finalized', 'failed'));
    const result = pollSignature({ getSignatureStatuses: lookup, getBlockHeight: vi.fn() }, 'example', 'finalized');
    await vi.advanceTimersByTimeAsync(1600);
    expect((await result)?.value.err).toBe('failed');
  });

  it('never promotes missing status to a successful receipt', async () => {
    vi.useFakeTimers();
    const lookup = vi.fn().mockResolvedValue({ value: [null] });
    const result = pollSignature({ getSignatureStatuses: lookup, getBlockHeight: vi.fn() }, 'example', 'confirmed', 2000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await result).toBeNull();
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});
