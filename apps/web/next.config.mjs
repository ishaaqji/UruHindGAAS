/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
  // Ignored over plain HTTP (local dev); enforced on the HTTPS production hosts.
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

// Next injects its bootstrap inline, so a nonce-less policy needs
// 'unsafe-inline' for script/style. It still blocks third-party script and
// object embedding, which is the realistic injection path on this site.
// frame-ancestors is left open because the Freebuff preview panel frames it.
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "img-src 'self' data: blob: https:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'self' https:",
  "form-action 'self'",
  "frame-ancestors *",
  "upgrade-insecure-requests",
].join('; ');

const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  reactStrictMode: true,
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  poweredByHeader: false,
  async headers() {
    // X-Frame-Options is deliberately omitted: the app is previewed inside the
    // Freebuff panel, and the panel needs to frame it.
    const headers =
      process.env.NODE_ENV === 'production'
        ? [...securityHeaders, { key: 'Content-Security-Policy', value: contentSecurityPolicy }]
        : securityHeaders;
    return [{ source: '/(.*)', headers }];
  },
};

export default nextConfig;
