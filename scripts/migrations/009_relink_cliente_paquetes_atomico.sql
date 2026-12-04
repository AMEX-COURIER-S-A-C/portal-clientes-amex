-- ============================================================================
-- MIGRACIÓN 009: RE-VINCULACIÓN Y DESVINCULACIÓN ATÓMICA DE PAQUETES POR CLIENTE
-- ============================================================================
-- Resuelve la desvinculación parcial / race conditions que ocurrían al editar
-- clientes con miles de paquetes mediante bucles HTTP de 500 UUIDs desde Node.js.
--
-- Incluye:
--   1. Funciones puras de normalización y matching idénticas a lib/portal/matching.ts.
--   2. RPC `public.relink_paquetes_cliente(p_target_email text)` atómico:
--      - Advisory lock transaccional por cliente (serializa guardados concurrentes).
--      - Libera en un solo UPDATE los paquetes que ya no coinciden con las reglas
--        del cliente (reasignando a un co-propietario activo válido si existe,
--        o al superadmin master `sistemaamexcourier@gmail.com`).
--      - Reclama en un solo UPDATE indexado (GIN pg_trgm) los paquetes que sí
--        coinciden y no pertenecen a otro co-propietario activo válido.
--      - Permisos restringidos exclusivamente a `service_role`.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.portal_clean_consignee(raw_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT regexp_replace(
    btrim(upper(regexp_replace(coalesce(raw_text, ''), E'[\u200B-\u200D\uFEFF]', '', 'g'))),
    '\s+',
    ' ',
    'g'
  );
$$;

CREATE OR REPLACE FUNCTION public.portal_escape_regex(raw_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT regexp_replace(coalesce(raw_text, ''), '([.^$*+?()\[\]{}|\\])', '\\\1', 'g');
$$;

CREATE OR REPLACE FUNCTION public.portal_build_exact_pattern(raw_rule text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean text;
  v_tokens text[];
  v_body text;
BEGIN
  v_clean := public.portal_clean_consignee(raw_rule);
  IF v_clean = '' OR length(v_clean) < 2 OR v_clean = 'AMEX' THEN
    RETURN NULL;
  END IF;

  SELECT array_agg(public.portal_escape_regex(tok))
  INTO v_tokens
  FROM unnest(string_to_array(v_clean, ' ')) AS tok
  WHERE tok <> '';

  IF v_tokens IS NULL OR cardinality(v_tokens) = 0 THEN
    RETURN NULL;
  END IF;

  v_body := array_to_string(v_tokens, '\s+');
  RETURN '^\s*' || v_body || '\s*$';
END;
$$;

CREATE OR REPLACE FUNCTION public.portal_build_group_pattern(raw_rule text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean text;
  v_tokens text[];
  v_body text;
  v_blocked CONSTANT text[] := ARRAY[
    'AMEX', 'COURIER', 'PERU', 'MIAMI', 'LIMA', 'SAC', 'S.A.C', 'EIRL', 'SRL'
  ];
BEGIN
  v_clean := public.portal_clean_consignee(raw_rule);
  IF v_clean = '' OR length(v_clean) < 3 OR v_clean = ANY(v_blocked) THEN
    RETURN NULL;
  END IF;

  SELECT array_agg(public.portal_escape_regex(tok))
  INTO v_tokens
  FROM unnest(string_to_array(v_clean, ' ')) AS tok
  WHERE tok <> '';

  IF v_tokens IS NULL OR cardinality(v_tokens) = 0 THEN
    RETURN NULL;
  END IF;

  v_body := array_to_string(v_tokens, '\s+');
  RETURN '\y' || v_body || '\y';
END;
$$;

CREATE OR REPLACE FUNCTION public.portal_matches_consignee_rules(
  p_consignee text,
  p_exact_rules text[],
  p_group_rules text[]
)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean text;
  v_rule text;
  v_clean_rule text;
  v_tokens text[];
  v_body text;
  v_blocked CONSTANT text[] := ARRAY[
    'AMEX', 'COURIER', 'PERU', 'MIAMI', 'LIMA', 'SAC', 'S.A.C', 'EIRL', 'SRL'
  ];
BEGIN
  v_clean := public.portal_clean_consignee(p_consignee);
  IF v_clean = '' THEN
    RETURN false;
  END IF;

  IF p_exact_rules IS NOT NULL THEN
    FOREACH v_rule IN ARRAY p_exact_rules LOOP
      v_clean_rule := public.portal_clean_consignee(v_rule);
      IF v_clean_rule <> '' AND length(v_clean_rule) >= 2 AND v_clean_rule <> 'AMEX' THEN
        IF v_clean = v_clean_rule THEN
          RETURN true;
        END IF;
      END IF;
    END LOOP;
  END IF;

  IF p_group_rules IS NOT NULL THEN
    FOREACH v_rule IN ARRAY p_group_rules LOOP
      v_clean_rule := public.portal_clean_consignee(v_rule);
      IF v_clean_rule <> '' AND length(v_clean_rule) >= 3 AND NOT (v_clean_rule = ANY(v_blocked)) THEN
        SELECT array_agg(public.portal_escape_regex(tok))
        INTO v_tokens
        FROM unnest(string_to_array(v_clean_rule, ' ')) AS tok
        WHERE tok <> '';

        IF v_tokens IS NOT NULL AND cardinality(v_tokens) > 0 THEN
          v_body := array_to_string(v_tokens, '\s+');
          IF v_clean ~* ('(^|[^A-Z0-9ÁÉÍÓÚÜÑ])' || v_body || '($|[^A-Z0-9ÁÉÍÓÚÜÑ])') THEN
            RETURN true;
          END IF;
        END IF;
      END IF;
    END LOOP;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.relink_paquetes_cliente(p_target_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_target_email text;
  v_superadmin_master CONSTANT text := 'sistemaamexcourier@gmail.com';
  v_superadmins CONSTANT text[] := ARRAY[
    'sistemaamexcourier@gmail.com',
    'gerencia@amexcourierperu.com'
  ];
  v_superadmin_id uuid;
  v_target_id uuid;
  v_target_active boolean := false;
  v_target_exact text[] := ARRAY[]::text[];
  v_target_group text[] := ARRAY[]::text[];
  v_index_patterns text[] := ARRAY[]::text[];
  v_now timestamptz := now();
  v_released integer := 0;
  v_claimed integer := 0;
  v_linked integer := 0;
BEGIN
  v_target_email := lower(btrim(coalesce(p_target_email, '')));

  IF v_target_email = '' OR v_target_email = ANY(v_superadmins) THEN
    RETURN jsonb_build_object(
      'released', 0,
      'claimed', 0,
      'linked', 0,
      'skipped', true
    );
  END IF;

  -- Serializar ediciones concurrentes sobre el mismo cliente dentro de la transacción
  PERFORM pg_advisory_xact_lock(hashtext('relink_paquetes_cliente:' || v_target_email));

  SELECT id
  INTO v_superadmin_id
  FROM public.clientes_portal
  WHERE lower(email) = v_superadmin_master
  LIMIT 1;

  SELECT id, activo, coalesce(alias_palabras_clave, ARRAY[]::text[]), coalesce(palabras_clave_grupo, ARRAY[]::text[])
  INTO v_target_id, v_target_active, v_target_exact, v_target_group
  FROM public.clientes_portal
  WHERE lower(email) = v_target_email
  LIMIT 1;

  IF NOT FOUND OR v_target_active IS DISTINCT FROM true THEN
    v_target_id := NULL;
    v_target_exact := ARRAY[]::text[];
    v_target_group := ARRAY[]::text[];
  END IF;

  -- 1) LIBERACIÓN ATÓMICA:
  -- Todos los paquetes actualmente etiquetados con `v_target_email` que ya no coinciden
  -- con sus reglas vigentes pasan al primer co-propietario activo válido o al superadmin master.
  WITH to_release_consignees AS (
    SELECT DISTINCT coalesce(p.nombre_consignatario, '') AS raw_consignee
    FROM public.paquetes_portal p
    WHERE p.usuario_email = v_target_email
      AND NOT public.portal_matches_consignee_rules(p.nombre_consignatario, v_target_exact, v_target_group)
  ),
  resolved_owners AS (
    SELECT
      trc.raw_consignee,
      coalesce(co.owner_email, v_superadmin_master) AS new_email,
      CASE
        WHEN co.owner_email IS NOT NULL THEN co.owner_id
        ELSE v_superadmin_id
      END AS new_user_id
    FROM to_release_consignees trc
    LEFT JOIN LATERAL (
      SELECT lower(c.email) AS owner_email, c.id AS owner_id
      FROM public.clientes_portal c
      WHERE c.activo = true
        AND lower(c.email) <> v_target_email
        AND NOT (lower(c.email) = ANY(v_superadmins))
        AND public.portal_matches_consignee_rules(
          trc.raw_consignee,
          c.alias_palabras_clave,
          c.palabras_clave_grupo
        )
      ORDER BY c.creado_en ASC NULLS LAST, c.id ASC
      LIMIT 1
    ) co ON true
  )
  UPDATE public.paquetes_portal p
  SET
    usuario_email = ro.new_email,
    usuario_id = ro.new_user_id,
    actualizado_en = v_now
  FROM resolved_owners ro
  WHERE p.usuario_email = v_target_email
    AND coalesce(p.nombre_consignatario, '') = ro.raw_consignee;

  GET DIAGNOSTICS v_released = ROW_COUNT;

  -- 2) PATRONES INDEXADOS (GIN pg_trgm) PARA RECLAMAR PAQUETES DEL CLIENTE ACTIVO
  SELECT coalesce(array_agg(DISTINCT pat), ARRAY[]::text[])
  INTO v_index_patterns
  FROM (
    SELECT public.portal_build_exact_pattern(r) AS pat
    FROM unnest(v_target_exact) AS r
    UNION ALL
    SELECT public.portal_build_group_pattern(r) AS pat
    FROM unnest(v_target_group) AS r
  ) pats
  WHERE pat IS NOT NULL;

  IF v_target_id IS NOT NULL AND cardinality(v_index_patterns) > 0 THEN
    -- 3) RECLAMO ATÓMICO:
    -- Etiqueta paquetes coincidentes que no pertenecen ya a `v_target_email` ni a otro co-propietario activo válido.
    WITH candidates AS (
      SELECT DISTINCT p.id
      FROM unnest(v_index_patterns) AS pat
      JOIN public.paquetes_portal p
        ON p.nombre_consignatario ~* pat
      WHERE p.usuario_email IS DISTINCT FROM v_target_email
        AND public.portal_matches_consignee_rules(p.nombre_consignatario, v_target_exact, v_target_group)
        AND NOT EXISTS (
          SELECT 1
          FROM public.clientes_portal c
          WHERE c.activo = true
            AND lower(c.email) = lower(coalesce(p.usuario_email, ''))
            AND lower(c.email) <> v_target_email
            AND NOT (lower(c.email) = ANY(v_superadmins))
            AND public.portal_matches_consignee_rules(
              p.nombre_consignatario,
              c.alias_palabras_clave,
              c.palabras_clave_grupo
            )
        )
    )
    UPDATE public.paquetes_portal p
    SET
      usuario_email = v_target_email,
      usuario_id = v_target_id,
      actualizado_en = v_now
    FROM candidates cand
    WHERE p.id = cand.id;

    GET DIAGNOSTICS v_claimed = ROW_COUNT;

    -- Backfill de usuario_id faltante para paquetes propios
    UPDATE public.paquetes_portal
    SET usuario_id = v_target_id
    WHERE usuario_email = v_target_email
      AND usuario_id IS NULL;

    -- Conteo exacto visible según las reglas del cliente (incluye co-propiedad)
    SELECT count(DISTINCT p.id)
    INTO v_linked
    FROM unnest(v_index_patterns) AS pat
    JOIN public.paquetes_portal p
      ON p.nombre_consignatario ~* pat
    WHERE public.portal_matches_consignee_rules(p.nombre_consignatario, v_target_exact, v_target_group);
  ELSE
    v_linked := 0;
  END IF;

  RETURN jsonb_build_object(
    'released', v_released,
    'claimed', v_claimed,
    'linked', v_linked
  );
END;
$$;

REVOKE ALL ON FUNCTION public.portal_clean_consignee(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.portal_escape_regex(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.portal_build_exact_pattern(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.portal_build_group_pattern(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.portal_matches_consignee_rules(text, text[], text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.relink_paquetes_cliente(text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.relink_paquetes_cliente(text) TO service_role;
