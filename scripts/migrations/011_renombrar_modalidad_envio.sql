-- ============================================================================
-- MIGRACIÓN 011: ESTANDARIZAR MODALIDAD DE ENVÍO (TERRESTRE / AÉREO) PARA TODAS LAS AGENCIAS
-- ============================================================================
-- Renombra shalom_modalidad -> modalidad_envio en public.solicitudes_rotulo_agencia,
-- normaliza registros previos nulos a TERRESTRE y garantiza CHECK + NOT NULL.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'solicitudes_rotulo_agencia'
      AND column_name = 'shalom_modalidad'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'solicitudes_rotulo_agencia'
      AND column_name = 'modalidad_envio'
  ) THEN
    ALTER TABLE public.solicitudes_rotulo_agencia
      RENAME COLUMN shalom_modalidad TO modalidad_envio;
  END IF;
END $$;

UPDATE public.solicitudes_rotulo_agencia
SET modalidad_envio = 'TERRESTRE'
WHERE modalidad_envio IS NULL
   OR modalidad_envio NOT IN ('TERRESTRE', 'AEREO');

ALTER TABLE public.solicitudes_rotulo_agencia
  ALTER COLUMN modalidad_envio SET DEFAULT 'TERRESTRE',
  ALTER COLUMN modalidad_envio SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.solicitudes_rotulo_agencia'::regclass
      AND conname = 'solicitudes_rotulo_agencia_shalom_modalidad_check'
  ) THEN
    ALTER TABLE public.solicitudes_rotulo_agencia
      DROP CONSTRAINT solicitudes_rotulo_agencia_shalom_modalidad_check;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.solicitudes_rotulo_agencia'::regclass
      AND conname = 'chk_rotulo_modalidad_envio'
  ) THEN
    ALTER TABLE public.solicitudes_rotulo_agencia
      ADD CONSTRAINT chk_rotulo_modalidad_envio
      CHECK (modalidad_envio IN ('TERRESTRE', 'AEREO'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_modalidad_fecha
  ON public.solicitudes_rotulo_agencia (modalidad_envio, creado_en DESC);
