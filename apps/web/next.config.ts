import path from 'node:path';

import bundleAnalyzer from '@next/bundle-analyzer';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The @pm/* packages ship raw TypeScript, so Next has to compile them.
  transpilePackages: ['@pm/shared', '@pm/env', '@pm/api-client'],
  // Dev only: the Next.js indicator defaults to bottom-left, on top of the
  // rail's account avatar; the TanStack Query devtools button is bottom-right.
  devIndicators: { position: 'top-right' },
  // The production Docker image runs .next/standalone (server.js plus only the
  // files it imports). Traced from the repo root, so the @pm/* workspace
  // packages are included; from apps/web alone they'd be missing. Not on
  // Windows: copying the trace makes symlinks, which Windows refuses without
  // Developer Mode, and only the Linux image needs it.
  output: process.platform === 'win32' ? undefined : 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
};

// `pnpm --filter @pm/web analyze` (or ANALYZE=true with any build): a
// production build that also writes treemaps to .next/analyze/ and opens
// them, except in CI. The script is plain `next build`, recognised by its
// npm script name, so it works in every shell. Off otherwise.
const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true' || process.env.npm_lifecycle_event === 'analyze',
  openAnalyzer: process.env.CI !== 'true',
});

export default withBundleAnalyzer(nextConfig);
