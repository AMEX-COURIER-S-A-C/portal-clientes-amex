import type { SupabaseClient } from '@supabase/supabase-js';
import type { RotulosStats } from './types';

const FALLBACK_OPEN_ROTULO_ESTADOS = ['PENDIENTE', 'OBSERVADO', 'EN_PREPARACION', 'EMBALADO'] as const;

export interface FetchRotulosStatsParams {
  scopedClienteId: string | null;
  todayStartIso: string;
  cutoff24hIso: string;
}

function isRpcStatsPayload(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && 'pendientes' in value);
}

/**
 * Obtiene los 6 contadores operativos de solicitudes_rotulo_agencia en 1 sola llamada RPC
 * (reemplaza 6 HEAD requests paralelos en Supabase Edge), con fallback seguro si la función no existe.
 */
export async function fetchRotulosStats(
  portalAdmin: SupabaseClient,
  { scopedClienteId, todayStartIso, cutoff24hIso }: FetchRotulosStatsParams
): Promise<RotulosStats> {
  if (typeof (portalAdmin as unknown as { rpc?: unknown }).rpc === 'function') {
    const { data, error } = await portalAdmin.rpc('get_rotulos_agencia_stats', {
      p_cliente_id: scopedClienteId,
      p_today_start: todayStartIso,
      p_cutoff_24h: cutoff24hIso,
    });

    if (!error && isRpcStatsPayload(data)) {
      return {
        pendientes: Number(data.pendientes) || 0,
        observados: Number(data.observados) || 0,
        enPreparacion: Number(data.enPreparacion) || 0,
        embalados: Number(data.embalados) || 0,
        despachadosHoy: Number(data.despachadosHoy) || 0,
        rezagados24h: Number(data.rezagados24h) || 0,
      };
    }
  }

  const buildCountQuery = () => {
    const q = portalAdmin
      .from('solicitudes_rotulo_agencia')
      .select('id', { count: 'exact', head: true });
    return scopedClienteId ? q.eq('cliente_id', scopedClienteId) : q;
  };

  const [pendRes, obsRes, prepRes, embRes, despHoyRes, rezRes] = await Promise.all([
    buildCountQuery().eq('estado', 'PENDIENTE'),
    buildCountQuery().eq('estado', 'OBSERVADO'),
    buildCountQuery().eq('estado', 'EN_PREPARACION'),
    buildCountQuery().eq('estado', 'EMBALADO'),
    buildCountQuery().eq('estado', 'DESPACHADO').gte('despachado_en', todayStartIso),
    buildCountQuery().in('estado', [...FALLBACK_OPEN_ROTULO_ESTADOS]).lte('creado_en', cutoff24hIso),
  ]);

  return {
    pendientes: pendRes.count ?? 0,
    observados: obsRes.count ?? 0,
    enPreparacion: prepRes.count ?? 0,
    embalados: embRes.count ?? 0,
    despachadosHoy: despHoyRes.count ?? 0,
    rezagados24h: rezRes.count ?? 0,
  };
}
