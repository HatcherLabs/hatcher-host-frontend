// ============================================================
// Next.js Middleware — next-intl locale routing + landing pageview beacon (C13)
// ============================================================
//
// Chain order:
//   1. next-intl middleware — detects/rewrites locale prefix, sets HATCHER_LOCALE cookie
//   2. Beacon logic — fires a fire-and-forget POST /analytics/pageview to the API
//      for every navigation to a public landing page.
//
// Beacon design choices (preserved from original):
//   - Runs only on a curated allowlist of public routes. The check is done on the
//     LOCALE-STRIPPED pathname so /zh/pricing, /de/pricing etc. all match /pricing.
//   - `keepalive: true` so the request survives the page-transition boundary.
//   - `.catch(() => {})` — beacon failures never delay or break page load.
//   - Forwards `x-forwarded-for` + `cf-connecting-ip` headers so the API can hash
//     the visitor's IP (not the Next.js server's IP) into the HyperLogLog bucket.
// ============================================================

import createMiddleware from 'next-intl/middleware';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { defaultLocale, locales } from './i18n/config';
import { HATCHER_LOCALE_HEADER, resolveLocaleFromPathAndCookie } from './i18n/localeHeader';
import { buildCsp, isAgentDesktopRoute } from './lib/csp';
import { buildSensitiveAuthTokenRedirectUrl } from './lib/reset-password-token-url';
import {
  ANALYTICS_CONSENT_COOKIE,
  shouldSendAnalyticsBeacon,
} from './lib/analytics-consent';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const PUBLIC_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL
  || (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : 'https://hatcher.host');

// next-intl middleware instance — runs first to handle locale detection/rewrites.
const intlMiddleware = createMiddleware(routing);

// Paths that live at app root and are NOT under [locale] — they must bypass the
// intl middleware entirely, otherwise next-intl rewrites /privacy → /en/privacy
// which produces a 404 (there is no [locale]/privacy route).
// Keep this in sync with the folders kept at app/ root (not moved under [locale]).
const NON_LOCALE_PREFIXES = [
  '/admin',
  '/privacy',
  '/terms',
  '/impressum',
  '/cookies',
  '/og',
  '/skill',
  '/embed',
  '/demo',
  '/mobile-security',
  '/incentiv',
  '/incentiv-preview',
  '/.well-known',
];

function isNonLocalePath(pathname: string): boolean {
  return NON_LOCALE_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + '/'),
  );
}

// Regex matching any supported locale prefix at the start of the pathname.
// Derived from locales in i18n/config.ts at compile time.
const LOCALE_PREFIX_REGEX = new RegExp(`^/(${locales.join('|')})(/.*|$)`);

function stripLocalePrefix(pathname: string): string {
  const match = pathname.match(LOCALE_PREFIX_REGEX);
  if (!match) return pathname;
  // match[2] is the remainder after the locale segment, or empty string for bare /zh
  return match[2] || '/';
}

// Only these exact prefixes fire the beacon. Everything else passes through
// untouched. The root path `/` is handled separately (most common landing entry).
const PUBLIC_PREFIXES = [
  '/frameworks',
  '/token',
  '/pricing',
  '/roadmap',
  '/docs',
  '/features',
  '/blog',
  '/changelog',
  '/help',
  '/security',
  '/impressum',
  '/privacy',
  '/terms',
  '/cookies',
  '/status',
  '/shortcuts',
] as const;

