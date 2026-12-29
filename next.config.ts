import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  async redirects() {
    return [
      {
        source: "/admin/analytics",
        destination: "/admin",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/games/monk-wheel",
        destination: "/games/greedy-classic",
      },
    ];
  },
  async headers() {
    return [
      {
        // Game art: kept by the browser for a week (and reused while it
        // refreshes), so a returning player on a slow network does not
        // download every image again. A changed image should get a new file name.
        source: "/assets/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Allow 3rd party apps to embed the game in iframe or mobile WebView
          { key: "Content-Security-Policy", value: "frame-ancestors *;" },
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
    ];
  },
};

export default nextConfig;
