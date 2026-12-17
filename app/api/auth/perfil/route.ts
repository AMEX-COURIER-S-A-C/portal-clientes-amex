import { NextResponse } from 'next/server';
import { requireAuthSession } from '@/lib/supabase/auth-guard';

export const dynamic = 'force-dynamic';

/**
 * Devuelve el rol real verificado en servidor y permisos activos del usuario autenticado.
 */
export async function GET(req: Request) {
  try {
    const auth = await requireAuthSession(req, { includeClientRotulosAccess: true });
    if (!auth.ok) return auth.response;

    const {
      user,
      email,
      role,
      canExportExcel,
      canAccessRotulos,
      rotulosPerfil,
      rotulosPermissions,
      internalProfile,
    } = auth;

    const buildId =
      process.env.NEXT_PUBLIC_APP_BUILD_ID ||
      process.env.VERCEL_DEPLOYMENT_ID ||
      process.env.VERCEL_GIT_COMMIT_SHA ||
      'dev-local';

    return NextResponse.json(
      {
        ok: true,
        buildId,
        role,
        canExportExcel,
        canAccessRotulos,
        acceso_rotulos: canAccessRotulos,
        rotulos_perfil: rotulosPerfil,
        rotulos_permisos: rotulosPermissions,
        email,
        username: internalProfile?.username || null,
        nombre_completo:
          internalProfile?.nombre_completo ||
          (typeof user.user_metadata?.nombre_completo === 'string'
            ? user.user_metadata.nombre_completo
            : null),
        cargo: internalProfile?.cargo || null,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error al verificar perfil de sesión';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
