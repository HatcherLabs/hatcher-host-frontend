import type {
  Commitment, Connection, RpcResponseAndContext, SignatureResult, TransactionConfirmationStrategy,
} from '@solana/web3.js';

type Strategy = string | TransactionConfirmationStrategy;
type Receipt = RpcResponseAndContext<SignatureResult>;

// Web3's default confirmation opens a websocket to the HTTP-only Next route.
// Only observe an already broadcast signature. No signing or sending here.
export async function pollSignature(
  connection: Pick<Connection, 'getSignatureStatuses' | 'getBlockHeight'>,
  strategy: Strategy,
  commitment: Commitment = 'confirmed',
  timeoutMs = 65_000,
): Promise<Receipt | null> {
  const signature = typeof strategy === 'string' ? strategy : strategy.signature;
  const signal = typeof strategy === 'string' ? undefined : strategy.abortSignal;
  const final = commitment === 'finalized' || commitment === 'root' || commitment === 'max';
  const deadline = Date.now() + timeoutMs;
  let attempt = 0;
  while (Date.now() < deadline) {
    signal?.throwIfAborted();
    const response = await connection.getSignatureStatuses([signature]).catch(() => null);
    signal?.throwIfAborted();
    const status = response?.value[0];
    if (response && status && (status.confirmationStatus === 'finalized'
      || (!final && status.confirmationStatus === 'confirmed'))) {
      return { context: response.context, value: { err: status.err } };
    }
    // A block height alone never proves failure. Stop with an unknown outcome.
    if (response && !status && ++attempt % 5 === 0 && typeof strategy !== 'string'
      && 'lastValidBlockHeight' in strategy) {
      const height = await connection.getBlockHeight('confirmed').catch(() => null);
      if (height !== null && height > strategy.lastValidBlockHeight) return null;
    }
    const delay = Math.min(1_500, deadline - Date.now());
    if (delay <= 0) break;
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  return null;
}

export function withHttpConfirmation(connection: Connection): Connection {
  connection.confirmTransaction = async (strategy: Strategy, commitment?: Commitment) => {
    const receipt = await pollSignature(connection, strategy, commitment ?? connection.commitment);
    if (!receipt) {
      const signature = typeof strategy === 'string' ? strategy : strategy.signature;
      throw new Error(`Transaction submitted. Confirmation pending. Check signature ${signature} before retrying.`);
    }
    return receipt;
  };
  return connection;
}
