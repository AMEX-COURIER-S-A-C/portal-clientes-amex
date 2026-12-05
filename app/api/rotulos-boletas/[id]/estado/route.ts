import { NextResponse } from 'next/server';
import { requireAuthSession } from '@/lib/supabase/auth-guard';
import { fetchEvidencesBySolicitudIds, logRotuloAuditEvent } from '@/lib/rotulos/clientScope';
import {
  cleanUpper,
  VALID_ROTULO_ESTADOS,
  validateStaffTransition,
} from '@/lib/rotulos/validation';
import type { RotuloEstado } from '@/lib/rotulos/types';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthSession(req);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const cleanId = String(id || '').trim();
    if (!cleanId) {
      return NextResponse.json({ error: 'ID de solicitud requerido.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const targetEstado = String(body.estado || '').trim().toUpperCase() as RotuloEstado;
    if (!VALID_ROTULO_ESTADOS.has(targetEstado)) {
      return NextResponse.json({ error: 'Estado destino inválido.' }, { status: 400 });
    }

    const { data: solicitud, error: fetchErr } = await auth.portalAdmin
      .from('solicitudes_rotulo_agencia')
      .select('*')
      .eq('id', cleanId)
      .maybeSingle();

    if (fetchErr || !solicitud) {
      return NextResponse.json({ error: 'Aviso de agencia no encontrado.' }, { status: 404 });
    }

    const evidencesMap = await fetchEvidencesBySolicitudIds(auth.portalAdmin, [solicitud.id]);
    const evidences = evidencesMap.get(solicitud.id) || [];
    const embalajeCount = evidences.filter((e) => e.tipo === 'EMBALAJE').length;
    const boletaCount = evidences.filter((e) => e.tipo === 'BOLETA').length;

    const motivoObservacion = String(body.motivo_observacion || '').trim().slice(0, 300);
    const bultosReales =
      body.bultos_reales !== undefined && body.bultos_reales !== null
        ? Number(body.bultos_reales)
        : undefined;
    const notasEmbalaje =
      body.notas_embalaje !== undefined
        ? String(body.notas_embalaje || '').trim().slice(0, 300)
        : undefined;

    const numeroOrden =
      body.numero_orden !== undefined ? cleanUpper(body.numero_orden, 60) : undefined;
    const codigoOrden =
      body.codigo_orden !== undefined ? cleanUpper(body.codigo_orden, 40) : undefined;
    const codigoRecojo =
      body.codigo_recojo !== undefined ? cleanUpper(body.codigo_recojo, 40) : undefined;
    const notasDespacho =
      body.notas_despacho !== undefined
        ? String(body.notas_despacho || '').trim().slice(0, 300)
        : undefined;

    const transition = validateStaffTransition({
      solicitud,
      targetEstado,
      actorRole: auth.role,
      actorUserId: auth.user.id,
      perms: auth.rotulosPermissions,
      motivoObservacion,
      bultosReales,
      numeroOrden,
      codigoOrden,
      codigoRecojo,
      embalajeEvidenceCount: embalajeCount,
      boletaEvidenceCount: boletaCount,
    });

    if (!transition.ok) {
      return NextResponse.json({ error: transition.error }, { status: transition.status });
    }

    const actorName =
      auth.internalProfile?.nombre_completo ||
      (typeof auth.user.user_metadata?.nombre_completo === 'string'
        ? auth.user.user_metadata.nombre_completo
        : auth.email);

    const nowIso = new Date().toISOString();
    const updates: Record<string, unknown> = {
      estado: targetEstado,
      actualizado_en: nowIso,
    };

    if (targetEstado === 'OBSERVADO') {
      updates.observado_por_id = auth.user.id;
      updates.observado_por_nombre = actorName;
      updates.observado_en = nowIso;
      updates.motivo_observacion = motivoObservacion;
    } else if (targetEstado === 'EN_PREPARACION') {
      updates.motivo_observacion = null;
      if (!transition.isReversion) {
        updates.preparado_por_id = auth.user.id;
        updates.preparado_por_nombre = actorName;
        updates.preparado_en = nowIso;
      }
    } else if (targetEstado === 'EMBALADO') {
      if (!transition.isReversion) {
        updates.embalado_por_id = auth.user.id;
        updates.embalado_por_nombre = actorName;
        updates.embalado_en = nowIso;
        updates.bultos_reales = bultosReales ?? solicitud.bultos_reales;
        if (notasEmbalaje !== undefined) {
          updates.notas_embalaje = notasEmbalaje || null;
        }
      }
    } else if (targetEstado === 'DESPACHADO') {
      updates.despachado_por_id = auth.user.id;
      updates.despachado_por_nombre = actorName;
      updates.despachado_en = nowIso;
      updates.numero_orden = numeroOrden ?? solicitud.numero_orden;
      updates.codigo_orden = (codigoOrden ?? solicitud.codigo_orden) || null;
      updates.codigo_recojo = codigoRecojo ?? solicitud.codigo_recojo;
      if (notasDespacho !== undefined) {
        updates.notas_despacho = notasDespacho || null;
      }
    } else if (targetEstado === 'ANULADO') {
      updates.anulado_en = nowIso;
      updates.anulado_por_email = auth.email;
    }

    const { data: updated, error: updErr } = await auth.portalAdmin
      .from('solicitudes_rotulo_agencia')
      .update(updates)
      .eq('id', solicitud.id)
      .eq('estado', solicitud.estado)
      .select('*')
      .maybeSingle();

    if (updErr) {
      return NextResponse.json(
        { error: `No se pudo actualizar el estado: ${updErr.message}` },
        { status: 500 }
      );
    }

    if (!updated) {
      return NextResponse.json(
        {
          error:
            'Otro usuario modificó el estado de esta solicitud al mismo tiempo. Actualiza la bandeja.',
        },
        { status: 409 }
      );
    }

    await logRotuloAuditEvent(auth.portalAdmin, {
      usuarioEmail: auth.email,
      nombreCliente: updated.cliente_nombre,
      tipoEvento: `ROTULO_ESTADO_${targetEstado}`,
      detalles: {
        solicitud_id: updated.id,
        codigo_solicitud: updated.codigo_solicitud,
        estado_anterior: solicitud.estado,
        estado_nuevo: targetEstado,
        es_reversion: transition.isReversion,
        actor_nombre: actorName,
      },
    });

    return NextResponse.json({
      ok: true,
      item: {
        ...updated,
        evidencias: evidences,
      },
      mensaje: `Aviso ${updated.codigo_solicitud} actualizado a ${targetEstado}.`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error al cambiar el estado del aviso';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
