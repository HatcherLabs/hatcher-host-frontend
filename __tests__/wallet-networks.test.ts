import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('keeps Robinhood alongside the other wallet networks without BOT Chain', () => {
  const wallet = readFileSync('components/agents/tabs/WalletTab.tsx', 'utf8');
  expect(wallet).toContain("const NETWORK_ORDER: AgentPassportNetworkId[] = ['skale', 'solana', 'base', 'cyberia', 'robinhood']");
  expect(wallet).toContain("if (panel === 'robinhood') return 'Robinhood Chain'");
});
