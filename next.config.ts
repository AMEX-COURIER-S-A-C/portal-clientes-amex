import type { NextConfig } from "next";

const APP_BUILD_ID =
  process.env.VERCEL_DEPLOYMENT_ID ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_APP_BUILD_ID ||
  (process.env.NODE_ENV === "production" ? `build-${Date.now()}` : "dev-local");

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_BUILD_ID: APP_BUILD_ID,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "zftkbolgcnnkkdfzmtix.supabase.co",
      },
      {
        protocol: "https",
        hostname: "pub-dcb2789e802043768fa5c6c649f9c405.r2.dev",
      },
    ],
  },
  async headers() {
    const securityHeaders = [
      {
        key: 'X-Content-Type-Options',
        value: 'nosniff',
      },
      {
        key: 'X-Frame-Options',
        value: 'DENY',
      },
      {
        key: 'Referrer-Policy',
        value: 'strict-origin-when-cross-origin',
      },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), geolocation=(), microphone=(), focus-without-user-activation=()',
      },
      {
        key: 'Cross-Origin-Opener-Policy',
        value: 'same-origin-allow-popups',
      },
      {
        key: 'Cross-Origin-Resource-Policy',
        value: 'same-origin',
      },
      {
        key: 'Content-Security-Policy',
        value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
      },
      {
        key: 'Content-Security-Policy-Report-Only',
        value:
          "default-src 'self'; script-src 'self' 'unsafe-inline' 'report-sample'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://www.tibcourier.com https://www.tibgrupo.com https://zftkbolgcnnkkdfzmtix.supabase.co https://pub-dcb2789e802043768fa5c6c649f9c405.r2.dev; connect-src 'self' https://zftkbolgcnnkkdfzmtix.supabase.co wss://zftkbolgcnnkkdfzmtix.supabase.co; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      },
    ];

    return [
      {
        // Cabeceras base de seguridad en todas las rutas
        source: '/(.*)',
        headers: securityHeaders,
      },
      {
        // Revalida documentos HTML preservando bfcache (sin no-store ni Pragma) y deja intacto el caché de assets estáticos
        source: '/((?!_next/static|_next/image|images/|api|auth|favicon\\.ico|logo-amex\\.jpg).*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache',
          },
        ],
      },
      {
        // En Next.js la última regla coincidente prevalece: evita caché compartido/persistente en endpoints de API
        source: '/api/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate',
          },
        ],
      },
      {
        // Evita caché persistente en rutas sensibles de autenticación
        source: '/auth/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate',
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      // Retrocompatibilidad total con enlaces antiguos que contenían el prefijo /clientes
      {
        source: '/clientes',
        destination: '/',
      },
      {
        source: '/clientes/:path*',
        destination: '/:path*',
      },
      {
        source: '/api/clientes/:path*',
        destination: '/api/:path*',
      },
    ];
  },
};

export default nextConfig;
