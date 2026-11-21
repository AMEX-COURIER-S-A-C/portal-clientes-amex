-- ============================================================================
-- MIGRACIÓN 008 (OPCIONAL — EJECUTAR EN SUPABASE SQL EDITOR):
-- LIMPIEZA DE ÍNDICES DUPLICADOS/OBSOLETOS (~23 MB) Y SEPARACIÓN DE POLÍTICAS
-- ============================================================================
-- Nota: Contiene sentencias DROP INDEX / DROP POLICY (el cliente MCP bloquea
-- automáticamente sentencias DROP por seguridad), por lo que puede ejecutarse
-- en 1 clic desde Supabase Dashboard → SQL Editor cuando desees reclamar ~23 MB
-- y llevar los warnings de duplicate_index y multiple_permissive_policies a 0.
-- No borra ningún dato ni restricción UNIQUE / PRIMARY KEY.
-- ============================================================================

-- 1. Eliminar índices duplicados, obsoletos y sin uso
DROP INDEX IF EXISTS public.idx_paquetes_recibo;
DROP INDEX IF EXISTS public.idx_paquetes_portal_wr;
DROP INDEX IF EXISTS public.idx_paquetes_creado_en;
DROP INDEX IF EXISTS public.idx_paquetes_portal_usuario_email;
DROP INDEX IF EXISTS public.idx_paquetes_portal_consignatario;
DROP INDEX IF EXISTS public.idx_paquetes_portal_tracking;
DROP INDEX IF EXISTS public.idx_paquetes_portal_estado;

DROP INDEX IF EXISTS public.idx_amex_portal_clientes_nombre;
DROP INDEX IF EXISTS public.idx_amex_catalogo_nombre;
DROP INDEX IF EXISTS public.idx_amex_portal_clientes_iclient;

DROP INDEX IF EXISTS public.idx_clientes_email;
DROP INDEX IF EXISTS public.idx_clientes_portal_email;

DROP INDEX IF EXISTS public.idx_portal_eventos_uso_creado_en;
DROP INDEX IF EXISTS public.idx_portal_eventos_uso_tipo_creado_en;
DROP INDEX IF EXISTS public.idx_portal_eventos_uso_email_creado_en;

DROP INDEX IF EXISTS public.idx_usuarios_internos_auth_email;
DROP INDEX IF EXISTS public.idx_usuarios_internos_username;
DROP INDEX IF EXISTS public.idx_usuarios_internos_activo;

-- 2. Separar políticas FOR ALL de Superadmin en INSERT/UPDATE/DELETE para evitar
--    doble evaluación en SELECT (elimina los últimos 2 warnings multiple_permissive_policies)
DROP POLICY IF EXISTS "Superadmin gestiona paquetes de clientes" ON public.paquetes_portal;

CREATE POLICY "Superadmin inserta paquetes de clientes"
  ON public.paquetes_portal FOR INSERT TO authenticated
  WITH CHECK (
    lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );

CREATE POLICY "Superadmin actualiza paquetes de clientes"
  ON public.paquetes_portal FOR UPDATE TO authenticated
  USING (
    lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  )
  WITH CHECK (
    lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );

CREATE POLICY "Superadmin elimina paquetes de clientes"
  ON public.paquetes_portal FOR DELETE TO authenticated
  USING (
    lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );

DROP POLICY IF EXISTS "Superadmin gestiona perfiles de clientes" ON public.clientes_portal;

CREATE POLICY "Superadmin inserta perfiles de clientes"
  ON public.clientes_portal FOR INSERT TO authenticated
  WITH CHECK (
    lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );

CREATE POLICY "Superadmin actualiza perfiles de clientes"
  ON public.clientes_portal FOR UPDATE TO authenticated
  USING (
    lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  )
  WITH CHECK (
    lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );

CREATE POLICY "Superadmin elimina perfiles de clientes"
  ON public.clientes_portal FOR DELETE TO authenticated
  USING (
    lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );

ANALYZE public.paquetes_portal;
ANALYZE public.amex_portal_clientes;
ANALYZE public.clientes_portal;
ANALYZE public.portal_eventos_uso;
ANALYZE public.usuarios_internos;
