-- ============================================================================
-- MIGRACIÓN 010: MÓDULO RÓTULOS Y BOLETAS DE AGENCIAS + PERMISOS DE STAFF
-- ============================================================================
-- 1. Extiende public.usuarios_internos con perfil y permisos granulares (fail-closed)
-- 2. Crea public.solicitudes_rotulo_agencia (estados, cadena de custodia, códigos Shalom)
-- 3. Crea public.solicitudes_rotulo_evidencias (fotos embalaje y boletas PDF/imagen en R2)
-- 4. Índices B-tree y GIN (pg_trgm) + RLS estricto
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. PERMISOS GRANULARES EN EQUIPO INTERNO AMEX (usuarios_internos)
-- ----------------------------------------------------------------------------
ALTER TABLE public.usuarios_internos
  ADD COLUMN IF NOT EXISTS rotulos_perfil TEXT NOT NULL DEFAULT 'SIN_ACCESO',
  ADD COLUMN IF NOT EXISTS puede_preparar_rotulos BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS puede_embalar_rotulos BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS puede_despachar_rotulos BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_usuarios_internos_rotulos_perfil'
  ) THEN
    ALTER TABLE public.usuarios_internos
      ADD CONSTRAINT chk_usuarios_internos_rotulos_perfil
      CHECK (rotulos_perfil IN ('SIN_ACCESO', 'ATC_COBRANZA', 'ALMACEN', 'SUPERVISOR', 'PERSONALIZADO'));
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. SECUENCIA Y GENERADOR DE CÓDIGO CORRELATIVO (ROT-YYYY-NNNN)
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.seq_solicitudes_rotulo_codigo START 1;

-- ----------------------------------------------------------------------------
-- 3. TABLA PRINCIPAL: SOLICITUDES / AVISOS DE RÓTULOS Y BOLETAS DE AGENCIAS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.solicitudes_rotulo_agencia (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_solicitud TEXT NOT NULL UNIQUE,
  cliente_id UUID NOT NULL REFERENCES public.clientes_portal(id) ON DELETE RESTRICT,
  cliente_nombre TEXT NOT NULL,
  creado_por_email TEXT NOT NULL,

  estado TEXT NOT NULL DEFAULT 'PENDIENTE' CHECK (
    estado IN ('PENDIENTE', 'OBSERVADO', 'EN_PREPARACION', 'EMBALADO', 'DESPACHADO', 'ANULADO')
  ),

  -- Agencia y destino estructurado
  agencia_carrier TEXT NOT NULL CHECK (
    agencia_carrier IN ('SHALOM', 'OLVA', 'MARVISUR', 'FLORES', 'CRUZ_DEL_SUR', 'OTRA')
  ),
  agencia_otra TEXT,
  shalom_ter_id INTEGER,
  shalom_agencia_nombre TEXT,
  shalom_modalidad TEXT CHECK (shalom_modalidad IS NULL OR shalom_modalidad IN ('TERRESTRE', 'AEREO')),
  departamento TEXT NOT NULL DEFAULT '',
  provincia TEXT NOT NULL DEFAULT '',
  distrito TEXT NOT NULL DEFAULT '',
  direccion_agencia TEXT NOT NULL DEFAULT '',

  -- Datos del destinatario y envío
  destinatario_nombre TEXT NOT NULL,
  destinatario_dni TEXT NOT NULL,
  destinatario_celular TEXT NOT NULL,
  siglas TEXT,
  cajas_estimadas INTEGER NOT NULL DEFAULT 1 CHECK (cajas_estimadas >= 1 AND cajas_estimadas <= 500),
  referencia_cliente TEXT,
  observaciones_cliente TEXT,

  -- Paso de observación (si ATC/Cobranza devuelve el aviso para corrección)
  observado_por_id UUID,
  observado_por_nombre TEXT,
  observado_en TIMESTAMPTZ,
  motivo_observacion TEXT,

  -- Paso 2: En Preparación (ATC/Cobranza valida y habilita en Módulo 8)
  preparado_por_id UUID,
  preparado_por_nombre TEXT,
  preparado_en TIMESTAMPTZ,

  -- Paso 3: Embalado (Almacén sube fotos de embalaje y confirma bultos reales)
  embalado_por_id UUID,
  embalado_por_nombre TEXT,
  embalado_en TIMESTAMPTZ,
  bultos_reales INTEGER,
  notas_embalaje TEXT,

  -- Paso 4: Despachado (Boleta subida + códigos obligatorios para el cliente)
  despachado_por_id UUID,
  despachado_por_nombre TEXT,
  despachado_en TIMESTAMPTZ,
  numero_orden TEXT,
  codigo_orden TEXT,
  codigo_recojo TEXT,
  notas_despacho TEXT,

  -- Puente hacia Módulo 8 (sistema-amex-courier)
  importado_erp_en TIMESTAMPTZ,
  importado_erp_por TEXT,
  erp_lote_id TEXT,

  -- Anulación y marcas de tiempo
  anulado_en TIMESTAMPTZ,
  anulado_por_email TEXT,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Reglas de integridad operativas en PostgreSQL
  CONSTRAINT chk_rotulo_otra_agencia CHECK (
    agencia_carrier <> 'OTRA' OR LENGTH(TRIM(COALESCE(agencia_otra, ''))) > 0
  ),
  CONSTRAINT chk_rotulo_shalom_datos CHECK (
    agencia_carrier <> 'SHALOM' OR LENGTH(TRIM(COALESCE(shalom_agencia_nombre, ''))) > 0
  ),
  CONSTRAINT chk_rotulo_observado_motivo CHECK (
    estado <> 'OBSERVADO' OR LENGTH(TRIM(COALESCE(motivo_observacion, ''))) > 0
  ),
  CONSTRAINT chk_rotulo_embalado_bultos CHECK (
    estado NOT IN ('EMBALADO', 'DESPACHADO') OR (bultos_reales IS NOT NULL AND bultos_reales >= 1)
  ),
  CONSTRAINT chk_rotulo_despachado_codigos CHECK (
    estado <> 'DESPACHADO' OR (
      LENGTH(TRIM(COALESCE(numero_orden, ''))) > 0
      AND LENGTH(TRIM(COALESCE(codigo_recojo, ''))) > 0
      AND (agencia_carrier <> 'SHALOM' OR LENGTH(TRIM(COALESCE(codigo_orden, ''))) > 0)
    )
  )
);

