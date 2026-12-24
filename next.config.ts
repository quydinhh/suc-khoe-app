import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/**
 * The coach page runs a script made elsewhere (see scripts/sync-coach.mjs) on the
 * same origin as the owner's health data. It may only run its own file and talk to
 * the coach server, so nothing a trainee types can run as code here.
 */
const COACH_API = "https://br-bold-water-bi2jc0y4-sietdang.compute.c-5.ap-southeast-1.aws.neon.tech";
const coachPolicy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  `connect-src 'self' ${COACH_API}`,
  "manifest-src 'self'",
  "worker-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/coach/:path*", headers: [{ key: "Content-Security-Policy", value: coachPolicy }] },
    ];
  },
  async rewrites() {
    return [{ source: "/coach", destination: "/coach/index.html" }];
  },
};

export default nextConfig;
