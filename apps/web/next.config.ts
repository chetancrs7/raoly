import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // @pm/shared and @pm/env ship raw TypeScript, so Next has to compile them.
  transpilePackages: ['@pm/shared', '@pm/env'],
};

export default nextConfig;
