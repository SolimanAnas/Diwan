import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';
import { ENFORCED_POLICY, fullPolicy } from './content-security-policy';

// One .env at the repository root serves every package (see .env.example). The
// package scripts load it (scripts/next-with-env.mjs) before Next.js starts.
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

function getAllowedDevOrigins(): string[] | undefined {
  const appUrl = process.env.APP_URL;
  if (!appUrl) return undefined;
  try {
    const { hostname } = new URL(appUrl);
    return hostname ? [hostname] : undefined;
  } catch {
    return undefined;
  }
}

const securityHeaders = [
  { key: 'Content-Security-Policy', value: ENFORCED_POLICY },
  { key: 'Content-Security-Policy-Report-Only', value: fullPolicy(process.env) },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  // The microphone is only for this origin (recitation and duels); nothing else is used.
  {
    key: 'Permissions-Policy',
    value: 'microphone=(self), camera=(), geolocation=(), payment=(), usb=()',
  },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
];

/** Slugs of the poems shipped with the site (packages/db/seed/corpus). */
function shippedPoemSlugs(): string[] {
  const dir = fileURLToPath(new URL('../../packages/db/seed/corpus', import.meta.url));
  const slugs = new Set<string>();
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
    const { poems } = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')) as {
      poems: { key: string; slug?: string }[];
    };
    // As in the import (packages/db/src/corpus-import.ts), the slug defaults to the key.
    for (const { key, slug } of poems) slugs.add(slug ?? key);
  }
  return [...slugs].sort();
}

const nextConfig: NextConfig = {
  // A separate build directory lets the end-to-end server run beside `pnpm dev`
  // without the two sharing (and corrupting) one Turbopack cache.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  allowedDevOrigins: getAllowedDevOrigins(),
  reactStrictMode: true,
  images: {
    // Next 16 only allows quality 75 unless listed; the illustrated banners need more.
    qualities: [75, 92],
  },
  experimental: {
    // Off: when on, `next dev` appends every request to <distDir>/dev/logs, and in
    // this monorepo layout the file watcher picks those writes up, rebuilds, and
    // reloads open pages, which logs another request: an endless reload loop.
    mcpServer: false,
    // Off as a precaution: an intermittent hot-reload loop was seen after the
    // dev server restarted on a build directory written by another run. If a
    // loop ever appears, `pnpm dev:clean` starts from a clean build directory.
    turbopackFileSystemCacheForDev: false,
  },
  poweredByHeader: false,
  // Workspace packages ship TypeScript source.
  transpilePackages: [
    '@workspace/arabic',
    '@workspace/archive-client',
    '@workspace/brand',
    '@workspace/db',
    '@workspace/duel-engine',
    '@workspace/matching',
    '@workspace/recognition',
  ],
  turbopack: { root: repoRoot },
  // Only the poems shipped with the site are saved in the page cache. Saving any slug would let
  // made-up addresses, and every poem of a reader's own archive, use up the cache's write limit.
  // One rule per poem with a fixed target: rules ignore case, and a pattern would save each casing.
  async rewrites() {
    return {
      beforeFiles: shippedPoemSlugs().map((slug) => ({
        source: `/poems/${slug}`,
        destination: `/poems/saved/${slug}`,
      })),
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [{ source: '/poems/saved/:slug', destination: '/poems/:slug', permanent: false }];
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Saved poem pages live in the server's page cache only. The default header also lets a
      // browser show its own old copy first, which would hide a withdrawal or a new recording.
      {
        source: '/poems/:slug',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
      },
      // Android's Digital Asset Links check (Play Store app): plain JSON, never cached stale.
      {
        source: '/.well-known/assetlinks.json',
        headers: [
          { key: 'Content-Type', value: 'application/json; charset=utf-8' },
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        ],
      },
      // The browser must always check for a new service worker.
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
    ];
  },
};

export default nextConfig;
