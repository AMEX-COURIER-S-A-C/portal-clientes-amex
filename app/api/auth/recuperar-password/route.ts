import { NextRequest, NextResponse } from 'next/server';
import { getPortalAdmin } from '@/lib/supabase/portal-admin';
import { sendPasswordResetClientEmail } from '@/lib/email/passwordResetClient';
import { getPortalBaseUrl, toBrandedAuthLink } from '@/lib/portal/portal-urls';
import { isSuperadminEmail } from '@/lib/portal/superadmin';
import {
  buildRateLimitHeaders,
  checkRateLimits,
  getClientIp,
  type RateLimitRule,
} from '@/lib/security/rateLimit';
import {
  GENERIC_RECOVERY_MESSAGE,
  isInternalAuthEmail,
  isValidRecoveryEmail,
  normalizeRecoveryEmail,
} from '@/lib/security/passwordRecovery';

export const dynamic = 'force-dynamic';

const RECOVERY_IP_RULE: RateLimitRule = {
  bucket: 'auth:recovery:ip',
  limit: 10,
  windowMs: 15 * 60 * 1000, // 15 min
};

const RECOVERY_EMAIL_RULE: RateLimitRule = {
  bucket: 'auth:recovery:email',
  limit: 3,
  windowMs: 15 * 60 * 1000, // 15 min
};

/**
 * Endpoint público de recuperación autoservicio de contraseña para clientes activos.
 *
 * Garantías de seguridad:
 * - Rate limiting por IP y por correo normalizado (HTTP 429 con Retry-After).
 * - Respuesta genérica anti-enumeración (HTTP 200 idéntico exista o no la cuenta).
 * - Solo procesa cuentas activas de clientes en `clientes_portal` (excluye superadmins/staff).
 * - Nunca crea cuentas nuevas para correos no registrados.
 */
export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const cleanEmail = normalizeRecoveryEmail(body?.email);

    if (!isValidRecoveryEmail(cleanEmail)) {
      return NextResponse.json(
        { error: 'Ingresa un correo electrónico válido.' },
        { status: 400 }
      );
    }

    const rateCheck = checkRateLimits([
      { rule: RECOVERY_IP_RULE, key: clientIp },
      { rule: RECOVERY_EMAIL_RULE, key: cleanEmail },
    ]);

    const rateHeaders = buildRateLimitHeaders(rateCheck);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Has realizado demasiadas solicitudes de recuperación. Espera ${rateCheck.retryAfterSeconds} segundos antes de volver a intentarlo.`,
        },
        {
          status: 429,
          headers: rateHeaders,
        }
      );
    }

    // No permitir recuperación autoservicio pública para superadmins ni usuarios internos
    // Se devuelve respuesta genérica idéntica para evitar enumeración de cuentas.
    if (isSuperadminEmail(cleanEmail) || isInternalAuthEmail(cleanEmail)) {
      return NextResponse.json(
        { ok: true, message: GENERIC_RECOVERY_MESSAGE },
        { status: 200, headers: rateHeaders }
      );
    }

    const portalAdmin = getPortalAdmin();
    const { data: profile, error: profileErr } = await portalAdmin
      .from('clientes_portal')
      .select('id, email, nombre_completo, activo, password_establecido')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (profileErr) {
      console.error('[API recuperar-password] Error consultando perfil:', profileErr.message);
      return NextResponse.json(
        { ok: true, message: GENERIC_RECOVERY_MESSAGE },
        { status: 200, headers: rateHeaders }
      );
    }

    if (!profile || profile.activo === false) {
      return NextResponse.json(
        { ok: true, message: GENERIC_RECOVERY_MESSAGE },
        { status: 200, headers: rateHeaders }
      );
    }

    const nombreCompleto = profile.nombre_completo || 'Estimado(a) Cliente';
    const baseUrl = getPortalBaseUrl(req);
    const redirectTo = `${baseUrl}/establecer-password`;

    // Generar enlace de recuperación únicamente para cliente verificado en clientes_portal
    let actionLink: string | null = null;
    const { data: recoveryRes, error: recoveryErr } =
      await portalAdmin.auth.admin.generateLink({
        type: 'recovery',
        email: cleanEmail,
        options: { redirectTo },
      });

    if (!recoveryErr && recoveryRes?.properties?.action_link) {
      actionLink = recoveryRes.properties.action_link;
    } else if (profile.password_establecido === false) {
      // Cliente ya creado por Superadmin que nunca terminó su primera activación
      const { data: inviteRes, error: inviteErr } =
        await portalAdmin.auth.admin.generateLink({
          type: 'invite',
          email: cleanEmail,
          options: {
            redirectTo,
            data: {
              nombre_completo: nombreCompleto,
              rol: 'cliente',
              password_establecido: false,
            },
          },
        });

      if (!inviteErr && inviteRes?.properties?.action_link) {
        actionLink = inviteRes.properties.action_link;
      }
    }

    if (actionLink) {
      const emailRes = await sendPasswordResetClientEmail({
        email: cleanEmail,
        nombreCompleto,
        resetLink: toBrandedAuthLink(actionLink, req),
      });

      if (!emailRes.success) {
        console.error('[API recuperar-password] Falló envío Resend:', emailRes.error);
      } else {
        // Auditoría no bloqueante en portal_eventos_uso
        try {
          await portalAdmin.from('portal_eventos_uso').insert({
            usuario_email: cleanEmail,
            nombre_cliente: nombreCompleto,
            tipo_evento: 'RECUPERACION_PASSWORD_SOLICITADA',
            detalles: { origen: 'autoservicio_login' },
          });
        } catch {
          // No interrumpir flujo si falla telemetría
        }
      }
    }

    return NextResponse.json(
      { ok: true, message: GENERIC_RECOVERY_MESSAGE },
      { status: 200, headers: rateHeaders }
    );
  } catch (err: unknown) {
    console.error('[API recuperar-password] Error inesperado:', err);
    return NextResponse.json(
      { ok: true, message: GENERIC_RECOVERY_MESSAGE },
      { status: 200 }
    );
  }
}
