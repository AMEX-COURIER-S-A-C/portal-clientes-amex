-- ============================================================================
-- MIGRACIÓN 007: ÍNDICES GIN (pg_trgm) + COMPOSITE estado_tib + BLINDAJE RLS
--                Y FUNCIONES SECURITY DEFINER (APLICADA EN SUPABASE)
-- ============================================================================
-- Aplicada vía MCP en dos pasos no destructivos (007a + 007b):
--   1. Índices GIN pg_trgm en numero_recibo_bodega, tracking y amex_portal_clientes.nombre
--      + índice compuesto (estado_tib, creado_en DESC).
--   2. RLS activado en public.portal_eventos_uso (acceso exclusivo vía service_role).
--   3. Optimización auth_rls_initplan en políticas de paquetes_portal, clientes_portal
--      y usuarios_internos usando (SELECT auth.jwt()) / (SELECT auth.uid()).
--   4. search_path fijo y REVOKE EXECUTE público en las 5 funciones SECURITY DEFINER.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_paquetes_portal_wr_trgm
  ON public.paquetes_portal
  USING gin (numero_recibo_bodega gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_paquetes_portal_tracking_trgm
  ON public.paquetes_portal
  USING gin (tracking gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_amex_portal_clientes_nombre_trgm
  ON public.amex_portal_clientes
  USING gin (nombre gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_paquetes_portal_estado_tib_creado
  ON public.paquetes_portal (estado_tib, creado_en DESC);

ALTER TABLE public.portal_eventos_uso ENABLE ROW LEVEL SECURITY;

ALTER POLICY "Clientes ven solo sus propios paquetes"
  ON public.paquetes_portal
  TO authenticated
  USING (
    lower(((SELECT auth.jwt()) ->> 'email')) = lower(usuario_email)
    OR lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );

ALTER POLICY "Superadmin gestiona paquetes de clientes"
  ON public.paquetes_portal
  TO authenticated
  USING (
    lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );

ALTER POLICY "Clientes ven su propio perfil"
  ON public.clientes_portal
  TO authenticated
  USING (
    lower(((SELECT auth.jwt()) ->> 'email')) = lower(email)
    OR lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );

ALTER POLICY "Superadmin gestiona perfiles de clientes"
  ON public.clientes_portal
  TO authenticated
  USING (
    lower(((SELECT auth.jwt()) ->> 'email')) = ANY (
      ARRAY['sistemaamexcourier@gmail.com'::text, 'gerencia@amexcourierperu.com'::text]
    )
  );

ALTER POLICY "usuarios_internos_self_select"
  ON public.usuarios_internos
  TO authenticated
  USING ((SELECT auth.uid()) = id);

ALTER FUNCTION public.recalcular_consignatario_catalogo(text)
  SET search_path = public, pg_temp;
ALTER FUNCTION public.trg_fn_sync_paquete_to_catalogo()
  SET search_path = public, pg_temp;
ALTER FUNCTION public.trg_fn_sync_paquete_to_catalogo_ins()
  SET search_path = public, pg_temp;
ALTER FUNCTION public.trg_fn_sync_paquete_to_catalogo_upd()
  SET search_path = public, pg_temp;
ALTER FUNCTION public.trg_fn_sync_paquete_to_catalogo_del()
  SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.recalcular_consignatario_catalogo(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.trg_fn_sync_paquete_to_catalogo() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.trg_fn_sync_paquete_to_catalogo_ins() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.trg_fn_sync_paquete_to_catalogo_upd() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.trg_fn_sync_paquete_to_catalogo_del() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.recalcular_consignatario_catalogo(text) TO service_role;

ANALYZE public.paquetes_portal;
ANALYZE public.amex_portal_clientes;
