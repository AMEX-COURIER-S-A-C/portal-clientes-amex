import { NextResponse } from 'next/server';
import { requireSuperadminSession } from '@/lib/supabase/auth-guard';
import { isSuperadminEmail } from '@/lib/portal/superadmin';
import { normalizeClientEmailNotifPrefs } from '@/lib/portal/emailNotifications';
import { logRotuloAuditEvent } from '@/lib/rotulos/clientScope';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const auth = await requireSuperadminSession(req);
    if (!auth.ok) return auth.response;
    const portalAdmin = auth.portalAdmin;

    const body = (await req.json().catch(() => ({}))) as {
      id?: unknown;
      notif_email_recibido?: unknown;
      notif_email_enviado?: unknown;
      notif_email_entregado?: unknown;
    };

    const cleanId = typeof body.id === 'string' ? body.id.trim() : '';
    if (!cleanId) {
      return NextResponse.json({ error: 'El ID del cliente es requerido.' }, { status: 400 });
    }

    const updates: Record<string, boolean> = {};
    if (body.notif_email_recibido !== undefined) {
      if (typeof body.notif_email_recibido !== 'boolean') {
        return NextResponse.json(
          { error: 'notif_email_recibido debe ser booleano.' },
          { status: 400 }
        );
      }
      updates.notif_email_recibido = body.notif_email_recibido;
    }
    if (body.notif_email_enviado !== undefined) {
      if (typeof body.notif_email_enviado !== 'boolean') {
        return NextResponse.json(
          { error: 'notif_email_enviado debe ser booleano.' },
          { status: 400 }
        );
      }
      updates.notif_email_enviado = body.notif_email_enviado;
    }
    if (body.notif_email_entregado !== undefined) {
      if (typeof body.notif_email_entregado !== 'boolean') {
        return NextResponse.json(
          { error: 'notif_email_entregado debe ser booleano.' },
          { status: 400 }
        );
      }
      updates.notif_email_entregado = body.notif_email_entregado;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'Debes indicar al menos una preferencia de correo para actualizar.' },
        { status: 400 }
      );
    }

    const { data: client, error: fetchErr } = await portalAdmin
      .from('clientes_portal')
      .select(
        'id, email, nombre_completo, activo, notif_email_recibido, notif_email_enviado, notif_email_entregado'
      )
      .eq('id', cleanId)
      .maybeSingle();

    if (fetchErr) {
      const code = (fetchErr as { code?: string }).code;
      if (code === '42703') {
        return NextResponse.json(
          {
            error:
              'Falta aplicar la migración 017_notificaciones_email_clientes.sql en Supabase para guardar alertas por estado.',
          },
          { status: 503 }
        );
      }
      console.error('[API actualizar-notificaciones-cliente] Error consultando cliente:', fetchErr);
      return NextResponse.json({ error: `Error en base de datos: ${fetchErr.message}` }, { status: 500 });
    }

    if (!client) {
      return NextResponse.json({ error: 'Cliente no encontrado en el portal.' }, { status: 404 });
    }

    if (isSuperadminEmail(client.email)) {
      return NextResponse.json(
        { error: 'Las cuentas Superadmin no reciben alertas automáticas de clientes.' },
        { status: 403 }
      );
    }

    const prevPrefs = normalizeClientEmailNotifPrefs(client);
    const nextPrefs = {
      ...prevPrefs,
      ...updates,
    };

    const { error: updateErr } = await portalAdmin
      .from('clientes_portal')
      .update({
        ...updates,
        actualizado_en: new Date().toISOString(),
      })
      .eq('id', cleanId);

    if (updateErr) {
      console.error('[API actualizar-notificaciones-cliente] Error actualizando:', updateErr);
      return NextResponse.json({ error: `Error en base de datos: ${updateErr.message}` }, { status: 500 });
    }

    await logRotuloAuditEvent(portalAdmin, {
      usuarioEmail: auth.email,
      nombreCliente: client.nombre_completo,
      tipoEvento: 'ACTUALIZAR_NOTIF_EMAIL_CLIENTE',
      detalles: {
        cliente_id: client.id,
        cliente_email: client.email,
        anterior: prevPrefs,
        nuevo: nextPrefs,
      },
    });

    const activeLabels = [
      nextPrefs.notif_email_recibido ? 'Recibido' : null,
      nextPrefs.notif_email_enviado ? 'Enviado' : null,
      nextPrefs.notif_email_entregado ? 'Entregado' : null,
    ].filter(Boolean);

    return NextResponse.json({
      success: true,
      id: cleanId,
      ...nextPrefs,
      message:
        activeLabels.length > 0
          ? `Alertas de correo de ${client.nombre_completo}: ${activeLabels.join(', ')}.`
          : `Alertas automáticas de correo silenciadas para ${client.nombre_completo}.`,
    });
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : 'Error interno al actualizar alertas de correo';
    console.error('[API actualizar-notificaciones-cliente] Error:', err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
