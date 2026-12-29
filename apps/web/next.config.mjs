/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  reactStrictMode: true,
  transpilePackages: ["@household/shared"],
  // Keep compatible with static hosting / Tauri wrapping.
  // API calls go to NEXT_PUBLIC_API_URL, not Next API routes.
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
};
export default nextConfig;
