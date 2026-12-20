/**
 * Generador centralizado de Content-Security-Policy (CSP) activa y cabeceras HTTP de seguridad.
 *
 * Mantiene compatibilidad exacta entre desarrollo local (Turbopack / React dev stacks sobre HTTP)
 * y producción (HTTPS estricto, sin 'unsafe-eval', con upgrade-insecure-requests y HSTS).
 */

const DEFAULT_SUPABASE_ORIGIN = 'https://zftkbolgcnnkkdfzmtix.supabase.co';
const DEFAULT_R2_PUBLIC_ORIGIN = 'https://pub-dcb2789e802043768fa5c6c649f9c405.r2.dev';

export interface SecurityHeaderEntry {
  key: string;
  value: string;
}

export interface BuildCspOptions {
  isProduction: boolean;
  supabaseUrl?: string;
  r2PublicUrl?: string;
}

function normalizeOrigin(rawUrl: string | undefined, fallback: string): string {
  const candidate = (rawUrl || '').trim();
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Fallback seguro si la variable tiene formato inválido
  }
  return fallback;
}

function toWebSocketOrigin(httpOrigin: string): string {
  if (httpOrigin.startsWith('https://')) {
    return httpOrigin.replace(/^https:\/\//, 'wss://');
  }
  if (httpOrigin.startsWith('http://')) {
    return httpOrigin.replace(/^http:\/\//, 'ws://');
  }
  return httpOrigin;
}

export function buildContentSecurityPolicy(options: BuildCspOptions): string {
  const { isProduction } = options;
  const supabaseOrigin = normalizeOrigin(options.supabaseUrl, DEFAULT_SUPABASE_ORIGIN);
  const supabaseWsOrigin = toWebSocketOrigin(supabaseOrigin);
  const r2Origin = normalizeOrigin(options.r2PublicUrl, DEFAULT_R2_PUBLIC_ORIGIN);

  const imgOrigins = Array.from(
    new Set([
      "'self'",
      'data:',
      'blob:',
      'https://www.tibcourier.com',
      'https://www.tibgrupo.com',
      supabaseOrigin,
      r2Origin,
    ])
  ).join(' ');

  const connectOrigins = Array.from(
    new Set([
      "'self'",
      supabaseOrigin,
      supabaseWsOrigin,
      ...(isProduction ? [] : ['ws:', 'wss:']),
    ])
  ).join(' ');

  const scriptSrc = isProduction
    ? "'self' 'unsafe-inline'"
    : "'self' 'unsafe-inline' 'unsafe-eval'";

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgOrigins}`,
    `connect-src ${connectOrigins}`,
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ];

  if (isProduction) {
    directives.push('upgrade-insecure-requests');
  }

  return directives.join('; ');
}

export function buildSecurityHeaders(options: BuildCspOptions): SecurityHeaderEntry[] {
  const headers: SecurityHeaderEntry[] = [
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
      value: buildContentSecurityPolicy(options),
    },
  ];

  if (options.isProduction) {
    headers.push({
      key: 'Strict-Transport-Security',
      value: 'max-age=63072000; includeSubDomains; preload',
    });
  }

  return headers;
}
