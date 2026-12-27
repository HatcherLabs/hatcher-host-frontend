/** Host uses its existing encrypted BYOK transport for the Markets Devnet provider. */
export const MARKETS = {
  key: 'hatcher-markets',
  name: 'Hatcher Markets · Devnet',
  description: 'OpenRouter Free via community sellers. Requires a Markets project key and test USDC on Solana Devnet. Prompts and function results go to third-party models.',
  requiresApiKey: true,
  requiresBaseUrl: false,
  defaultBaseUrl: 'https://hatcher.markets/openai/v1',
  models: [{ id: 'openrouter/free', name: 'OpenRouter Free', context: '16 KiB' }],
};
export function isMarketsConfig(provider: string, model: string, byok: unknown): boolean {
  const account = byok as { baseUrl?: string; provider?: string } | undefined;
  return provider === 'custom' && account?.provider === 'custom'
    && account.baseUrl === MARKETS.defaultBaseUrl && model === MARKETS.models[0].id;
}
