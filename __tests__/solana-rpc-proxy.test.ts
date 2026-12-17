import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '../app/api/solana-rpc/route';

const upstream = vi.fn();
function invoke(method: string, id: number, batch = false) {
  const request = { jsonrpc: '2.0', method, params: [], id };
  return POST(new NextRequest('https://hatcher.host/api/solana-rpc', {
    method: 'POST', headers: { origin: 'https://hatcher.host' },
    body: JSON.stringify(batch ? [request] : request),
  }));
}
beforeEach(() => {
  vi.stubGlobal('fetch', upstream);
  vi.stubEnv('NEXT_PUBLIC_SOLANA_RPC', 'https://api.mainnet-beta.solana.com/');
  vi.stubEnv('HELIUS_API_KEY', 'synthetic');
  vi.stubEnv('HATCHER_RPC_BOUNDED_READS', '1');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); upstream.mockReset(); });

describe('Solana RPC proxy', () => {
  it('coalesces reads with independent IDs and does not cache subsequent reads', async () => {
    upstream.mockImplementation(async (_, init) => Response.json({ jsonrpc: '2.0', id: JSON.parse(init.body).id, result: 123 }));
    const responses = await Promise.all([invoke('getBalance', 1), invoke('getBalance', 2)]);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(upstream.mock.calls[0][0]).toContain('helius-rpc.com');
    expect(await Promise.all(responses.map(async r => (await r.json()).id))).toEqual([1, 2]);
    await invoke('getBalance', 3);
    expect(upstream).toHaveBeenCalledTimes(2);
  });
  it('falls back once on a throttled read', async () => {
    upstream.mockResolvedValueOnce(new Response('busy', { status: 429 }))
      .mockResolvedValueOnce(Response.json({ jsonrpc: '2.0', id: 3, result: 11 }));
    expect((await (await invoke('getBlockHeight', 3)).json()).result).toBe(11);
    expect(upstream.mock.calls[1][0]).toBe('https://api.mainnet-beta.solana.com/');
    upstream.mockResolvedValueOnce(new Response('busy', { status: 429 }))
      .mockResolvedValueOnce(Response.json({ jsonrpc: '2.0', id: 5, result: 12 }));
    expect((await (await invoke('getBlockHeight', 5)).json()).result).toBe(12);
    expect(upstream.mock.calls[2][0]).toBe('https://api.mainnet-beta.solana.com/');
    expect(upstream.mock.calls[3][0]).toBe('https://solana-rpc.publicnode.com/');
  });
  it('does not repeat ambiguous writes or forward provider secrets', async () => {
    vi.stubEnv('SOLANA_RPC_PROXY_TOKEN', 'fixture');
    upstream.mockRejectedValue(new Error('synthetic'));
    const request = new NextRequest('https://hatcher.host/api/solana-rpc', {
      method: 'POST', headers: { authorization: 'Bearer fixture' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'sendTransaction', params: ['dummy'] }),
    });
    const response = await POST(request);
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('synthetic');
    expect(upstream).toHaveBeenCalledTimes(1);
  });
  it('does not grant paid access for batches, writes, simulations or disabled budgets', async () => {
    upstream.mockImplementation(async () => Response.json({ jsonrpc: '2.0', id: 1, result: 1 }));
    await invoke('getBalance', 1, true);
    await invoke('simulateTransaction', 2);
    await invoke('sendTransaction', 3);
    vi.stubEnv('HATCHER_RPC_BOUNDED_READS', '0');
    await invoke('getBalance', 4);
    expect(upstream.mock.calls.map(([url]) => url)).toEqual(Array(4).fill('https://api.mainnet-beta.solana.com/'));
  });
});
