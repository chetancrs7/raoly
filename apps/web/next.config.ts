import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The @pm/* packages ship raw TypeScript, so Next has to compile them.
  transpilePackages: ['@pm/shared', '@pm/env', '@pm/api-client'],
  // Dev only: the Next.js indicator defaults to bottom-left, on top of the
  // rail's account avatar; the TanStack Query devtools button is bottom-right.
  devIndicators: { position: 'top-right' },
};

export default nextConfig;
