import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  devIndicators: false,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? '',
  trailingSlash: true,
  reactCompiler: true,
  reactStrictMode: true,
  images: { unoptimized: true },
};

export default nextConfig;
