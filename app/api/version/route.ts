import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Devuelve el identificador del despliegue activo en el servidor sin tocar base de datos.
 * Permite a pestañas abiertas detectar nuevas versiones desplegadas en Vercel.
 */
export async function GET() {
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
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    }
  );
}
