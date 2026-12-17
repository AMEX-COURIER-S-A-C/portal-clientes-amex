import { NextResponse } from 'next/server';
import { requireSuperadminSession } from '@/lib/supabase/auth-guard';
import { isSuperadminEmail } from '@/lib/portal/superadmin';
import { logRotuloAuditEvent } from '@/lib/rotulos/clientScope';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const auth = await requireSuperadminSession(req);
    if (!auth.ok) return auth.response;
    const portalAdmin = auth.portalAdmin;

    const body = await req.json().catch(() => ({}));
    const { id, acceso_rotulos } = body as { id?: unknown; acceso_rotulos?: unknown };

    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) {
      return NextResponse.json({ error: 'El ID del cliente es requerido.' }, { status: 400 });
    }

    if (typeof acceso_rotulos !== 'boolean') {
      return NextResponse.json(
        { error: 'El parámetro acceso_rotulos debe ser un booleano (true/false).' },
        { status: 400 }
      );
    }

    const { data: client, error: fetchErr } = await portalAdmin
      .from('clientes_portal')
      .select('id, email, nombre_completo, activo, acceso_rotulos')
      .eq('id', cleanId)
      .maybeSingle();

    if (fetchErr || !client) {
      return NextResponse.json({ error: 'Cliente no encontrado en el portal.' }, { status: 404 });
    }

    if (isSuperadminEmail(client.email)) {
      return NextResponse.json(
        { error: 'Las cuentas Superadmin siempre tienen acceso completo al módulo Rótulos y Boletas.' },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    const { error: updateErr } = await portalAdmin
      .from('clientes_portal')
      .update({
        acceso_rotulos,
        actualizado_en: nowIso,
      })
      .eq('id', cleanId);

    if (updateErr) {
      console.error('[API toggle-rotulos-cliente] Error al actualizar clientes_portal:', updateErr);
      return NextResponse.json({ error: `Error en base de datos: ${updateErr.message}` }, { status: 500 });
    }

    await logRotuloAuditEvent(portalAdmin, {
      usuarioEmail: auth.email,
      nombreCliente: client.nombre_completo,
      tipoEvento: 'TOGGLE_ACCESO_ROTULOS_CLIENTE',
      detalles: {
        cliente_id: client.id,
        cliente_email: client.email,
        acceso_rotulos_anterior: Boolean(client.acceso_rotulos),
        acceso_rotulos_nuevo: acceso_rotulos,
      },
    });

    return NextResponse.json({
      success: true,
      id: cleanId,
      acceso_rotulos,
      message: acceso_rotulos
        ? `Módulo Rótulos y Boletas habilitado para ${client.nombre_completo}.`
        : `Módulo Rótulos y Boletas ocultado para ${client.nombre_completo}.`,
    });
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : 'Error interno al cambiar permiso de Rótulos y Boletas';
    console.error('[API toggle-rotulos-cliente] Error:', err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
