import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NextConfig } from 'next';

// One .env serves the whole repository. Existing environment variables take precedence.
const envFile = resolve(process.cwd(), '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config: NextConfig = {
  poweredByHeader: false,
  // The Docker image needs only the files that the server uses.
  ...(process.env.NEXT_OUTPUT === 'standalone' && {
    output: 'standalone' as const,
    outputFileTracingRoot: resolve(process.cwd(), '../..'),
  }),
  // Keeps `next dev` from writing AGENTS.md into the repository.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Answers from a local language model can take up to 90 seconds.
    proxyTimeout: 100_000,
  },
  turbopack: { root: resolve(process.cwd(), '../..') },
  // The browser only talks to this origin, so session cookies stay first-party.
  // The destination is fixed at build time.
  rewrites: () =>
    Promise.resolve([
      {
        source: '/api/:path*',
        destination: `${process.env.API_INTERNAL_URL ?? 'http://localhost:4000'}/api/:path*`,
      },
    ]),
  headers: () =>
    Promise.resolve([
      {
        source: '/((?!api/).*)',
        headers: [
          // Browsers ignore this on plain http, so local development is unaffected.
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]),
};

export default config;
