import { MarketingShell } from '@/components/marketing/v3/MarketingShell';
import { localizedMetadata } from '@/lib/seo';
import Catalog from './Catalog';

export const generateMetadata = localizedMetadata('/opensource', {
  title: 'Open source developer tools | Hatcher Labs',
  description: 'Try local agent handoffs, ten portable coding skills and self-hosted CI. Browse the source, run a sample and install what you need.',
});

async function stats(name: string) {
  try {
    const response = await fetch('https://api.github.com/repos/HatcherLabs/' + name, {
      next: { revalidate: 3600 }, signal: AbortSignal.timeout(2400),
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'HatcherLabs-open-source' },
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (data.full_name !== 'HatcherLabs/' + name || !Number.isInteger(data.stargazers_count) || !Number.isInteger(data.forks_count)) return null;
    return { stars: Number(data.stargazers_count), forks: Number(data.forks_count) };
  } catch { return null; }
}

export default async function OpenSource() {
  const metrics = await Promise.all(['hatcher-relay','agent-skills','hatcher-ci'].map(stats));
  return <MarketingShell contentLanguage="en"><Catalog metrics={metrics}/></MarketingShell>;
}
