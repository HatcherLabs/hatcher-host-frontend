import { MarketingShell } from '@/components/marketing/v3/MarketingShell';
import { localizedMetadata } from '@/lib/seo';
import Catalog from './Catalog';

export const generateMetadata = localizedMetadata('/opensource', {
  title: 'Open source developer tools | Hatcher Labs',
  description: 'Simulate agent failures with Hatcher Chaos. Explore agent handoffs, 15 skills, self-hosted CI and local memory. Find a first issue by language and difficulty.',
});

export default function OpenSource() {
  return <MarketingShell contentLanguage="en"><Catalog /></MarketingShell>;
}