function isTrackablePath(pathname: string): boolean {
  if (pathname === '/') return true;
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

export default function middleware(req: NextRequest): NextResponse {
  const { pathname } = req.nextUrl;
  // Consolidate the public www duplicate without affecting local/preview hosts.
  const requestHostname = (req.headers.get('host') || req.nextUrl.host).split(':')[0].toLowerCase();
  if (requestHostname === 'www.hatcher.host') {
    const target = new URL(`${req.nextUrl.pathname}${req.nextUrl.search}`, 'https://hatcher.host');
    return NextResponse.redirect(target, 308);
  }
  const nonce = createNonce();
  const unprefixedPathname = stripLocalePrefix(pathname);
  if (/^\/(?:explore|traders|agent|embed\/agent|dashboard\/hosting)(?:\/|$)/.test(unprefixedPathname)) {
    return new NextResponse('Not found', { status: 404, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
  }
  const privateRoute = ['/dashboard', '/settings', '/admin', '/chat', '/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/oauth', '/embed', '/mobile-security', '/incentiv-preview'].some(
    (path) => unprefixedPathname === path || unprefixedPathname.startsWith(`${path}/`),
  );
  const isEmbedRoute = unprefixedPathname.startsWith('/embed');
  const isQwertiWidgetRoute = unprefixedPathname === '/';
  // Desktop route: the Browser app iframes arbitrary https sites, so only
  // this exact page gets the relaxed frame-src (see lib/csp.ts).
  const isDesktopRoute = isAgentDesktopRoute(unprefixedPathname);
  const requestHeaders = withCspRequestHeaders(
    req,
    nonce,
    isEmbedRoute,
    isQwertiWidgetRoute,
    isDesktopRoute,
  );
  requestHeaders.set(
    HATCHER_LOCALE_HEADER,
    isNonLocalePath(pathname)
      ? defaultLocale
      : resolveLocaleFromPathAndCookie(pathname, req.cookies.get('HATCHER_LOCALE')?.value),
  );
  const authTokenRedirect = buildSensitiveAuthTokenRedirectUrl(
    req.nextUrl,
    (candidate) => {
      const unprefixed = stripLocalePrefix(candidate);
      return unprefixed === '/reset-password' || unprefixed === '/verify-email';
    },
  );

  if (authTokenRedirect) {
    const response = NextResponse.redirect(authTokenRedirect, 303);
    response.headers.set('Cache-Control', 'no-store');
    return withSecurityHeaders(response, nonce, isEmbedRoute, isQwertiWidgetRoute, isDesktopRoute);
  }

  // Non-locale paths (admin, legal pages, og, skill) bypass the intl middleware.
  // They live at app/ root (not under [locale]) so next-intl must not rewrite them.
  if (isNonLocalePath(pathname)) {
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    if (privateRoute) response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return withSecurityHeaders(
      response,
      nonce,
      isEmbedRoute,
      isQwertiWidgetRoute,
      isDesktopRoute,
    );
  }

  const defaultLocaleRedirect = redirectDefaultLocalePath(req);
  if (defaultLocaleRedirect) {
    return withSecurityHeaders(
      defaultLocaleRedirect,
      nonce,
      isEmbedRoute,
      isQwertiWidgetRoute,
      isDesktopRoute,
    );
  }

  // Step 1: Run next-intl first so it can handle locale detection/rewrites/redirects
  // and set the HATCHER_LOCALE cookie.
  const response = intlMiddleware(req);
  if (privateRoute) response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  applyRequestHeaderOverrides(response, requestHeaders);
  normalizeInternalRedirect(response);

  // Step 2: Beacon logic — operate on the locale-stripped pathname so
  // /zh/pricing, /de/pricing, etc. all match just like /pricing does.
  const unprefixed = stripLocalePrefix(req.nextUrl.pathname);

  const shouldTrack = shouldSendAnalyticsBeacon(
    req.cookies.get(ANALYTICS_CONSENT_COOKIE)?.value,
    req.headers.get('dnt'),
  );
  if (isTrackablePath(unprefixed) && shouldTrack) {
    // Forward visitor IP + referrer so the API can hash them into its
    // HLL unique-visitor bucket. We don't await — fire and forget.
    const ipForward =
      req.headers.get('cf-connecting-ip')
      || req.headers.get('x-forwarded-for')
      || '';
    const referrer = req.headers.get('referer') || undefined;

    // `keepalive` lets the request survive even if the page transition
    // aborts the fetch context. Any failure (network, CORS, 5xx) is
    // swallowed — beacon must never impact page-load UX.
    void fetch(`${API_URL}/analytics/pageview`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(ipForward ? { 'x-forwarded-for': ipForward } : {}),
      },
      body: JSON.stringify({ path: unprefixed, referrer }),
      keepalive: true,
    }).catch(() => {
      /* swallow — beacon failures must never surface */
    });
  }

  return withSecurityHeaders(response, nonce, isEmbedRoute, isQwertiWidgetRoute, isDesktopRoute);
}

function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function withCspRequestHeaders(
  req: NextRequest,
  nonce: string,
  isEmbedRoute: boolean,
  isQwertiWidgetRoute: boolean,
  isDesktopRoute: boolean,
): Headers {
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set(
    'Content-Security-Policy',
    buildCsp(nonce, isEmbedRoute, isQwertiWidgetRoute, isDesktopRoute),
  );
  return requestHeaders;
}

function applyRequestHeaderOverrides(response: NextResponse, requestHeaders: Headers): void {
  const overrideResponse = NextResponse.next({ request: { headers: requestHeaders } });
  overrideResponse.headers.forEach((value, key) => {
    if (key.startsWith('x-middleware-')) {
      response.headers.set(key, value);
    }
  });
}

function withSecurityHeaders(
  response: NextResponse,
  nonce: string,
  isEmbedRoute: boolean,
  isQwertiWidgetRoute: boolean,
  isDesktopRoute: boolean,
): NextResponse {
  response.headers.set(
    'Content-Security-Policy',
    buildCsp(nonce, isEmbedRoute, isQwertiWidgetRoute, isDesktopRoute),
  );
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');

  if (!isEmbedRoute) {
    // Framing policy (owner-approved, 2026-07-30): SAMEORIGIN, not DENY —
    // only hatcher.host pages may frame hatcher.host pages; external framing
    // stays fully blocked. This unblocks the agent desktop's same-origin
    // windows (Settings iframe, Browser navigating our own site, Preview).
    // CSP's `frame-ancestors 'self'` (lib/csp.ts) is the modern equivalent;
    // X-Frame-Options covers legacy user agents. /embed/* keeps its
    // deliberate frame-ancestors * / no-XFO exception.
    response.headers.set('X-Frame-Options', 'SAMEORIGIN');
    response.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    response.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
    response.headers.set('X-Permitted-Cross-Domain-Policies', 'none');
  }

  hardenLocaleCookie(response);
  return response;
}

function hardenLocaleCookie(response: NextResponse): void {
  const raw = response.headers.get('set-cookie');
  if (!raw || !raw.startsWith('HATCHER_LOCALE=') || /;\s*HttpOnly/i.test(raw)) return;
  response.headers.set('set-cookie', `${raw}; HttpOnly`);
}

function redirectDefaultLocalePath(req: NextRequest): NextResponse | null {
  const { pathname, search } = req.nextUrl;
  const prefix = `/${defaultLocale}`;
  if (pathname !== prefix && !pathname.startsWith(`${prefix}/`)) return null;

  const target = new URL(`${stripLocalePrefix(pathname)}${search}`, PUBLIC_SITE_URL);
  target.searchParams.delete('_locale');
  // This redirect changes a preference cookie, so browsers must visit it again
  // after another language is selected instead of reusing a permanent redirect.
  const response = NextResponse.redirect(target, 307);
  response.headers.set('Cache-Control', 'private, no-store');
  response.cookies.set('HATCHER_LOCALE', defaultLocale, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  });
  return response;
}

function normalizeInternalRedirect(response: NextResponse): void {
  if (process.env.NODE_ENV !== 'production') return;

  const location = response.headers.get('location');
  if (!location) return;

  const target = new URL(location, PUBLIC_SITE_URL);
  if (target.port !== '3000') return;

  const publicUrl = new URL(PUBLIC_SITE_URL);
  target.protocol = publicUrl.protocol;
  target.host = publicUrl.host;
  // Assigning `host` preserves any port already on the URL, so Next's
  // internal listening port (3000) survives and leaks into the public
  // Location header — browsers then try the unreachable host:3000 origin.
  // Clear the port explicitly to match the public origin.
  target.port = publicUrl.port;
  response.headers.set('location', target.toString());
}

// Route matcher — Next.js runs this middleware ONLY for paths that match.
// Excludes: API routes, _next static/image, _vercel, and any path with a
// file extension (covers /*.png, /*.svg, /*.css, /*.js, etc.).
// next-intl requires a broad matcher; the beacon allowlist handles further
// filtering internally via isTrackablePath().
export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
