import { Suspense } from 'react';
import { localizedMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import { HatcherWalletModalProvider } from '@/components/providers/HatcherWalletModalProvider';
import { StakingClient } from './StakingClient';

const pageMetadata: Metadata = {
  title: 'Hatcher Staking | Hatcher',
  description: 'Stake HATCHER through Streamflow pools to earn variable HATCHER rewards and platform AI Credits.',
};

export default function StakingPage() {
  return (
    // WorkspaceShell owns the main landmark. Keep the route frame stable
    // while the wallet and staking code hydrate independently.
    <div className="min-h-screen max-w-full overflow-x-hidden bg-[var(--bg-base)] px-0 py-10 text-[var(--text-primary)]">
      <Suspense fallback={<p role="status">Loading staking…</p>}>
        <HatcherWalletModalProvider
          description="Choose a wallet that can sign messages and staking transactions."
          eyebrow="Hatcher staking"
        >
          <StakingClient />
        </HatcherWalletModalProvider>
      </Suspense>
    </div>
  );
}

export const generateMetadata = localizedMetadata('/staking', pageMetadata);
