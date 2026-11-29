import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["linkedom"],
  // The social card is drawn from the repository's own two faces. Files read with
  // fs are not traced into a serverless function on their own, and a card that
  // falls back to Arial is worse than no card: name them here.
  outputFileTracingIncludes: {
    "/p/**": ["./assets/fonts/*.ttf"],
  },
  poweredByHeader: false,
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
