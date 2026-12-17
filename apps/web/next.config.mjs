/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@truss/stellar", "@truss/schemas"],
};

export default nextConfig;
