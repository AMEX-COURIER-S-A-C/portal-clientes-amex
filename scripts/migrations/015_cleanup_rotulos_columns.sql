-- Migración 015: Limpieza de columnas obsoletas en solicitudes_rotulo_agencia
-- 1) Migra referencia_cliente -> observaciones_cliente sin pérdida de datos y elimina referencia_cliente
-- 2) Elimina las 4 columnas legado del estado retirado OBSERVADO

UPDATE public.solicitudes_rotulo_agencia
SET observaciones_cliente = CASE
  WHEN NULLIF(TRIM(COALESCE(observaciones_cliente, '')), '') IS NULL
    THEN NULLIF(TRIM(referencia_cliente), '')
  WHEN NULLIF(TRIM(COALESCE(referencia_cliente, '')), '') IS NULL
    THEN NULLIF(TRIM(observaciones_cliente), '')
  WHEN TRIM(observaciones_cliente) = TRIM(referencia_cliente)
    THEN TRIM(observaciones_cliente)
  ELSE TRIM(referencia_cliente) || ' · ' || TRIM(observaciones_cliente)
END
WHERE NULLIF(TRIM(COALESCE(referencia_cliente, '')), '') IS NOT NULL;

DROP INDEX IF EXISTS public.idx_sol_rotulo_referencia_trgm;

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_observaciones_trgm
  ON public.solicitudes_rotulo_agencia USING gin (observaciones_cliente gin_trgm_ops);

ALTER TABLE public.solicitudes_rotulo_agencia
  DROP COLUMN IF EXISTS referencia_cliente,
  DROP COLUMN IF EXISTS observado_por_id,
  DROP COLUMN IF EXISTS observado_por_nombre,
  DROP COLUMN IF EXISTS observado_en,
  DROP COLUMN IF EXISTS motivo_observacion;
