import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: process.env.RESERVE_STANDALONE === 'true' ? 'standalone' : undefined,
  transpilePackages: [
    '@reserve/contracts',
    '@reserve/db',
    '@reserve/core',
    '@reserve/adapters-playstation',
    '@reserve/adapters-nature',
  ],
  serverExternalPackages: ['node:sqlite'],
};

export default nextConfig;
