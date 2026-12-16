/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: [
    '@rubro/core-domain',
    '@rubro/fiscal-engine',
    '@rubro/locale-do',
    '@rubro/shared',
    '@rubro/ui',
  ],
};

export default nextConfig;
