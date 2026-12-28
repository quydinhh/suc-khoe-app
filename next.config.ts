import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/**
 * Pages of the app only run its own files and only talk to its own server, so
 * health data has nowhere else to go. Inline scripts have to stay allowed: pages
 * built ahead of time cannot carry a nonce. The photo reader is WebAssembly in a
 * worker that starts from a blob and unpacks itself from a data URL.
 */
const appPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "connect-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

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
  "font-src 'self'",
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
      // The dev server needs eval and a socket of its own. For /coach the later rule wins.
      ...(process.env.NODE_ENV === "production" ? [{ source: "/:path*", headers: [{ key: "Content-Security-Policy", value: appPolicy }] }] : []),
      { source: "/coach/:path*", headers: [{ key: "Content-Security-Policy", value: coachPolicy }] },
      // Pictures almost never change. A replaced one can take a week to reach the phone.
      { source: "/exercises/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      { source: "/figures/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
    ];
  },
  async rewrites() {
    return [{ source: "/coach", destination: "/coach/index.html" }];
  },
};

export default nextConfig;
