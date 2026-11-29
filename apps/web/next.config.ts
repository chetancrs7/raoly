import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // @pm/shared ships raw TypeScript, so Next has to compile it.
  transpilePackages: ['@pm/shared'],
};

export default nextConfig;
