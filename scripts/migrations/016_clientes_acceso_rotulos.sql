-- ==============================================================================
-- Migración 016: Control individual de visibilidad/acceso al módulo Rótulos y Boletas
-- ==============================================================================
-- Por defecto todos los clientes registrados (existentes y nuevos) tienen
-- acceso_rotulos = false (oculto). Superadmin / Gerencia (Iván Liendo) pueden
-- habilitarlo o deshabilitarlo individualmente desde el Panel de Configuración.

ALTER TABLE public.clientes_portal
  ADD COLUMN IF NOT EXISTS acceso_rotulos boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.clientes_portal.acceso_rotulos IS
  'Controla si el cliente del portal tiene habilitado el módulo Rótulos y Boletas (false por defecto).';
