import type { SupabaseClient } from '@supabase/supabase-js';
import type { RotulosStats } from './types';

const FALLBACK_OPEN_ROTULO_ESTADOS = ['PENDIENTE', 'EN_PREPARACION'] as const;

export interface FetchRotulosStatsParams {
  scopedClienteId: string | null;
  todayStartIso: string;
  cutoff24hIso: string;
}

function isRpcStatsPayload(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && 'pendientes' in value);
}

/**
 * Obtiene los contadores operativos de solicitudes_rotulo_agencia en 1 sola llamada RPC
 * (reemplaza múltiples HEAD requests paralelos en Supabase Edge), con fallback seguro si la función no existe.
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
        enPreparacion: Number(data.enPreparacion) || 0,
        despachados: Number(data.despachados ?? data.despachadosHoy) || 0,
        anulados: Number(data.anulados) || 0,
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

  const [pendRes, prepRes, despRes, anulRes, rezRes] = await Promise.all([
    buildCountQuery().eq('estado', 'PENDIENTE'),
    buildCountQuery().eq('estado', 'EN_PREPARACION'),
    buildCountQuery().eq('estado', 'DESPACHADO'),
    buildCountQuery().eq('estado', 'ANULADO'),
    buildCountQuery().in('estado', [...FALLBACK_OPEN_ROTULO_ESTADOS]).lte('creado_en', cutoff24hIso),
  ]);

  return {
    pendientes: pendRes.count ?? 0,
    enPreparacion: prepRes.count ?? 0,
    despachados: despRes.count ?? 0,
    anulados: anulRes.count ?? 0,
    rezagados24h: rezRes.count ?? 0,
  };
}
