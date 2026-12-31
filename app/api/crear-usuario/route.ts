import { NextResponse } from 'next/server';
import { requireSuperadminSession } from '@/lib/supabase/auth-guard';
import { syncTibPackagesToPortal } from '@/lib/portal/syncTibToPortal';
import { normalizeMatchingRules } from '@/lib/portal/matching';
import { verifyExactConsigneesInTibCatalog } from '@/lib/portal/validateTibCatalogRules';
import { sendWelcomeClientEmail } from '@/lib/email/welcomeClient';
import { generateClientAuthLink, getPortalBaseUrl, toBrandedAuthLink } from '@/lib/portal/portal-urls';
import { isSuperadminEmail } from '@/lib/portal/superadmin';
import { getClientKeywords, applyClientScopeFilter } from '@/lib/portal/clientFilter';
import { normalizeClientEmailNotifPrefs } from '@/lib/portal/emailNotifications';
import type { ClientCreationStreamEvent } from '@/lib/portal/clientCreation';

type EmitFn = (event: ClientCreationStreamEvent) => void;

export async function POST(req: Request) {
  const wantsStream = (req.headers.get('accept') || '').includes('application/x-ndjson');

  try {
    const auth = await requireSuperadminSession(req);
    if (!auth.ok) return auth.response;
    const portalAdmin = auth.portalAdmin;

    const body = await req.json();
    const {
      nombre_completo,
      email,
      alias_palabras_clave,
      palabras_clave_grupo,
      acceso_rotulos,
      notif_email_recibido,
      notif_email_enviado,
      notif_email_entregado,
    } = body;

    if (!nombre_completo || !nombre_completo.trim()) {
      return NextResponse.json({ error: 'El nombre completo o empresa es requerido.' }, { status: 400 });
    }

    if (!email || !email.trim() || !email.includes('@')) {
      return NextResponse.json({ error: 'Ingresa un correo electrónico válido.' }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanNombre = nombre_completo.trim().toUpperCase();
    const isSuperadmin = isSuperadminEmail(cleanEmail);
    const { exactConsignees: rawExactConsignees, groupKeywords } = normalizeMatchingRules({
      exactConsignees: alias_palabras_clave,
      groupKeywords: palabras_clave_grupo,
      isSuperadmin,
      applyFallbackWhenEmpty: false,
    });

    let exactConsignees = rawExactConsignees;
    if (!isSuperadmin && rawExactConsignees.length > 0) {
      const catalogValidation = await verifyExactConsigneesInTibCatalog(
        portalAdmin,
        rawExactConsignees
      );
      if (!catalogValidation.valid) {
        return NextResponse.json(
          {
            error:
              catalogValidation.errorMessage ||
              'Todos los consignatarios exactos deben seleccionarse del Catálogo Oficial TIB.',
          },
          { status: 400 }
        );
      }
      exactConsignees = catalogValidation.canonicalConsignees;
    }

    // 1. Verificar si ya existe en clientes_portal (validación rápida previa al stream)
    const { data: existingClient } = await portalAdmin
      .from('clientes_portal')
      .select('id, email')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (existingClient) {
      return NextResponse.json(
        { error: `El correo ${cleanEmail} ya se encuentra registrado en el portal de clientes.` },
        { status: 409 }
      );
    }

    const executeCreationFlow = async (emit?: EmitFn) => {
      emit?.({
        type: 'stage',
        stage: 'account',
        status: 'active',
        detail: 'Creando cuenta en Supabase Auth y perfil en portal...',
      });

      // 2. Crear usuario en Supabase Auth y generar enlace seguro
      let authUserId: string | null = null;
      let actionLink = '';
      let emailSent = false;
      let emailError: string | null = null;

      if (!isSuperadmin) {
        const baseUrl = getPortalBaseUrl(req);
        const redirectTo = `${baseUrl}/establecer-password`;
        const linkRes = await generateClientAuthLink({
          portalAdmin,
          email: cleanEmail,
          nombreCompleto: cleanNombre,
          primaryType: 'invite',
          redirectTo,
          inviteData: {
            nombre_completo: cleanNombre,
            es_cliente_portal: true,
          },
        });
        authUserId = linkRes.userId;
        actionLink = linkRes.actionLink || '';
      }

      // 3. Crear usuario en public.clientes_portal asegurando ID no nulo
      // Por defecto todo nuevo cliente se crea únicamente con Recibido activado
      const finalUserId = authUserId || crypto.randomUUID();
      const notifPrefs = normalizeClientEmailNotifPrefs({
        notif_email_recibido,
        notif_email_enviado,
        notif_email_entregado,
      });

      const baseInsertPayload = {
        id: finalUserId,
        nombre_completo: cleanNombre,
        email: cleanEmail,
        alias_palabras_clave: exactConsignees,
        palabras_clave_grupo: groupKeywords,
        activo: true,
        acceso_rotulos: isSuperadmin ? true : acceso_rotulos === true,
      };

      let { data: newClient, error: clientDbError } = await portalAdmin
        .from('clientes_portal')
        .insert({
          ...baseInsertPayload,
          ...notifPrefs,
        })
        .select()
        .single();

      // Compatibilidad transitoria si aún no se aplicó la migración 017
      if (clientDbError && (clientDbError as { code?: string }).code === '42703') {
        const retry = await portalAdmin
          .from('clientes_portal')
          .insert(baseInsertPayload)
          .select()
          .single();
        newClient = retry.data;
        clientDbError = retry.error;
      }

      if (clientDbError || !newClient) {
        console.error('[CrearCliente] Error al registrar en clientes_portal:', clientDbError);
        const errMsg = `Error al crear el perfil del cliente: ${clientDbError?.message || 'Error desconocido'}`;
        return { ok: false as const, status: 500, stage: 'account' as const, error: errMsg };
      }

      const createdUser = {
        id: finalUserId,
        email: cleanEmail,
        nombre_completo: cleanNombre,
      };

      emit?.({
        type: 'stage',
        stage: 'account',
        status: 'done',
        detail: 'Cuenta y reglas de acceso registradas',
        user: createdUser,
      });

      // 4. Enviar correo de activación mediante Resend
      emit?.({
        type: 'stage',
        stage: 'email',
        status: 'active',
        detail: actionLink
          ? `Enviando enlace oficial de activación a ${cleanEmail}...`
          : 'Verificando acceso administrativo...',
      });

      if (actionLink) {
        const emailRes = await sendWelcomeClientEmail({
          email: cleanEmail,
          nombreCompleto: cleanNombre,
          activationLink: toBrandedAuthLink(actionLink, req),
        });

        emailSent = emailRes.success;
        if (!emailRes.success) {
          emailError = emailRes.error || 'No se pudo enviar el correo';
          console.warn('[CrearCliente] Aviso de envío de correo:', emailError);
        }
      }

      emit?.({
        type: 'stage',
        stage: 'email',
        status: !actionLink || emailSent ? 'done' : 'warning',
        detail: emailSent
          ? `Enlace de activación enviado a ${cleanEmail}`
          : !actionLink
            ? 'Acceso administrativo directo'
            : emailError || 'No se pudo enviar el correo',
      });

      // 5. Auto-cruce unificado de paquetes en paquetes_portal (sin doble pasada redundante)
      emit?.({
        type: 'stage',
        stage: 'packages',
        status: 'active',
        detail: 'Sincronizando y vinculando paquetes desde bodega TIB...',
      });

      let totalLinked = 0;
      try {
        if (!isSuperadmin) {
          try {
            await syncTibPackagesToPortal({ specificEmail: cleanEmail });
          } catch (tibErr) {
            console.warn('[CrearCliente] Aviso al sincronizar paquetes desde TIB API:', tibErr);
          }

          const createdClientInfo = await getClientKeywords(portalAdmin, cleanEmail);
          let finalCountQuery = portalAdmin
            .from('paquetes_portal')
            .select('id', { count: 'exact', head: true });

          finalCountQuery = applyClientScopeFilter(finalCountQuery, createdClientInfo);
          const { count: finalCount } = await finalCountQuery;
          totalLinked = finalCount || 0;
        } else {
          const { count: allCount } = await portalAdmin
            .from('paquetes_portal')
            .select('id', { count: 'exact', head: true });
          totalLinked = allCount || 0;
        }
      } catch (linkErr) {
        console.warn('[CrearCliente] Aviso al vincular paquetes en base de datos:', linkErr);
      }

      const linkedLabel =
        totalLinked === 1
          ? '1 paquete vinculado'
          : `${totalLinked.toLocaleString('es-PE')} paquetes vinculados`;

      emit?.({
        type: 'stage',
        stage: 'packages',
        status: 'done',
        detail: linkedLabel,
        paquetes_vinculados: totalLinked,
      });

      const payload = {
        success: true as const,
        user: createdUser,
        email_enviado: emailSent,
        email_error: emailError,
        paquetes_vinculados: totalLinked,
        mensaje: emailSent
          ? `Usuario registrado exitosamente. Se vincularon ${linkedLabel} y se envió el enlace de activación a ${cleanEmail}.`
          : !actionLink
            ? `Cuenta administrativa registrada con ${linkedLabel}.`
            : `Usuario registrado con ${linkedLabel}. (Nota de correo: ${emailError || 'Verificar servicio Resend'}).`,
      };

      emit?.({
        type: 'done',
        ...payload,
      });

      return { ok: true as const, payload };
    };

    if (wantsStream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const emit: EmitFn = (event) => {
            try {
              controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
            } catch {
              // Cliente desconectado antes de finalizar el stream
            }
          };

          try {
            const result = await executeCreationFlow(emit);
            if (!result.ok) {
              emit({
                type: 'error',
                error: result.error,
                status: result.status,
                stage: result.stage,
              });
            }
          } catch (streamErr: unknown) {
            const msg =
              streamErr instanceof Error ? streamErr.message : 'Error interno al crear usuario cliente';
            console.error('[API crear-usuario stream] Error:', streamErr);
            emit({
              type: 'error',
              error: msg,
              status: 500,
              stage: 'account',
            });
          } finally {
            try {
              controller.close();
            } catch {
              // Stream ya cerrado
            }
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const result = await executeCreationFlow();
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result.payload);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error interno al crear usuario cliente';
    console.error('[API crear-usuario cliente] Error:', err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
