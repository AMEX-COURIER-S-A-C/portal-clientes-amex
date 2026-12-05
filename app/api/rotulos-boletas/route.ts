import { NextResponse } from 'next/server';
import { requireAuthSession } from '@/lib/supabase/auth-guard';
import {
  formatLimaDateForInput,
  getLimaDatePresetRange,
  parseLimaDateRangeBound,
} from '@/lib/portal/limaTime';
import {
  fetchEvidencesBySolicitudIds,
  logRotuloAuditEvent,
  resolveClientePortalByEmail,
  sortSolicitudesByUrgencia,
} from '@/lib/rotulos/clientScope';
import {
  OPEN_ROTULO_ESTADOS,
  sanitizeSearchForPostgrest,
  VALID_AGENCIA_CARRIERS,
  VALID_ROTULO_ESTADOS,
  validateAndNormalizeSolicitud,
} from '@/lib/rotulos/validation';
import type {
  AgenciaCarrier,
  RotuloEstado,
  RotuloFechaTipo,
  RotulosStats,
  RotuloSortMode,
  RotuloVistaMode,
  SolicitudRotuloAgencia,
} from '@/lib/rotulos/types';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const auth = await requireAuthSession(req);
    if (!auth.ok) return auth.response;

    const { role, email, portalAdmin } = auth;
    const isStaffOrAdmin = role === 'superadmin' || role === 'interno';

    const { searchParams } = new URL(req.url);
    const requestedScope = searchParams.get('scope') === 'operacion' ? 'operacion' : 'cliente';
    const effectiveScope = isStaffOrAdmin && requestedScope === 'operacion' ? 'operacion' : 'cliente';

    let scopedClienteId: string | null = null;
    if (effectiveScope === 'cliente') {
      if (role === 'cliente') {
        const cliente = await resolveClientePortalByEmail(portalAdmin, email);
        if (!cliente || !cliente.activo) {
          return NextResponse.json(
            { error: 'Tu cuenta de cliente no está activa o no existe en el directorio.' },
            { status: 403 }
          );
        }
        scopedClienteId = cliente.id;
      } else {
        const reqClienteId = (searchParams.get('clienteId') || '').trim();
        scopedClienteId = reqClienteId || null;
      }
    } else {
      const reqClienteId = (searchParams.get('clienteId') || '').trim();
      scopedClienteId = reqClienteId || null;
    }

    const vista: RotuloVistaMode =
      searchParams.get('vista') === 'historial' ? 'historial' : 'bandeja';
    const estadoParam = (searchParams.get('estado') || 'TODOS').trim().toUpperCase();
    const agenciaParam = (searchParams.get('agencia') || 'TODAS').trim().toUpperCase();
    const modalidadParam = (searchParams.get('modalidad') || 'TODAS').trim().toUpperCase();
    const fechaTipo: RotuloFechaTipo =
      searchParams.get('fechaTipo') === 'despachado_en' ? 'despachado_en' : 'creado_en';
    const datePreset = (searchParams.get('datePreset') || '').trim();
    const rawDesde = (searchParams.get('fechaDesde') || '').trim();
    const rawHasta = (searchParams.get('fechaHasta') || '').trim();
    const onlyRezagados = searchParams.get('rezagados') === '1';
    const searchClean = sanitizeSearchForPostgrest(searchParams.get('q'));
    const sortParam = (searchParams.get('sort') || 'recientes').trim() as RotuloSortMode;
    const page = Math.max(1, Number(searchParams.get('page') || 1) || 1);
    const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit') || 25) || 25));
    const includeClientes = searchParams.get('includeClientes') === '1' && isStaffOrAdmin;

    const now = new Date();
    const todayLimaYmd = formatLimaDateForInput(now);
    const todayStartIso = parseLimaDateRangeBound(todayLimaYmd, 'start') || now.toISOString();
    const cutoff24hIso = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

    let query = portalAdmin
      .from('solicitudes_rotulo_agencia')
      .select('*', { count: 'exact' });

    if (scopedClienteId) {
      query = query.eq('cliente_id', scopedClienteId);
    }

    // Separación operativa: Bandeja (Abiertos + Despachados hoy) vs Historial (rango Lima)
    if (vista === 'bandeja' && estadoParam === 'TODOS' && !onlyRezagados && !searchClean) {
      query = query.or(
        `estado.in.(${OPEN_ROTULO_ESTADOS.join(',')}),and(estado.eq.DESPACHADO,despachado_en.gte.${todayStartIso})`
      );
    } else if (vista === 'historial') {
      let effectiveDesde = rawDesde;
      let effectiveHasta = rawHasta;
      if (datePreset && datePreset !== 'custom' && datePreset !== 'all') {
        const range = getLimaDatePresetRange(datePreset, now);
        effectiveDesde = range.desde;
        effectiveHasta = range.hasta;
      }

      const startIso = parseLimaDateRangeBound(effectiveDesde, 'start');
      const endIso = parseLimaDateRangeBound(effectiveHasta, 'end');
      if (startIso) {
        query = query.gte(fechaTipo, startIso);
      }
      if (endIso) {
        query = query.lte(fechaTipo, endIso);
      }
    }

    if (onlyRezagados) {
      query = query.in('estado', OPEN_ROTULO_ESTADOS).lte('creado_en', cutoff24hIso);
    } else if (estadoParam === 'ABIERTOS') {
      query = query.in('estado', OPEN_ROTULO_ESTADOS);
    } else if (estadoParam !== 'TODOS' && VALID_ROTULO_ESTADOS.has(estadoParam as RotuloEstado)) {
      query = query.eq('estado', estadoParam);
    }

    if (agenciaParam !== 'TODAS' && VALID_AGENCIA_CARRIERS.has(agenciaParam as AgenciaCarrier)) {
      query = query.eq('agencia_carrier', agenciaParam);
    }

    if (modalidadParam === 'TERRESTRE' || modalidadParam === 'AEREO') {
      query = query.eq('agencia_carrier', 'SHALOM').eq('shalom_modalidad', modalidadParam);
    }

    if (searchClean) {
      query = query.or(
        [
          `codigo_solicitud.ilike.%${searchClean}%`,
          `destinatario_nombre.ilike.%${searchClean}%`,
          `destinatario_dni.ilike.%${searchClean}%`,
          `destinatario_celular.ilike.%${searchClean}%`,
          `numero_orden.ilike.%${searchClean}%`,
          `codigo_orden.ilike.%${searchClean}%`,
          `codigo_recojo.ilike.%${searchClean}%`,
          `shalom_agencia_nombre.ilike.%${searchClean}%`,
          `referencia_cliente.ilike.%${searchClean}%`,
          `cliente_nombre.ilike.%${searchClean}%`,
        ].join(',')
      );
    }

    const orderColumn = vista === 'historial' && fechaTipo === 'despachado_en' ? 'despachado_en' : 'creado_en';
    const ascending = sortParam === 'antiguos';
    query = query.order(orderColumn, { ascending, nullsFirst: false });

    const from = (page - 1) * limit;
    const to = from + limit - 1;
    query = query.range(from, to);

    // Contadores rápidos (respetando el cliente si es vista de cliente)
    const buildCountQuery = () => {
      const q = portalAdmin
        .from('solicitudes_rotulo_agencia')
        .select('id', { count: 'exact', head: true });
      return scopedClienteId ? q.eq('cliente_id', scopedClienteId) : q;
    };

    const [
      mainRes,
      pendRes,
      obsRes,
      prepRes,
      embRes,
      despHoyRes,
      rezRes,
      clientesRes,
    ] = await Promise.all([
      query,
      buildCountQuery().eq('estado', 'PENDIENTE'),
      buildCountQuery().eq('estado', 'OBSERVADO'),
      buildCountQuery().eq('estado', 'EN_PREPARACION'),
      buildCountQuery().eq('estado', 'EMBALADO'),
      buildCountQuery().eq('estado', 'DESPACHADO').gte('despachado_en', todayStartIso),
      buildCountQuery().in('estado', OPEN_ROTULO_ESTADOS).lte('creado_en', cutoff24hIso),
      includeClientes
        ? portalAdmin
            .from('clientes_portal')
            .select('id, nombre_completo, email, activo')
            .eq('activo', true)
            .order('nombre_completo', { ascending: true })
        : Promise.resolve({ data: null }),
    ]);

    if (mainRes.error) {
      return NextResponse.json(
        { error: `Error consultando avisos de agencia: ${mainRes.error.message}` },
        { status: 500 }
      );
    }

    let items = (mainRes.data || []) as SolicitudRotuloAgencia[];
    if (sortParam === 'urgencia') {
      items = sortSolicitudesByUrgencia(items);
    }

    const evidencesMap = await fetchEvidencesBySolicitudIds(
      portalAdmin,
      items.map((it) => it.id)
    );

    const enriched = items.map((it) => ({
      ...it,
      evidencias: evidencesMap.get(it.id) || [],
    }));

    const stats: RotulosStats = {
      pendientes: pendRes.count ?? 0,
      observados: obsRes.count ?? 0,
      enPreparacion: prepRes.count ?? 0,
      embalados: embRes.count ?? 0,
      despachadosHoy: despHoyRes.count ?? 0,
      rezagados24h: rezRes.count ?? 0,
    };

    return NextResponse.json({
      ok: true,
      items: enriched,
      total: mainRes.count ?? enriched.length,
      page,
      limit,
      stats,
      clientes: clientesRes.data || undefined,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error al consultar Rótulos y Boletas';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuthSession(req);
    if (!auth.ok) return auth.response;

    const { role, email, portalAdmin, rotulosPermissions } = auth;
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    let clienteId = '';
    let clienteNombre = '';

    if (role === 'cliente') {
      const cliente = await resolveClientePortalByEmail(portalAdmin, email);
      if (!cliente || !cliente.activo) {
        return NextResponse.json(
          { error: 'Tu cuenta de cliente no está activa para crear avisos.' },
          { status: 403 }
        );
      }
      clienteId = cliente.id;
      clienteNombre = cliente.nombre_completo;
    } else {
      const isAuthorizedStaff =
        role === 'superadmin' || (role === 'interno' && rotulosPermissions.puedePreparar);
      if (!isAuthorizedStaff) {
        return NextResponse.json(
          { error: 'No tienes permisos para registrar avisos de agencia en nombre de un cliente.' },
          { status: 403 }
        );
      }
      const targetClienteId = String(body.cliente_id || '').trim();
      if (!targetClienteId) {
        return NextResponse.json(
          { error: 'Selecciona el cliente del portal al que pertenece el aviso.' },
          { status: 400 }
        );
      }
      const { data: clienteRow, error: cliErr } = await portalAdmin
        .from('clientes_portal')
        .select('id, nombre_completo, activo')
        .eq('id', targetClienteId)
        .maybeSingle();

      if (cliErr || !clienteRow || clienteRow.activo === false) {
        return NextResponse.json({ error: 'Cliente no encontrado o inactivo.' }, { status: 404 });
      }
      clienteId = clienteRow.id;
      clienteNombre = clienteRow.nombre_completo;
    }

    const validated = validateAndNormalizeSolicitud(body);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const { data: inserted, error: insertErr } = await portalAdmin
      .from('solicitudes_rotulo_agencia')
      .insert({
        codigo_solicitud: '', // Asignado atómicamente por trigger ROT-YYYY-NNNN
        cliente_id: clienteId,
        cliente_nombre: clienteNombre,
        creado_por_email: email,
        estado: 'PENDIENTE',
        ...validated.data,
        creado_en: nowIso,
        actualizado_en: nowIso,
      })
      .select('*')
      .single();

    if (insertErr || !inserted) {
      return NextResponse.json(
        { error: `No se pudo crear el aviso de agencia: ${insertErr?.message || 'Error desconocido'}` },
        { status: 500 }
      );
    }

    await logRotuloAuditEvent(portalAdmin, {
      usuarioEmail: email,
      nombreCliente: clienteNombre,
      tipoEvento: 'CREAR_AVISO_AGENCIA',
      detalles: {
        solicitud_id: inserted.id,
        codigo_solicitud: inserted.codigo_solicitud,
        agencia_carrier: inserted.agencia_carrier,
        shalom_ter_id: inserted.shalom_ter_id,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        item: { ...inserted, evidencias: [] },
        mensaje: `Aviso ${inserted.codigo_solicitud} registrado en estado Pendiente.`,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error al crear aviso de agencia';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
