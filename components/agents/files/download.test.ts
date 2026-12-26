// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { downloadFile, isBinaryFile } from './download';

vi.mock('@/lib/api/core', () => ({ getToken: () => null }));
vi.mock('@/lib/config', () => ({ API_URL: 'https://api.example.test' }));
const file = { name: 'Arhivă #1.zip', path: '/home/hermes/.hermes/workspace/Arhivă #1.zip' };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('sends the original path with cookies and saves the binary response once', async () => {
  vi.useFakeTimers();
  const bytes = new Blob([new Uint8Array([0x50, 0x4b, 0, 0xff])]);
  const fetcher = vi.fn().mockResolvedValue({
    ok:true, headers: new Headers({'Content-Type':'application/octet-stream'}), blob:async()=>bytes,
  });
  vi.stubGlobal('fetch',fetcher);
  const create = vi.fn(() => 'blob:download');
  const revoke = vi.fn();
  vi.stubGlobal('URL', class extends URL { static createObjectURL = create; static revokeObjectURL = revoke; });
  const click = vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(this: HTMLAnchorElement) {
    expect(this.download).toBe(file.name);
    expect(this.href).toBe('blob:download');
  });
  await downloadFile('agent',file);
  const [url, options] = fetcher.mock.calls[0]!;
  expect(url.pathname).toBe('/agents/agent/container-files/download');
  expect(url.searchParams.get('path')).toBe(file.path);
  expect(options.credentials).toBe('include');
  expect(create).toHaveBeenCalledWith(bytes);
  expect(click).toHaveBeenCalledTimes(1);
  expect(document.querySelector('a')).toBeNull();
  vi.runAllTimers();
  expect(revoke).toHaveBeenCalledWith('blob:download');
});

it('refuses JSON errors and HTML session redirects', async () => {
  for (const ok of [true,false]) {
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok,headers:new Headers({'content-type':ok?'text/html':'application/json'})}));
    await expect(downloadFile('agent',file)).rejects.toThrow('Download failed');
  }
});

it('keeps archive and office bytes out of the editor', () => {
  for (const name of ['file.zip','A.DOCX','data.XLSX','photo.JPG','pkg.tar.gz']) expect(isBinaryFile(name)).toBe(true);
  for (const name of ['README.md','app.py','file.zip.txt']) expect(isBinaryFile(name)).toBe(false);
});
