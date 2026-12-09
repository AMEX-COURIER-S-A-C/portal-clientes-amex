-- Migración 012: Optimización de Supabase Log Ingestion y rendimiento REST
-- 1) Unifica las 6 consultas HEAD de /api/rotulos-boletas en un único RPC.
-- 2) Permite consultar paquetes_portal por lote de WRs vía POST JSON body (sin URLs GET gigantes de 10 KB).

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
    'observados',     COUNT(*) FILTER (WHERE estado = 'OBSERVADO'),
    'enPreparacion',  COUNT(*) FILTER (WHERE estado = 'EN_PREPARACION'),
    'embalados',      COUNT(*) FILTER (WHERE estado = 'EMBALADO'),
    'despachadosHoy', COUNT(*) FILTER (WHERE estado = 'DESPACHADO' AND despachado_en >= p_today_start),
    'rezagados24h',   COUNT(*) FILTER (WHERE estado IN ('PENDIENTE', 'OBSERVADO', 'EN_PREPARACION', 'EMBALADO') AND creado_en <= p_cutoff_24h)
  )
  FROM public.solicitudes_rotulo_agencia
  WHERE (p_cliente_id IS NULL OR cliente_id = p_cliente_id);
$$;

REVOKE ALL ON FUNCTION public.get_rotulos_agencia_stats(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_rotulos_agencia_stats(uuid, timestamptz, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.get_paquetes_portal_by_wrs(p_wrs text[])
RETURNS TABLE (
  numero_recibo_bodega text,
  nombre_consignatario text,
  tracking text,
  peso_kg numeric,
  tipo_empaque text,
  tib_imagen_url text,
  tib_ticket_pdf_url text,
  estado_tib text,
  usuario_email text,
  creado_en timestamptz,
  ubicacion_almacen text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    p.numero_recibo_bodega,
    p.nombre_consignatario,
    p.tracking,
    p.peso_kg,
    p.tipo_empaque,
    p.tib_imagen_url,
    p.tib_ticket_pdf_url,
    p.estado_tib,
    p.usuario_email,
    p.creado_en,
    p.ubicacion_almacen
  FROM public.paquetes_portal p
  WHERE p.numero_recibo_bodega = ANY(COALESCE(p_wrs, ARRAY[]::text[]));
$$;

REVOKE ALL ON FUNCTION public.get_paquetes_portal_by_wrs(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_paquetes_portal_by_wrs(text[]) TO service_role;
