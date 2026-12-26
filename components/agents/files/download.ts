import { API_URL } from '@/lib/config';
import { getToken } from '@/lib/api/core';

// Archives and common binary formats must never round-trip through the UTF-8 editor.
export function isBinaryFile(name: string): boolean {
  return /\.(?:zip|tar|gz|tgz|bz2|xz|7z|rar|pdf|docx?|pptx?|xlsx?|od[tps]|png|jpe?g|gif|webp|ico|mp[34]|wav|ogg|opus|m4[av]|aac|flac|mov|webm|bin|sqlite3?|db|wasm|woff2?|ttf)$/i.test(name);
}

export async function downloadFile(agentId: string, file: { path: string; name: string }) {
  const token = getToken();
  const url = new URL(API_URL.replace(/\/$/, '') + '/agents/' + encodeURIComponent(agentId) + '/container-files/download', window.location.origin);
  url.searchParams.set('path', file.path);
  const response = await fetch(url, {
    credentials: 'include',
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    redirect: 'error',
    cache: 'no-store',
  });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('application/octet-stream')) {
    throw new Error('Download failed');
  }
  const link = document.createElement('a');
  const href = URL.createObjectURL(await response.blob());
  try {
    link.href = href;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 60_000);
  }
}
