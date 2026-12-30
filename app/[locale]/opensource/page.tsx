import { MarketingShell } from '@/components/marketing/v3/MarketingShell';
import { localizedMetadata } from '@/lib/seo';
import Catalog from './Catalog';

export const generateMetadata = localizedMetadata('/opensource', {
  title: 'Open source developer tools | Hatcher Labs',
  description: 'Try agent handoffs, 15 coding skills, self-hosted CI and an assistant with local memory. Find a first issue by language and difficulty.',
});

export default function OpenSource() {
  return <MarketingShell contentLanguage="en"><Catalog /></MarketingShell>;
}
