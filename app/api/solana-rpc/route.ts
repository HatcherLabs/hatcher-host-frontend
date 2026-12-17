import { NextRequest, NextResponse } from 'next/server';
import {
  isAllowedSolanaRpcPayload,
  isAuthorizedSolanaRpcProxyRequest,
  isTrustedSolanaRpcSource,
  paidSolanaRpcUrl,
  publicSolanaRpcUrl,
  requiresSolanaRpcProxyAuth,
  shouldUsePaidSolanaRpc,
  solanaRpcMethods,
} from '@/lib/solana-rpc-guards';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 512 * 1024;
const RATE_LIMIT_WINDOW_MS = 60_000;
const READ_RATE_LIMIT_MAX = 120;
const WRITE_RATE_LIMIT_MAX = 20;
const RATE_BUCKET_SWEEP_INTERVAL_MS = 60_000;
const MAX_RATE_BUCKETS = 10_000;

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
let lastRateBucketSweep = 0;

export async function POST(request: NextRequest) {
  const requestOrigins = publicSiteOrigins(request);
  const authorization = request.headers.get('authorization');
  const isTrustedBrowserRequest = isTrustedSolanaRpcSource(
    request.headers.get('origin'),
    request.headers.get('referer'),
    requestOrigins,
  );
  const isAuthorizedProxyRequest = isAuthorizedSolanaRpcProxyRequest(authorization);

  if (!isTrustedBrowserRequest && !isAuthorizedProxyRequest) {
    if (requiresSolanaRpcProxyAuth()) {
      return jsonRpcError(null, -32004, 'Unauthorized', 401);
    }
    return jsonRpcError(null, -32003, 'Forbidden', 403);
  }

  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) {
    return jsonRpcError(null, -32600, 'Request too large', 413);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return jsonRpcError(null, -32700, 'Parse error', 400);
  }

  if (!isAllowedSolanaRpcPayload(payload)) {
    const id = isRpcObject(payload) ? payload.id ?? null : null;
    return jsonRpcError(id, -32601, 'Solana RPC method not allowed', 403);
  }

  const methods = solanaRpcMethods(payload);
  const isWrite = methods.includes('sendTransaction');
  const rateKey = `${clientRateKey(request)}:${isWrite ? 'write' : 'read'}`;
  const rateLimit = isWrite ? WRITE_RATE_LIMIT_MAX : READ_RATE_LIMIT_MAX;
  if (!consumeRateLimit(rateKey, rateLimit)) {
    console.warn('[solana-rpc]', 'local', isWrite ? 'write' : 'read', 429);
    const id = isRpcObject(payload) ? payload.id ?? null : null;
    return jsonRpcError(id, -32005, 'Rate limit exceeded', 429);
  }

  const method = methods.length === 1 ? methods[0] : 'batch';
  const single = isRpcObject(payload);
  const server = shouldUsePaidSolanaRpc(authorization);
  const read = single && !isWrite && method !== 'simulateTransaction';
  const id = rpcErrorId(payload);
  const key = read && body.length < 8192
    ? JSON.stringify([server, method, (payload as { params?: unknown }).params])
    : null;

  // Share only simultaneous reads. Never cache outcomes or combine writes.
  let pending = key ? inFlight.get(key) : undefined;
  if (!pending) {
    const paid = server || (read && body.length < 8192 && !authorization
      && browserReadBudget(method, clientRateKey(request)));
    pending = forward(JSON.stringify(payload), method, paid, read, id);
    if (key && inFlight.size < 256) {
      inFlight.set(key, pending);
      const clear = () => inFlight.delete(key);
      void pending.then(clear, clear);
    }
  }
  const reply = await pending;
  if (key && reply.json) {
    return NextResponse.json({ ...reply.json, id }, {
      status: reply.status, headers: { 'cache-control': 'no-store' },
    });
  }
  return new NextResponse(reply.text, {
    status: reply.status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

type RpcReply = { status: number; text: string; json?: Record<string, unknown> };
const inFlight = new Map<string, Promise<RpcReply>>();

// Explicit opt-in for a bounded set of inexpensive, single mainnet reads.
// Browser origin headers are not credentials. The unrestricted paid path
// still requires the server token. Counters are local to the Next process.
const basicReads = new Set([
  'getAccountInfo', 'getBalance', 'getBlockHeight', 'getFeeForMessage',
  'getLatestBlockhash', 'getMinimumBalanceForRentExemption', 'getSignatureStatuses',
  'getTokenAccountBalance', 'getTokenAccountsByOwner',
]);
let heliusRetryAt = 0;
const mainnet = 'https://api.mainnet-beta.solana.com/';
const alternate = 'https://solana-rpc.publicnode.com/';
let day = -1;
let used = 0;
function browserReadBudget(method: string, ip: string) {
  if (process.env.HATCHER_RPC_BOUNDED_READS !== '1' || !process.env.HELIUS_API_KEY
    || Date.now() < heliusRetryAt || publicSolanaRpcUrl() !== mainnet
    || !basicReads.has(method)) return false;
  const today = Math.floor(Date.now() / 86_400_000);
  if (today !== day) { day = today; used = 0; }
  if (used >= 12000 || !consumeRateLimit('bounded:' + ip, 90)
    || !consumeRateLimit('bounded-global', 300)) return false;
  used++;
  return true;
}

async function forward(body: string, method: string, paid: boolean, read: boolean, id: unknown): Promise<RpcReply> {
  const primary = paid ? paidSolanaRpcUrl() : null;
  const publicUrl = publicSolanaRpcUrl();
  // Never send a signed transaction, simulation, batch or non-mainnet call to another RPC.
  const failover = read && publicUrl === mainnet && process.env.HATCHER_RPC_BOUNDED_READS === '1';
  const sources = [{ url: primary || publicUrl, provider: primary ? 'paid' : 'public' }];
  if (failover && primary && primary !== publicUrl) sources.push({ url: publicUrl, provider: 'public' });
  if (failover && primary !== alternate) sources.push({ url: alternate, provider: 'publicnode' });
  for (const [index, { url, provider }] of sources.entries()) {
    const fallback = index + 1 < sources.length;
    const signal = AbortSignal.timeout(failover ? 4_000 : 12_000);
    try {
      const response = await fetch(url, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body, cache: 'no-store', signal, redirect: 'error',
      });
      const text = await response.text();
      let json: Record<string, unknown> | undefined;
      try {
        const value = JSON.parse(text);
        if (value && typeof value === 'object' && !Array.isArray(value)) json = value;
      } catch { /* Handled below without exposing upstream details. */ }
      const code = (json?.error as { code?: number } | undefined)?.code;
      const message = (json?.error as { message?: unknown } | undefined)?.message;
      const quota = response.status === 429 || code === -32429 || code === 429
        || (typeof message === 'string' && /rate limit|quota|max usage|credits? exhausted/i.test(message));
      const transient = quota || response.status >= 500
        || response.status === 401 || response.status === 403 || response.status === 408
        || code === -32005;
      const invalid = read && (!json || json.id !== id || !('result' in json || 'error' in json));
      if (!response.ok || transient || invalid) {
        console.warn('[solana-rpc]', provider, method, response.status, typeof code === 'number' ? code : '-');
        if (fallback && (transient || invalid)) {
          if (provider === 'paid') heliusRetryAt = Date.now() + (quota ? 300_000 : 30_000);
          continue;
        }
      }
      if (!response.ok || invalid || !text) {
        const status = response.ok ? 502 : response.status;
        return rpcFailure(id, status);
      }
      if (read && !json?.error && (index > 0 || method === 'getSignatureStatuses')) {
        console.info('[solana-rpc]', provider, method, index > 0 ? 'recovered' : 'ok');
      }
      return { status: response.status, text, json };
    } catch {
      console.warn('[solana-rpc]', provider, method, signal.aborted ? 'timeout' : 'transport');
      if (fallback && provider === 'paid') heliusRetryAt = Date.now() + 30_000;
      if (!fallback) return rpcFailure(id, signal.aborted ? 504 : 502);
    }
  }
  return rpcFailure(id, 502);
}

function rpcFailure(id: unknown, status: number): RpcReply {
  const json = { jsonrpc: '2.0', id, error: {
    code: status === 429 ? -32005 : status === 504 ? -32006 : -32007,
    message: status === 429 ? 'RPC provider rate limit exceeded' : 'Solana RPC provider unavailable',
  } };
  return { status, text: JSON.stringify(json), json };
}

function isRpcObject(payload: unknown): payload is { method?: unknown; id?: unknown } {
  return typeof payload === 'object' && payload !== null && !Array.isArray(payload);
}

function rpcErrorId(payload: unknown): unknown {
  return isRpcObject(payload) ? payload.id ?? null : null;
}

function publicSiteOrigins(request: NextRequest): string[] {
  const origins = new Set<string>([request.nextUrl.origin]);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (siteUrl) {
    try {
      origins.add(new URL(siteUrl).origin);
    } catch {
      // Fall back to the request origin below.
    }
  }
  return Array.from(origins);
}

function clientRateKey(request: NextRequest): string {
  const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (
    request.headers.get('cf-connecting-ip')
    || forwardedFor
    || request.headers.get('x-real-ip')
    || 'unknown'
  );
}

function consumeRateLimit(key: string, max: number, now = Date.now()): boolean {
  sweepExpiredRateBuckets(now);
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (existing.count >= max) return false;
  existing.count++;
  return true;
}

function sweepExpiredRateBuckets(now: number): void {
  if (
    rateBuckets.size < MAX_RATE_BUCKETS
    && now - lastRateBucketSweep < RATE_BUCKET_SWEEP_INTERVAL_MS
  ) return;

  for (const [key, bucket] of rateBuckets) {
    if (bucket.resetAt <= now) rateBuckets.delete(key);
  }
  lastRateBucketSweep = now;

  while (rateBuckets.size > MAX_RATE_BUCKETS) {
    const oldestKey = rateBuckets.keys().next().value as string | undefined;
    if (!oldestKey) break;
    rateBuckets.delete(oldestKey);
  }
}

function jsonRpcError(id: unknown, code: number, message: string, status: number) {
  return NextResponse.json(
    { jsonrpc: '2.0', id, error: { code, message } },
    { status, headers: { 'cache-control': 'no-store' } },
  );
}
