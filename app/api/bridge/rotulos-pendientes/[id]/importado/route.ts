import { NextResponse } from 'next/server';
import { getPortalAdmin } from '@/lib/supabase/portal-admin';
import { verifyBridgeSecretHeader } from '@/lib/rotulos/bridgeAuth';
import { logRotuloAuditEvent } from '@/lib/rotulos/clientScope';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = verifyBridgeSecretHeader(req);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  try {
    const { id } = await context.params;
    const cleanId = String(id || '').trim();
    if (!cleanId) {
      return NextResponse.json({ ok: false, error: 'ID de solicitud requerido.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      operadorNombre?: string;
      operadorEmail?: string;
      erpLoteId?: string;
    };

    const nowIso = new Date().toISOString();
    const portalAdmin = getPortalAdmin();

    const { data: updated, error } = await portalAdmin
      .from('solicitudes_rotulo_agencia')
      .update({
        importado_erp_en: nowIso,
        importado_erp_por:
          String(body.operadorNombre || body.operadorEmail || 'Módulo 8 AMEX').trim().slice(0, 100),
        erp_lote_id: body.erpLoteId ? String(body.erpLoteId).trim().slice(0, 80) : null,
        actualizado_en: nowIso,
      })
      .eq('id', cleanId)
      .eq('estado', 'EN_PREPARACION')
      .select('id, codigo_solicitud, cliente_nombre, importado_erp_en, importado_erp_por, erp_lote_id')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    if (!updated) {
      return NextResponse.json(
        { ok: false, error: 'La solicitud no existe o ya no está en estado EN_PREPARACION.' },
        { status: 409 }
      );
    }

    await logRotuloAuditEvent(portalAdmin, {
      usuarioEmail: String(body.operadorEmail || 'modulo8@interno.amex.local').toLowerCase(),
      nombreCliente: updated.cliente_nombre,
      tipoEvento: 'IMPORTAR_MODULO_8',
      detalles: {
        solicitud_id: updated.id,
        codigo_solicitud: updated.codigo_solicitud,
        operador: updated.importado_erp_por,
        erp_lote_id: updated.erp_lote_id,
      },
    });

    return NextResponse.json({ ok: true, item: updated });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error marcando importación del Módulo 8';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
