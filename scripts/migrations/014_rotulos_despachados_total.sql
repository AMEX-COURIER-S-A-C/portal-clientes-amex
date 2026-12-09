-- Migración 014: Conteo histórico total de Despachados en get_rotulos_agencia_stats

CREATE OR REPLACE FUNCTION public.get_rotulos_agencia_stats(
  p_cliente_id uuid DEFAULT NULL,
  p_today_start timestamptz DEFAULT (date_trunc('day', now() AT TIME ZONE 'America/Lima') AT TIME ZONE 'America/Lima'),
  p_cutoff_24h timestamptz DEFAULT (now() - interval '24 hours')
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'pendientes',     COUNT(*) FILTER (WHERE estado = 'PENDIENTE'),
    'enPreparacion',  COUNT(*) FILTER (WHERE estado = 'EN_PREPARACION'),
    'despachados',    COUNT(*) FILTER (WHERE estado = 'DESPACHADO'),
    'anulados',       COUNT(*) FILTER (WHERE estado = 'ANULADO'),
    'rezagados24h',   COUNT(*) FILTER (WHERE estado IN ('PENDIENTE', 'EN_PREPARACION') AND creado_en <= p_cutoff_24h)
  )
  FROM public.solicitudes_rotulo_agencia
  WHERE (p_cliente_id IS NULL OR cliente_id = p_cliente_id);
$$;

REVOKE ALL ON FUNCTION public.get_rotulos_agencia_stats(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_rotulos_agencia_stats(uuid, timestamptz, timestamptz) TO service_role;
