import { NextResponse } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { getPortalAdmin } from '@/lib/supabase/portal-admin';
import { isSuperadminEmail } from '@/lib/portal/superadmin';
import {
  inferRotulosPerfilFromPermissions,
  isInternalStaffEmail,
  type PortalRole,
  type RotulosPerfil,
  type RotulosPermissions,
} from '@/lib/portal/roles';

export interface InternalStaffProfile {
  id: string;
  username: string;
  auth_email: string;
  nombre_completo: string;
  cargo: string | null;
  puede_exportar_excel: boolean;
  rotulos_perfil: RotulosPerfil;
  puede_preparar_rotulos: boolean;
  puede_embalar_rotulos: boolean;
  puede_despachar_rotulos: boolean;
  activo: boolean;
}

export interface AuthSessionOk {
  ok: true;
  user: User;
  email: string;
  role: PortalRole;
  canExportExcel: boolean;
  canAccessRotulos: boolean;
  rotulosPerfil: RotulosPerfil;
  rotulosPermissions: RotulosPermissions;
  internalProfile: InternalStaffProfile | null;
  accessToken: string;
  portalAdmin: SupabaseClient;
}

export interface AuthSessionErr {
  ok: false;
  response: NextResponse;
}

export type AuthSessionResult = AuthSessionOk | AuthSessionErr;

export interface AuthGuardOptions {
  portalAdmin?: SupabaseClient;
  includeClientRotulosAccess?: boolean;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = (req.headers.get('authorization') || '').trim();
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim() || '';
  if (!token || /\s/.test(token)) {
    return null;
  }
  return token;
}

export async function requireAuthSession(
  req: Request,
  options?: AuthGuardOptions
): Promise<AuthSessionResult> {
  const accessToken = extractBearerToken(req);
  if (!accessToken) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Sesión no autenticada.' }, { status: 401 }),
    };
  }

  const portalAdmin = options?.portalAdmin ?? getPortalAdmin();
  const { data: authData, error: authError } = await portalAdmin.auth.getUser(accessToken);

  const email =
    typeof authData?.user?.email === 'string'
      ? authData.user.email.trim().toLowerCase()
      : '';

  if (authError || !authData?.user || !email) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Tu sesión expiró o es inválida. Vuelve a iniciar sesión.' },
        { status: 401 }
      ),
    };
  }

  let role: PortalRole = 'cliente';
  let canExportExcel = true;
  let canAccessRotulos = false;
  let rotulosPerfil: RotulosPerfil = 'SIN_ACCESO';
  let rotulosPermissions: RotulosPermissions = {
    puedePreparar: false,
    puedeEmbalar: false,
    puedeDespachar: false,
  };
  let internalProfile: InternalStaffProfile | null = null;

  if (isSuperadminEmail(email)) {
    role = 'superadmin';
    canExportExcel = true;
    canAccessRotulos = true;
    rotulosPerfil = 'SUPERVISOR';
    rotulosPermissions = {
      puedePreparar: true,
      puedeEmbalar: true,
      puedeDespachar: true,
    };
  } else if (isInternalStaffEmail(email)) {
    const { data: staffRow, error: staffErr } = await portalAdmin
      .from('usuarios_internos')
      .select('*')
      .eq('auth_email', email)
      .maybeSingle();

    if (staffErr || !staffRow || staffRow.activo === false) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Tu cuenta interna ha sido desactivada por administración. Contacta con gerencia AMEX Courier.' },
          { status: 403 }
        ),
      };
    }

    role = 'interno';
    canExportExcel = Boolean(staffRow.puede_exportar_excel);
    rotulosPermissions = {
      puedePreparar: Boolean(staffRow.puede_preparar_rotulos),
      puedeEmbalar: Boolean(staffRow.puede_embalar_rotulos),
      puedeDespachar: Boolean(staffRow.puede_despachar_rotulos),
    };
    rotulosPerfil = inferRotulosPerfilFromPermissions(rotulosPermissions);
    canAccessRotulos = rotulosPerfil !== 'SIN_ACCESO';
    internalProfile = {
      id: staffRow.id,
      username: staffRow.username,
      auth_email: staffRow.auth_email,
      nombre_completo: staffRow.nombre_completo,
      cargo: staffRow.cargo ?? null,
      puede_exportar_excel: canExportExcel,
      rotulos_perfil: rotulosPerfil,
      puede_preparar_rotulos: rotulosPermissions.puedePreparar,
      puede_embalar_rotulos: rotulosPermissions.puedeEmbalar,
      puede_despachar_rotulos: rotulosPermissions.puedeDespachar,
      activo: Boolean(staffRow.activo),
    };
  } else if (options?.includeClientRotulosAccess) {
    const { data: clientRow } = await portalAdmin
      .from('clientes_portal')
      .select('activo, acceso_rotulos')
      .ilike('email', email)
      .maybeSingle();

    if (clientRow && clientRow.activo === false) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Tu cuenta de cliente ha sido desactivada por administración. Contacta con AMEX Courier.' },
          { status: 403 }
        ),
      };
    }

    canAccessRotulos = Boolean(
      clientRow && clientRow.activo !== false && clientRow.acceso_rotulos === true
    );
  }

  return {
    ok: true,
    user: authData.user,
    email,
    role,
    canExportExcel,
    canAccessRotulos,
    rotulosPerfil,
    rotulosPermissions,
    internalProfile,
    accessToken,
    portalAdmin,
  };
}

export async function requireSuperadminSession(
  req: Request,
  options?: AuthGuardOptions
): Promise<AuthSessionResult> {
  const session = await requireAuthSession(req, options);
  if (!session.ok) {
    return session;
  }

  if (!isSuperadminEmail(session.email)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Acceso denegado. Se requieren permisos de superadministrador.' },
        { status: 403 }
      ),
    };
  }

  return session;
}