CREATE OR REPLACE FUNCTION public.fn_asignar_codigo_solicitud_rotulo()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  lima_year TEXT;
  next_num BIGINT;
BEGIN
  IF NEW.codigo_solicitud IS NULL OR LENGTH(TRIM(NEW.codigo_solicitud)) = 0 THEN
    lima_year := to_char(timezone('America/Lima', now()), 'YYYY');
    next_num := nextval('public.seq_solicitudes_rotulo_codigo');
    NEW.codigo_solicitud := 'ROT-' || lima_year || '-' || lpad(next_num::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_solicitudes_rotulo_codigo ON public.solicitudes_rotulo_agencia;
CREATE TRIGGER trg_solicitudes_rotulo_codigo
  BEFORE INSERT ON public.solicitudes_rotulo_agencia
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_asignar_codigo_solicitud_rotulo();

REVOKE EXECUTE ON FUNCTION public.fn_asignar_codigo_solicitud_rotulo() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. TABLA DE EVIDENCIAS (FOTOS DE EMBALAJE Y BOLETAS PDF/IMAGEN EN R2)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.solicitudes_rotulo_evidencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitud_id UUID NOT NULL REFERENCES public.solicitudes_rotulo_agencia(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('EMBALAJE', 'BOLETA')),
  r2_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  nombre_archivo TEXT NOT NULL,
  tamano_bytes BIGINT NOT NULL CHECK (tamano_bytes > 0),
  subido_por_id UUID,
  subido_por_email TEXT NOT NULL,
  subido_por_nombre TEXT NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 5. ÍNDICES DE ALTO RENDIMIENTO (FECHAS LIMA + BÚSQUEDA TRIGRAMA pg_trgm)
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_sol_rotulo_cliente_estado_fecha
  ON public.solicitudes_rotulo_agencia (cliente_id, estado, creado_en DESC);

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_estado_fecha
  ON public.solicitudes_rotulo_agencia (estado, creado_en DESC);

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_despachado_en
  ON public.solicitudes_rotulo_agencia (despachado_en DESC)
  WHERE despachado_en IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_agencia_fecha
  ON public.solicitudes_rotulo_agencia (agencia_carrier, creado_en DESC);

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_evidencias_solicitud
  ON public.solicitudes_rotulo_evidencias (solicitud_id, tipo, creado_en ASC);

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_codigo_trgm
  ON public.solicitudes_rotulo_agencia USING gin (codigo_solicitud gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_dest_nombre_trgm
  ON public.solicitudes_rotulo_agencia USING gin (destinatario_nombre gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_dest_dni_trgm
  ON public.solicitudes_rotulo_agencia USING gin (destinatario_dni gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_numero_orden_trgm
  ON public.solicitudes_rotulo_agencia USING gin (numero_orden gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_codigo_orden_trgm
  ON public.solicitudes_rotulo_agencia USING gin (codigo_orden gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_codigo_recojo_trgm
  ON public.solicitudes_rotulo_agencia USING gin (codigo_recojo gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_shalom_agencia_trgm
  ON public.solicitudes_rotulo_agencia USING gin (shalom_agencia_nombre gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_sol_rotulo_referencia_trgm
  ON public.solicitudes_rotulo_agencia USING gin (referencia_cliente gin_trgm_ops);

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) — ACCESO MUTADOR EXCLUSIVO VÍA SERVICE_ROLE
-- ----------------------------------------------------------------------------
ALTER TABLE public.solicitudes_rotulo_agencia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.solicitudes_rotulo_evidencias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Clientes leen sus propias solicitudes de rotulo" ON public.solicitudes_rotulo_agencia;
CREATE POLICY "Clientes leen sus propias solicitudes de rotulo"
  ON public.solicitudes_rotulo_agencia
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.clientes_portal cp
      WHERE cp.id = cliente_id
        AND lower(cp.email) = lower(((SELECT auth.jwt()) ->> 'email'))
    )
    OR lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );

DROP POLICY IF EXISTS "Clientes leen evidencias de sus propias solicitudes" ON public.solicitudes_rotulo_evidencias;
CREATE POLICY "Clientes leen evidencias de sus propias solicitudes"
  ON public.solicitudes_rotulo_evidencias
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.solicitudes_rotulo_agencia s
      JOIN public.clientes_portal cp ON cp.id = s.cliente_id
      WHERE s.id = solicitud_id
        AND lower(cp.email) = lower(((SELECT auth.jwt()) ->> 'email'))
    )
    OR lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );
