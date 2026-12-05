import { NextResponse } from 'next/server';
import { requireAuthSession } from '@/lib/supabase/auth-guard';
import {
  fetchEvidencesBySolicitudIds,
  logRotuloAuditEvent,
  resolveClientePortalByEmail,
} from '@/lib/rotulos/clientScope';
import {
  canClientMutateEstado,
  validateAndNormalizeSolicitud,
} from '@/lib/rotulos/validation';
import type { RotuloEstado } from '@/lib/rotulos/types';

export const dynamic = 'force-dynamic';

async function loadAuthorizedSolicitud(
  req: Request,
  id: string
): Promise<
  | {
      ok: true;
      auth: Extract<Awaited<ReturnType<typeof requireAuthSession>>, { ok: true }>;
      solicitud: any;
    }
  | { ok: false; response: NextResponse }
> {
  const auth = await requireAuthSession(req);
  if (!auth.ok) return { ok: false, response: auth.response };

  const cleanId = String(id || '').trim();
  if (!cleanId) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'ID de solicitud requerido.' }, { status: 400 }),
    };
  }

  const { data: solicitud, error } = await auth.portalAdmin
    .from('solicitudes_rotulo_agencia')
    .select('*')
    .eq('id', cleanId)
    .maybeSingle();

  if (error || !solicitud) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Aviso de agencia no encontrado.' }, { status: 404 }),
    };
  }

  if (auth.role === 'cliente') {
    const cliente = await resolveClientePortalByEmail(auth.portalAdmin, auth.email);
    if (!cliente || !cliente.activo || solicitud.cliente_id !== cliente.id) {
      return {
        ok: false,
        response: NextResponse.json({ error: 'No tienes acceso a este aviso.' }, { status: 403 }),
      };
    }
  }

  return { ok: true, auth, solicitud };
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const loaded = await loadAuthorizedSolicitud(req, id);
    if (!loaded.ok) return loaded.response;

    const evidencesMap = await fetchEvidencesBySolicitudIds(loaded.auth.portalAdmin, [loaded.solicitud.id]);
    return NextResponse.json({
      ok: true,
      item: {
        ...loaded.solicitud,
        evidencias: evidencesMap.get(loaded.solicitud.id) || [],
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error al obtener el aviso';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const loaded = await loadAuthorizedSolicitud(req, id);
    if (!loaded.ok) return loaded.response;

    const { auth, solicitud } = loaded;
    const isSuper = auth.role === 'superadmin';

    if (auth.role === 'interno') {
      return NextResponse.json(
        { error: 'Los colaboradores internos deben usar las acciones de estado o solicitar corrección (Observado) al cliente.' },
        { status: 403 }
      );
    }

    if (!isSuper && !canClientMutateEstado(solicitud.estado as RotuloEstado)) {
      return NextResponse.json(
        {
          error:
            'Este aviso ya fue pasado a preparación o embalado por AMEX y pasó a modo solo lectura.',
        },
        { status: 409 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const validated = validateAndNormalizeSolicitud({
      ...solicitud,
      ...body,
    });
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const wasObserved = solicitud.estado === 'OBSERVADO';

    const updatePayload: Record<string, unknown> = {
      ...validated.data,
      actualizado_en: nowIso,
    };

    if (wasObserved) {
      updatePayload.estado = 'PENDIENTE';
      updatePayload.motivo_observacion = null;
    }

    let updQuery = auth.portalAdmin
      .from('solicitudes_rotulo_agencia')
      .update(updatePayload)
      .eq('id', solicitud.id);

    if (!isSuper) {
      updQuery = updQuery.in('estado', ['PENDIENTE', 'OBSERVADO']);
    }

    const { data: updated, error: updErr } = await updQuery.select('*').maybeSingle();

    if (updErr) {
      return NextResponse.json(
        { error: `Error al actualizar el aviso: ${updErr.message}` },
        { status: 500 }
      );
    }

    if (!updated) {
      return NextResponse.json(
        {
          error:
            'El aviso cambió de estado justo antes de guardar (ya está en preparación por AMEX).',
        },
        { status: 409 }
      );
    }

    await logRotuloAuditEvent(auth.portalAdmin, {
      usuarioEmail: auth.email,
      nombreCliente: updated.cliente_nombre,
      tipoEvento: wasObserved ? 'CORREGIR_AVISO_OBSERVADO' : 'EDITAR_AVISO_AGENCIA',
      detalles: {
        solicitud_id: updated.id,
        codigo_solicitud: updated.codigo_solicitud,
      },
    });

    const evidencesMap = await fetchEvidencesBySolicitudIds(auth.portalAdmin, [updated.id]);

    return NextResponse.json({
      ok: true,
      item: {
        ...updated,
        evidencias: evidencesMap.get(updated.id) || [],
      },
      mensaje: wasObserved
        ? `Aviso ${updated.codigo_solicitud} corregido y enviado nuevamente a Pendiente.`
        : `Aviso ${updated.codigo_solicitud} actualizado.`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error al actualizar el aviso';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const loaded = await loadAuthorizedSolicitud(req, id);
    if (!loaded.ok) return loaded.response;

    const { auth, solicitud } = loaded;
    const isSuper = auth.role === 'superadmin';

    if (auth.role === 'interno') {
      return NextResponse.json(
        { error: 'Solo el cliente o Gerencia pueden anular avisos.' },
        { status: 403 }
      );
    }

    if (!canClientMutateEstado(solicitud.estado as RotuloEstado)) {
      return NextResponse.json(
        {
          error:
            'No puedes anular este aviso porque AMEX ya lo pasó a preparación o embalaje.',
        },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    let cancelQuery = auth.portalAdmin
      .from('solicitudes_rotulo_agencia')
      .update({
        estado: 'ANULADO',
        anulado_en: nowIso,
        anulado_por_email: auth.email,
        actualizado_en: nowIso,
      })
      .eq('id', solicitud.id);

    if (!isSuper) {
      cancelQuery = cancelQuery.in('estado', ['PENDIENTE', 'OBSERVADO']);
    } else {
      cancelQuery = cancelQuery.in('estado', ['PENDIENTE', 'OBSERVADO']);
    }

    const { data: updated, error: updErr } = await cancelQuery.select('*').maybeSingle();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }
    if (!updated) {
      return NextResponse.json(
        { error: 'El aviso ya pasó a preparación por AMEX y no puede anularse.' },
        { status: 409 }
      );
    }

    await logRotuloAuditEvent(auth.portalAdmin, {
      usuarioEmail: auth.email,
      nombreCliente: updated.cliente_nombre,
      tipoEvento: 'ANULAR_AVISO_AGENCIA',
      detalles: {
        solicitud_id: updated.id,
        codigo_solicitud: updated.codigo_solicitud,
      },
    });

    return NextResponse.json({
      ok: true,
      item: { ...updated, evidencias: [] },
      mensaje: `Aviso ${updated.codigo_solicitud} anulado correctamente.`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error al anular el aviso';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
