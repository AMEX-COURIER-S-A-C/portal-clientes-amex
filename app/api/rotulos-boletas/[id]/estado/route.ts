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
    const soloEmbalaje = body.solo_embalaje === true;
    const targetEstado = String(body.estado || '').trim().toUpperCase() as RotuloEstado;
    if (!soloEmbalaje && !VALID_ROTULO_ESTADOS.has(targetEstado)) {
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

    const actorName =
      auth.internalProfile?.nombre_completo ||
      (typeof auth.user.user_metadata?.nombre_completo === 'string'
        ? auth.user.user_metadata.nombre_completo
        : auth.email);

    const nowIso = new Date().toISOString();

    // Actualización de bultos y notas de embalaje dentro de EN_PREPARACION sin cambiar estado
    if (soloEmbalaje) {
      if (auth.role !== 'superadmin' && auth.role !== 'interno') {
        return NextResponse.json(
          { error: 'Solo personal autorizado de AMEX puede registrar bultos y embalaje.' },
          { status: 403 }
        );
      }
      if (
        auth.role !== 'superadmin' &&
        !auth.rotulosPermissions.puedeEmbalar &&
        !auth.rotulosPermissions.puedeDespachar
      ) {
        return NextResponse.json(
          { error: 'No tienes permiso para registrar embalaje ni bultos.' },
          { status: 403 }
        );
      }
      if (solicitud.estado !== 'EN_PREPARACION') {
        return NextResponse.json(
          { error: 'Solo puedes guardar embalaje cuando el aviso está En Preparación.' },
          { status: 409 }
        );
      }
      const bultos = Number(bultosReales ?? solicitud.bultos_reales ?? 0);
      if (!Number.isInteger(bultos) || bultos < 1 || bultos > 500) {
        return NextResponse.json(
          { error: 'Ingresa la cantidad real de bultos/cajas (mínimo 1).' },
          { status: 400 }
        );
      }

      const embalajeUpdates: Record<string, unknown> = {
        bultos_reales: bultos,
        embalado_por_id: auth.user.id,
        embalado_por_nombre: actorName,
        embalado_en: nowIso,
        actualizado_en: nowIso,
      };
      if (notasEmbalaje !== undefined) {
        embalajeUpdates.notas_embalaje = notasEmbalaje || null;
      }

      const { data: updatedEmbalaje, error: embErr } = await auth.portalAdmin
        .from('solicitudes_rotulo_agencia')
        .update(embalajeUpdates)
        .eq('id', solicitud.id)
        .eq('estado', 'EN_PREPARACION')
        .select('*')
        .maybeSingle();

      if (embErr || !updatedEmbalaje) {
        return NextResponse.json(
          { error: embErr?.message || 'No se pudo guardar el embalaje en este momento.' },
          { status: embErr ? 500 : 409 }
        );
      }

      await logRotuloAuditEvent(auth.portalAdmin, {
        usuarioEmail: auth.email,
        nombreCliente: updatedEmbalaje.cliente_nombre,
        tipoEvento: 'ACTUALIZAR_EMBALAJE_ROTULO',
        detalles: {
          solicitud_id: updatedEmbalaje.id,
          codigo_solicitud: updatedEmbalaje.codigo_solicitud,
          bultos_reales: bultos,
          actor_nombre: actorName,
        },
      });

      return NextResponse.json({
        ok: true,
        item: {
          ...updatedEmbalaje,
          evidencias: evidences,
        },
        mensaje: `Embalaje y bultos guardados en ${updatedEmbalaje.codigo_solicitud}.`,
      });
    }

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

    const updates: Record<string, unknown> = {
      estado: targetEstado,
      actualizado_en: nowIso,
    };

    if (targetEstado === 'PENDIENTE') {
      updates.motivo_observacion = motivoObservacion || null;
      if (motivoObservacion) {
        updates.observado_por_id = auth.user.id;
        updates.observado_por_nombre = actorName;
        updates.observado_en = nowIso;
      } else {
        updates.observado_por_id = null;
        updates.observado_por_nombre = null;
        updates.observado_en = null;
      }
    } else if (targetEstado === 'EN_PREPARACION') {
      updates.motivo_observacion = null;
      if (!transition.isReversion) {
        updates.preparado_por_id = auth.user.id;
        updates.preparado_por_nombre = actorName;
        updates.preparado_en = nowIso;
      }
    } else if (targetEstado === 'DESPACHADO') {
      const resolvedBultos = bultosReales ?? solicitud.bultos_reales;
      updates.bultos_reales = resolvedBultos;
      if (notasEmbalaje !== undefined) {
        updates.notas_embalaje = notasEmbalaje || null;
      }
      if (!solicitud.embalado_en) {
        updates.embalado_por_id = auth.user.id;
        updates.embalado_por_nombre = actorName;
        updates.embalado_en = nowIso;
      }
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
