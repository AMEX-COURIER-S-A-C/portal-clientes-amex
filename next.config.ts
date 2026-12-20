import type { NextConfig } from "next";
import { buildSecurityHeaders } from "./lib/security/csp";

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
    const securityHeaders = buildSecurityHeaders({
      isProduction: process.env.NODE_ENV === 'production',
      supabaseUrl: process.env.NEXT_PUBLIC_PORTAL_SUPABASE_URL,
      r2PublicUrl: process.env.R2_PUBLIC_BASE_URL,
    });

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
