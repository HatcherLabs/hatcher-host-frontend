import Image from 'next/image';

export function DirectoryBadge() {
  return (
    <a
      href="https://aiagentsdirectory.com/agent/hatcher"
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex shrink-0 rounded-md"
    >
      <Image
        src="https://aiagentsdirectory.com/featured-badge.svg?v=2024"
        alt="Hatcher on AI Agents Directory"
        width={144}
        height={36}
        unoptimized
        referrerPolicy="no-referrer"
      />
    </a>
  );
}
