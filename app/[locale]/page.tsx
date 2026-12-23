import { localizedMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import { ChatIntroduction } from '@/components/chat/ChatIntroduction';
import { ChatEntry } from '@/components/chat/ChatEntry';
export const dynamic = 'force-dynamic';

const pageMetadata: Metadata = {
  title: 'Hatcher — Chat, Agents & Canvas',
  description:
    'Start with a chat, work with your own AI agents, and create images, video and music in Canvas. One Hatcher workspace with shared AI Credits.',
};

export default function HomePage() {
  return <ChatEntry introduction={<ChatIntroduction />} />;
}

export const generateMetadata = localizedMetadata('/', pageMetadata);
