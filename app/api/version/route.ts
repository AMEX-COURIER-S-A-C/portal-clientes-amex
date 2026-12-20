import { NextRequest, NextResponse } from 'next/server';
import {
  buildRateLimitHeaders,
  checkRateLimits,
  getClientIp,
  type RateLimitRule,
} from '@/lib/security/rateLimit';

export const dynamic = 'force-dynamic';

const VERSION_IP_RULE: RateLimitRule = {
  bucket: 'public:version:ip',
  limit: 120,
  windowMs: 60 * 1000, // 1 min
};

/**
 * Devuelve el identificador del despliegue activo en el servidor sin tocar base de datos.
 * Permite a pestañas abiertas detectar nuevas versiones desplegadas en Vercel.
 */
export async function GET(req: NextRequest) {
  const clientIp = getClientIp(req);
  const rateCheck = checkRateLimits([{ rule: VERSION_IP_RULE, key: clientIp }]);
  const rateHeaders = buildRateLimitHeaders(rateCheck);

  if (!rateCheck.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Demasiadas consultas de versión.' },
      {
        status: 429,
        headers: {
          ...rateHeaders,
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  }

  const buildId =
    process.env.NEXT_PUBLIC_APP_BUILD_ID ||
    process.env.VERCEL_DEPLOYMENT_ID ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    'dev-local';

  return NextResponse.json(
    {
      ok: true,
      buildId,
    },
    {
      headers: {
        ...rateHeaders,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    }
  );
}
