import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getPortalAdmin } from '@/lib/supabase/portal-admin';
import { isSuperadminEmail } from '@/lib/portal/superadmin';
import { resolveLoginIdentifier } from '@/lib/portal/roles';
import {
  buildRateLimitHeaders,
  checkRateLimits,
  getClientIp,
  portalRateLimiter,
  type RateLimitRule,
} from '@/lib/security/rateLimit';

const LOGIN_IP_RULE: RateLimitRule = {
  bucket: 'auth:login:ip',
  limit: 30,
  windowMs: 15 * 60 * 1000, // 15 min
};

const LOGIN_ACCOUNT_RULE: RateLimitRule = {
  bucket: 'auth:login:account',
  limit: 10,
  windowMs: 15 * 60 * 1000, // 15 min
};

const PORTAL_URL =
  process.env.NEXT_PUBLIC_PORTAL_SUPABASE_URL ||
  process.env.PORTAL_SUPABASE_URL ||
  'https://zftkbolgcnnkkdfzmtix.supabase.co';

const PORTAL_ANON_KEY =
  process.env.NEXT_PUBLIC_PORTAL_SUPABASE_ANON_KEY ||
  '';

const MASTER_URL =
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  'https://tliubfyepimzlimxrquz.supabase.co';

const MASTER_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  '';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, identifier, password } = body;
    const rawIdentifier = String(identifier || email || '').trim();

    if (!rawIdentifier || !password) {
      return NextResponse.json(
        { error: 'Por favor ingresa tu correo/usuario y contraseña.' },
        { status: 400 }
      );
    }

    const resolved = resolveLoginIdentifier(rawIdentifier);
    const cleanEmail = resolved.authEmail;

    // Rate limiting contra fuerza bruta por IP y por combinación IP + cuenta
    const clientIp = getClientIp(req);
    const accountBucketKey = `${clientIp}:${cleanEmail}`;
    const rateCheck = checkRateLimits([
      { rule: LOGIN_IP_RULE, key: clientIp },
      { rule: LOGIN_ACCOUNT_RULE, key: accountBucketKey },
    ]);
    const rateHeaders = buildRateLimitHeaders(rateCheck);

    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Demasiados intentos de inicio de sesión. Por seguridad, intenta nuevamente en ${rateCheck.retryAfterSeconds} segundos.`,
        },
        {
          status: 429,
          headers: rateHeaders,
        }
      );
    }

    // Si es un usuario interno, validar primero que exista y esté activo
    if (resolved.isInternal) {
      const portalAdmin = getPortalAdmin();
      const { data: staffProfile } = await portalAdmin
        .from('usuarios_internos')
        .select('activo, nombre_completo, username')
        .eq('auth_email', cleanEmail)
        .maybeSingle();

      if (staffProfile && staffProfile.activo === false) {
        return NextResponse.json(
          { error: 'Tu cuenta interna ha sido desactivada por administración. Contacta con gerencia AMEX Courier.' },
          { status: 403 }
        );
      }
    }

    // 1. Cliente aislado del portal de clientes (us-west-2 Oregon)
    const portalClient = createClient(PORTAL_URL, PORTAL_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Intentar inicio de sesión en el portal
    let { data: portalAuth, error: portalError } = await portalClient.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    // 2. Si falla y es una cuenta superadmin de AMEX, sincronizar con la base maestra de ERP (solo si está configurada)
    if (portalError && isSuperadminEmail(cleanEmail) && MASTER_URL && MASTER_ANON_KEY) {
      try {
        const masterClient = createClient(MASTER_URL, MASTER_ANON_KEY, {
          auth: { persistSession: false, autoRefreshToken: false },
        });

        const { data: masterAuth, error: masterError } = await masterClient.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        // Si la contraseña maestra es correcta en el ERP principal:
        if (masterAuth?.session && !masterError) {
          const portalAdmin = getPortalAdmin();

          // Buscar el ID del superadmin en el portal
          const { data: usersData } = await portalAdmin.auth.admin.listUsers();
          const existingUser = usersData?.users?.find(
            (u) => u.email?.toLowerCase() === cleanEmail
          );

          if (existingUser) {
            // Actualizar contraseña en el portal para que coincida con el ERP
            await portalAdmin.auth.admin.updateUserById(existingUser.id, {
              password,
              email_confirm: true,
            });
          } else {
            // Si no existiera en el portal, crearlo
            await portalAdmin.auth.admin.createUser({
              email: cleanEmail,
              password,
              email_confirm: true,
              user_metadata: {
                role: 'superadmin',
                nombre_completo: 'Administrador AMEX Courier',
              },
            });
          }

          // Iniciar sesión ahora con la contraseña sincronizada
          const retry = await portalClient.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });

          portalAuth = retry.data;
          portalError = retry.error;
        }
      } catch (bridgeErr) {
        console.error('[Auth Bridge Error]', bridgeErr);
      }
    }

    if (portalError || !portalAuth?.session) {
      return NextResponse.json(
        {
          error:
            portalError?.message === 'Invalid login credentials'
              ? 'Usuario/correo o contraseña incorrectos. Revisa tus datos.'
              : portalError?.message || 'Error al iniciar sesión.',
        },
        { status: 401, headers: rateHeaders }
      );
    }

    // Verificar si la cuenta ha sido desactivada por administración
    if (resolved.isInternal) {
      const portalAdmin = getPortalAdmin();
      const { data: staffProfile } = await portalAdmin
        .from('usuarios_internos')
        .select('activo')
        .eq('auth_email', cleanEmail)
        .maybeSingle();

      if (!staffProfile || staffProfile.activo === false) {
        return NextResponse.json(
          { error: 'Tu cuenta interna ha sido desactivada por administración. Contacta con gerencia AMEX Courier.' },
          { status: 403 }
        );
      }
    } else if (!isSuperadminEmail(cleanEmail)) {
      const portalAdmin = getPortalAdmin();
      const { data: clientProfile } = await portalAdmin
        .from('clientes_portal')
        .select('activo')
        .eq('email', cleanEmail)
        .maybeSingle();

      if (clientProfile && clientProfile.activo === false) {
        return NextResponse.json(
          { error: 'Tu cuenta ha sido desactivada por administración. Contacta con soporte AMEX Courier.' },
          { status: 403 }
        );
      }
    }

    // Al autenticarse con éxito, limpiar el contador de intentos fallidos de esta cuenta/IP
    portalRateLimiter.reset(LOGIN_ACCOUNT_RULE.bucket, accountBucketKey);

    return NextResponse.json(
      {
        ok: true,
        session: portalAuth.session,
        user: portalAuth.user,
      },
      { headers: rateHeaders }
    );
  } catch (err: any) {
    console.error('[Cliente Auth Route Error]', err);
    return NextResponse.json(
      { error: err.message || 'Error en el servidor de autenticación.' },
      { status: 500 }
    );
  }
}
