import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

/*
 * The static edition: the library as plain files, for GitHub Pages or any
 * static host. Built from the corpus files at build time; no server, no
 * database. PAGES_BASE_PATH is the path the site is served under
 * ('/Diwan' on GitHub Pages; empty at a domain's root).
 */
const basePath = process.env.PAGES_BASE_PATH ?? '/Diwan';

const nextConfig: NextConfig = {
  output: 'export',
  basePath: basePath || undefined,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  transpilePackages: [
    '@workspace/arabic',
    '@workspace/archive-client',
    '@workspace/brand',
    '@workspace/db',
    '@workspace/duel-engine',
    '@workspace/matching',
  ],
  turbopack: { root: fileURLToPath(new URL('../..', import.meta.url)) },
};

export default nextConfig;
