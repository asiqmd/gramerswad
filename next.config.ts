import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker: copy .next/standalone and run `node server.js`
  output: "standalone",
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 480, 640, 828, 1080, 1280, 1600],
    // uploaded product photos are served by the /media route handler
    localPatterns: [{ pathname: "/media/**" }, { pathname: "/img/**" }, { pathname: "/brand/**" }],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // the phone-login "My orders" page was removed; old links go to order tracking
  async redirects() {
    return [
      { source: "/account", destination: "/track", permanent: true },
      { source: "/account/:path*", destination: "/track", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
