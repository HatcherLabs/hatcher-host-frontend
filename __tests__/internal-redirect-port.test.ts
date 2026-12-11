import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import middleware from '../middleware';

// Regression: non-English visitors were redirected to
// https://hatcher.host:3000/<locale>. The locale redirect is derived from the
// request URL, which behind the reverse proxy carries Next's internal listening
// port (3000). The public host:3000 is unreachable, so the Location must be
// rewritten to the bare public origin.
describe('internal redirect port normalization', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('strips the internal :3000 port from locale redirects', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const request = new NextRequest('http://localhost:3000/login', {
      headers: { 'accept-language': 'ro' },
    });

    const response = middleware(request);

    expect(response.status).toBe(307);
    const location = response.headers.get('location');
    expect(location).toBeTruthy();
    expect(location).not.toContain(':3000');
    expect(new URL(location!).origin).toBe('https://hatcher.host');
  });
});