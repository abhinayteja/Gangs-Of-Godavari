/** @type {import('next').NextConfig} */
const backendTarget = process.env.BACKEND_INTERNAL_URL
  ? `http://${process.env.BACKEND_INTERNAL_URL}`
  : process.env.NEXT_PUBLIC_API_BASE || "http://127.0.0.1:8000";

const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendTarget}/api/:path*`,
      },
      {
        source: "/public",
        destination: `${backendTarget}/public/index.html`,
      },
      {
        source: "/public/:path*",
        destination: `${backendTarget}/public/:path*`,
      },
    ];
  },
};

export default nextConfig;
