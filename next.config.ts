import path from "node:path";
import type { NextConfig } from "next";

// FRONTEND IMPLEMENTATION DECISION (post-Part-20 stabilization pass, Phase 22):
// `hostname: "**"` allowed images from *any* HTTPS host — a wide-open
// remote-image allowlist with no documented reason, flagged in the
// stabilization audit. Narrowed to the hosts this app actually needs today
// (none yet — every current image is a local `/public` asset or a CSS/DOM
// placeholder box, see docs/OPEN_QUESTIONS.md #43). Add a real entry here
// the moment a CDN/asset host is confirmed (e.g. the eventual approved
// project-photo storage bucket) rather than reopening the wildcard.
const supabaseHostname = (() => {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    return url ? new URL(url).hostname : null;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: path.join(__dirname),
  images: {
    remotePatterns: supabaseHostname
      ? [{ protocol: "https", hostname: supabaseHostname }]
      : [{ protocol: "https", hostname: "*.supabase.co" }],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, private" },
        ],
      },
    ];
  },
};

export default nextConfig;
