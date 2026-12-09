-- Migración 013: Simplificación del módulo Rótulos y Boletas de Agencia a 4 estados oficiales
-- Estados vigentes: PENDIENTE, EN_PREPARACION, DESPACHADO, ANULADO
-- (Se eliminan OBSERVADO y EMBALADO; las fotos de embalaje quedan opcionales dentro de EN_PREPARACION y al despachar)

-- 1. Normalizar registros previos si existieran en los estados retirados
UPDATE public.solicitudes_rotulo_agencia
SET estado = 'PENDIENTE',
    actualizado_en = now()
WHERE estado = 'OBSERVADO';

UPDATE public.solicitudes_rotulo_agencia
SET estado = 'EN_PREPARACION',
    actualizado_en = now()
WHERE estado = 'EMBALADO';

-- 2. Reemplazar CHECK constraints para reflejar exactamente los 4 estados
ALTER TABLE public.solicitudes_rotulo_agencia
  DROP CONSTRAINT IF EXISTS solicitudes_rotulo_agencia_estado_check,
  DROP CONSTRAINT IF EXISTS chk_rotulo_observado_motivo,
  DROP CONSTRAINT IF EXISTS chk_rotulo_embalado_bultos,
  DROP CONSTRAINT IF EXISTS chk_rotulo_despachado_bultos;

ALTER TABLE public.solicitudes_rotulo_agencia
  ADD CONSTRAINT solicitudes_rotulo_agencia_estado_check
    CHECK (estado IN ('PENDIENTE', 'EN_PREPARACION', 'DESPACHADO', 'ANULADO')),
  ADD CONSTRAINT chk_rotulo_despachado_bultos
    CHECK (estado <> 'DESPACHADO' OR (bultos_reales IS NOT NULL AND bultos_reales >= 1));

-- 3. Actualizar RPC get_rotulos_agencia_stats para los 4 estados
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
    'despachadosHoy', COUNT(*) FILTER (WHERE estado = 'DESPACHADO' AND despachado_en >= p_today_start),
    'anulados',       COUNT(*) FILTER (WHERE estado = 'ANULADO'),
    'rezagados24h',   COUNT(*) FILTER (WHERE estado IN ('PENDIENTE', 'EN_PREPARACION') AND creado_en <= p_cutoff_24h)
  )
  FROM public.solicitudes_rotulo_agencia
  WHERE (p_cliente_id IS NULL OR cliente_id = p_cliente_id);
$$;

REVOKE ALL ON FUNCTION public.get_rotulos_agencia_stats(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_rotulos_agencia_stats(uuid, timestamptz, timestamptz) TO service_role;
