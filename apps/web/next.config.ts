import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The @pm/* packages ship raw TypeScript, so Next has to compile them.
  transpilePackages: ['@pm/shared', '@pm/env', '@pm/api-client'],
};

export default nextConfig;
