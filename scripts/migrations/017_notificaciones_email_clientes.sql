-- ==============================================================================
-- Migración 017: Control granular de notificaciones por correo y resumen nocturno
-- ==============================================================================
-- 1. Columnas por cliente en public.clientes_portal:
--    Por defecto TODOS los clientes existentes y nuevos quedan únicamente con
--    notif_email_recibido = true (tiempo real), mientras Enviado y Entregado
--    inician desactivados (false) y se despachan en correos nocturnos separados.
-- 2. Tabla singleton public.portal_notificaciones_config:
--    Guarda la hora global del resumen nocturno (hora Perú, default 22:00)
--    configurable desde /configuracion por Superadmin / Gerencia (Iván Liendo).
-- 3. Tabla cola persistente public.cola_notificaciones_diarias:
--    Acumula cambios futuros a ENVIADO y ENTREGADO de clientes habilitados para
--    despacharlos a la hora nocturna sin perder eventos si el VPS se reinicia.

ALTER TABLE public.clientes_portal
  ADD COLUMN IF NOT EXISTS notif_email_recibido boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notif_email_enviado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notif_email_entregado boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.clientes_portal.notif_email_recibido IS
  'Si true (default), el cliente recibe correo en tiempo real al ingresar un paquete en RECIBIDO (Miami).';
COMMENT ON COLUMN public.clientes_portal.notif_email_enviado IS
  'Si true (default false), el cliente recibe correo nocturno consolidado de paquetes pasados a ENVIADO.';
COMMENT ON COLUMN public.clientes_portal.notif_email_entregado IS
  'Si true (default false), el cliente recibe correo nocturno consolidado de paquetes pasados a ENTREGADO.';

-- Configuración global singleton de horario nocturno (America/Lima, UTC-5)
CREATE TABLE IF NOT EXISTS public.portal_notificaciones_config (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  hora_resumen_nocturno_pe smallint NOT NULL DEFAULT 22 CHECK (hora_resumen_nocturno_pe BETWEEN 0 AND 23),
  minuto_resumen_nocturno_pe smallint NOT NULL DEFAULT 0 CHECK (minuto_resumen_nocturno_pe IN (0, 30)),
  ultimo_resumen_fecha_pe date NULL,
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_por_email text NULL
);

INSERT INTO public.portal_notificaciones_config (id, hora_resumen_nocturno_pe, minuto_resumen_nocturno_pe)
VALUES (1, 22, 0)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.portal_notificaciones_config ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.portal_notificaciones_config IS
  'Configuración global singleton del resumen nocturno de correos (solo accesible por backend service_role).';

-- Cola persistente diaria para cambios a ENVIADO y ENTREGADO
CREATE TABLE IF NOT EXISTS public.cola_notificaciones_diarias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_email text NOT NULL,
  numero_recibo_bodega text NOT NULL,
  estado_objetivo text NOT NULL CHECK (estado_objetivo IN ('ENVIADO', 'ENTREGADO')),
  nombre_consignatario text NULL,
  tracking text NULL,
  peso_kg numeric(10, 2) NULL,
  tipo_empaque text NULL,
  estado_cola text NOT NULL DEFAULT 'PENDIENTE'
    CHECK (estado_cola IN ('PENDIENTE', 'ENVIADO', 'CANCELADO', 'SUPERADO')),
  detectado_en timestamptz NOT NULL DEFAULT now(),
  procesado_en timestamptz NULL,
  resend_id text NULL,
  CONSTRAINT uq_cola_notif_email_wr_estado
    UNIQUE (usuario_email, numero_recibo_bodega, estado_objetivo)
);

CREATE INDEX IF NOT EXISTS idx_cola_notif_diarias_pendiente
  ON public.cola_notificaciones_diarias (usuario_email, estado_objetivo, detectado_en)
  WHERE estado_cola = 'PENDIENTE';

CREATE INDEX IF NOT EXISTS idx_cola_notif_diarias_procesado
  ON public.cola_notificaciones_diarias (procesado_en DESC)
  WHERE procesado_en IS NOT NULL;

ALTER TABLE public.cola_notificaciones_diarias ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.cola_notificaciones_diarias IS
  'Cola diaria persistente e idempotente para resúmenes nocturnos separados de ENVIADO y ENTREGADO (acceso exclusivo service_role).';
