# 03. Base de Datos, Relaciones, Índices y Rendimiento

> **Motor:** Supabase PostgreSQL `17.11` (`us-west-2` Oregon · Proyecto `zftkbolgcnnkkdfzmtix`)
> **Extensiones clave:** `pg_trgm` (búsquedas trigrama en milisegundos), `pgcrypto` / `gen_random_uuid()`

---

## 1. Diagrama Entidad-Relación (ER)

```mermaid
erDiagram
    AUTH_USERS {
        uuid id PK
        text email UK
    }

    CLIENTES_PORTAL {
        uuid id PK "FK lógica con auth.users.id"
        text nombre_completo
        text email UK
        text[] alias_palabras_clave "Coincidencia exacta normalizada"
        text[] palabras_clave_grupo "Siglas de agencia (RUTA, AMC, MDS)"
        boolean activo
        timestamptz creado_en
        timestamptz actualizado_en
    }

    PAQUETES_PORTAL {
        uuid id PK
        text numero_recibo_bodega UK "Canónico WR + 9 dígitos"
        text tracking
        text nombre_consignatario "Vínculo con amex_portal_clientes"
        text usuario_email "Propietario principal / Superadmin"
        uuid usuario_id FK "Ref: clientes_portal.id"
        text tipo_empaque "CAJA | BOLSA | SOBRE | OTRO"
        numeric peso_kg
        text estado_tib "RECIBIDO | ENVIADO | ENTREGADO"
        text estado_amex
        text tib_imagen_url "URL(s) v1 .png o v2 .webp"
        text tib_ticket_pdf_url "URL legacy o tibv2://receipt/id"
        text ubicacion_almacen "Rack en Miami"
        text erp_paquete_id
        timestamptz creado_en
        timestamptz actualizado_en
    }

    AMEX_PORTAL_CLIENTES {
        bigint id PK
        text nombre UK "Consignatario único sincronizado por trigger"
        text iclient
        int total_paquetes
        int recibidos
        int enviados
        int entregados
        text ultimo_wr
        text ultimo_tracking
        text ultima_fecha
        text email
        timestamptz creado_en
        timestamptz actualizado_en
    }

    USUARIOS_INTERNOS {
        uuid id PK "Ref lógica: auth.users.id"
        text username UK
        text auth_email UK
        text nombre_completo
        text cargo
        boolean puede_exportar_excel
        boolean activo
        text creado_por
        timestamptz creado_en
        timestamptz actualizado_en
    }

    PORTAL_EVENTOS_USO {
        uuid id PK
        text usuario_email "Cliente o auth_email interno"
        text nombre_cliente
        text tipo_evento "LOGIN_EXITOSO, BUSQUEDA, VER_FOTO, EMAIL_ENVIADO..."
        jsonb detalles "WR, tracking, filtros, errores, etc."
        text dispositivo
        text navegador
        text ip_anonimizada
        timestamptz creado_en
    }

    AUTH_USERS ||--o| CLIENTES_PORTAL : "autentica (id/email)"
    AUTH_USERS ||--o| USUARIOS_INTERNOS : "autentica (id/auth_email)"
    CLIENTES_PORTAL ||--o{ PAQUETES_PORTAL : "FK usuario_id + reglas matching"
    AMEX_PORTAL_CLIENTES ||--o{ PAQUETES_PORTAL : "agrega métricas por nombre_consignatario (trigger)"
    CLIENTES_PORTAL ||--o{ PORTAL_EVENTOS_USO : "registra actividad por usuario_email"
    USUARIOS_INTERNOS ||--o{ PORTAL_EVENTOS_USO : "registra auditoría por auth_email"
```

---

## 2. Diccionario Completo de Tablas (`schema: public`)

### 2.1 `public.paquetes_portal` — Inventario Central de Warehouses
- **Volumen actual:** `65,022+` filas · **Tamaño total:** `98 MB` (`48 MB` índices) · `0` *dead tuples*
- **Claves:** `PK (id)` · `UNIQUE (numero_recibo_bodega)` (`uq_paquetes_portal_wr`) · `FK (usuario_id) → clientes_portal(id)`

| Columna | Tipo | Nulo | Default | Propósito |
|---|---|---:|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | Identificador interno del registro. |
| `numero_recibo_bodega` | `text` | No | — | Código canónico único (`WR` + 9 dígitos, ej. `WR000507072`). |
| `tracking` | `text` | Sí | — | Número de tracking del carrier (`FedEx`, `UPS`, `Amazon`, etc.). |
| `nombre_consignatario` | `text` | No | — | Nombre oficial del consignatario recibido desde TIB. |
| `usuario_email` | `text` | No | — | Correo propietario asignado (o correo maestro Superadmin si no tiene cliente). |
| `usuario_id` | `uuid` | Sí | — | Clave foránea hacia `clientes_portal.id` (modelo híbrido). |
| `tipo_empaque` | `text` | Sí | `'CAJA'` | `CAJA` (`83.2%`), `BOLSA` (`12.8%`), `SOBRE` (`3.8%`), `OTRO` (`0.2%`). |
| `peso_kg` | `numeric` | Sí | `0` | Peso registrado en kilogramos. |
| `estado_tib` | `text` | Sí | `'RECIBIDO'` | Estado oficial unificado: `RECIBIDO`, `ENVIADO` o `ENTREGADO`. |
| `estado_amex` | `text` | Sí | `'en_almacen'` | Estado operativo interno AMEX. |
| `estado_visible` | `text` | No | `'EN ALMACÉN LINCE'` | Columna legacy (ya no usada por consultas ni índices). |
| `tib_imagen_url` | `text` | Sí | — | URL(s) separadas por coma de evidencia fotográfica (v1 `.png` o v2 `.webp`). |
| `tib_ticket_pdf_url` | `text` | Sí | — | URL legacy PDF o referencia `tibv2://receipt/<id>`. |
| `ubicacion_almacen` | `text` | Sí | — | Rack / ubicación física en bodega de Miami. |
| `erp_paquete_id` | `text` | Sí | — | Referencia opcional a ERP externo. |
| `creado_en` | `timestamptz` | Sí | `now()` | Fecha/hora real de registro en bodega (almacenada en UTC, renderizada en Lima). |
| `actualizado_en` | `timestamptz` | Sí | `now()` | Última modificación sincronizada. |

---

### 2.2 `public.clientes_portal` — Directorio de Clientes y Reglas de Matching
- **Volumen actual:** `30` cuentas · **Tamaño total:** `80 kB`
- **Claves:** `PK (id)` · `UNIQUE (email)`

| Columna | Tipo | Nulo | Default | Propósito |
|---|---|---:|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | Coincide con `auth.users.id` cuando el usuario existe en Supabase Auth. |
| `nombre_completo` | `text` | No | — | Nombre comercial o personal visible en el portal y correos. |
| `email` | `text` | No | — | Correo único de acceso y envío de alertas. |
| `alias_palabras_clave` | `text[]` | Sí | `'{}'` | Lista de nombres de consignatarios con **coincidencia exacta normalizada**. |
| `palabras_clave_grupo` | `text[]` | No | `'{}'` | Siglas de agencia/courier (`RUTA`, `AMC`, `MDS`) con coincidencia por palabra completa. |
| `activo` | `boolean` | Sí | `true` | Habilita o suspende acceso y notificaciones automáticas. |
| `creado_en` / `actualizado_en` | `timestamptz` | Sí | `now()` | Auditoría temporal de la cuenta. |

---

### 2.3 `public.amex_portal_clientes` — Catálogo Agregado de Consignatarios TIB
- **Volumen actual:** `3,468` consignatarios · **Tamaño total:** `2,000 kB`
- **Claves:** `PK (id)` · `UNIQUE (nombre)`
- **Mantenimiento automático:** Actualizada en tiempo real por los triggers de `paquetes_portal` y la función `recalcular_consignatario_catalogo(target_nombre)`.

| Columna | Tipo | Propósito |
|---|---|---|
| `id` (`bigint`) / `nombre` (`text` UK) | Identificador y nombre único canónico del consignatario. |
| `total_paquetes`, `recibidos`, `enviados`, `entregados` (`integer`) | Contadores precalculados para el buscador de consignatarios y vista de catálogo TIB. |
| `ultimo_wr`, `ultimo_tracking`, `ultima_fecha` (`text`) | Resumen instantáneo del último paquete recibido para ese consignatario. |
| `iclient`, `email`, `creado_en`, `actualizado_en` | Metadatos de origen TIB y marcas de tiempo. |

---

### 2.4 `public.usuarios_internos` — Equipo Interno AMEX (Staff)
- **Volumen actual:** `7` usuarios · **Tamaño total:** `64 kB`
- **Claves:** `PK (id)` · `UNIQUE (username)` · `UNIQUE (auth_email)`

| Columna | Tipo | Propósito |
|---|---|---|
| `id` (`uuid`) | Vinculado al usuario en Supabase Auth. |
| `username` (`text` UK) | Nombre corto de acceso (permite login sin escribir correo completo). |
| `auth_email` (`text` UK) | Correo técnico usado internamente para autenticar en Supabase Auth. |
| `nombre_completo`, `cargo` | Identidad y puesto del colaborador. |
| `puede_exportar_excel` (`boolean`) | Permiso granular para habilitar/deshabilitar descargas Excel. |
| `activo`, `creado_por`, `creado_en`, `actualizado_en` | Control de acceso y trazabilidad administrativa. |

---

### 2.5 `public.portal_eventos_uso` — Telemetría, Analíticas y Auditoría
- **Volumen actual:** `2,501+` eventos · **Tamaño total:** `1,512 kB`
- **Claves:** `PK (id)` · **RLS:** Activado (acceso exclusivo vía `service_role`).

| Columna | Tipo | Propósito |
|---|---|---|
| `id` (`uuid`) | Identificador único del evento. |
| `usuario_email`, `nombre_cliente` | Identifica si el evento pertenece a un cliente o a un usuario interno. |
| `tipo_evento` | `LOGIN_EXITOSO`, `BUSQUEDA_INVENTARIO`, `VER_FOTO_ALMACEN`, `DESCARGA_EXCEL`, `EMAIL_ENVIADO`, `VER_TICKET_PDF`, etc. |
| `detalles` (`jsonb`) | Contexto estructurado (`wr`, `wrs[]`, `tracking`, `consignatario`, `scope`, `total_registros`, `url`). |
| `dispositivo`, `navegador`, `ip_anonimizada`, `creado_en` | Metadatos de sesión y fecha para analíticas históricas y anti-duplicado de correos. |

---

## 3. Relaciones Lógicas vs. Físicas (Por Qué Funciona el Modelo Multi-Cuenta)

1. **Relación física (`FK`):** `paquetes_portal.usuario_id → clientes_portal.id` vincula un propietario principal para consultas rápidas.
2. **Relación lógica multi-cuenta (`matching.ts` + `clientFilter.ts`):** Como dos cuentas de cliente distintas pueden compartir acceso a una misma sigla de agencia o consignatario, los endpoints (`/api/paquetes-portal`, `/api/exportar-excel`, `/api/foto/sign`) construyen dinámicamente el filtro de alcance usando `usuario_id`, `usuario_email`, `alias_palabras_clave` (exacto) y `palabras_clave_grupo` (regex con límites de palabra sobre `nombre_consignatario` respaldado por `idx_paquetes_portal_consignatario_trgm`).
3. **Relación reactiva de catálogo (Triggers *Statement-Level*):** En lugar de recalcular `3,468` filas en Node.js o disparar 1 trigger por fila en lotes de 500 paquetes, la migración `006` instaló 3 triggers **`FOR EACH STATEMENT`** con tablas de transición (`new_rows` / `old_rows`):
   - `trg_sync_consignatario_catalogo_ins` (`AFTER INSERT`)
   - `trg_sync_consignatario_catalogo_upd` (`AFTER UPDATE`)
   - `trg_sync_consignatario_catalogo_del` (`AFTER DELETE`)
   Estos recalculan **únicamente los consignatarios distintos afectados** en cada transacción mediante `recalcular_consignatario_catalogo(target_nombre)`.

---

## 4. Estrategia de Índices y Benchmarks Reales (`EXPLAIN ANALYZE`)

Tras las migraciones `007` y `008`, el esquema quedó libre de índices duplicados (`0` warnings `duplicate_index` en Supabase Advisor) y cuenta con **25 índices activos** optimizados:

- **Índices `GIN (pg_trgm)` para búsquedas con comodín `ILIKE '%...%'`:**
  - `idx_paquetes_portal_wr_trgm` (`2.0 MB`) en `paquetes_portal(numero_recibo_bodega)`
  - `idx_paquetes_portal_tracking_trgm` (`4.5 MB`) en `paquetes_portal(tracking)`
  - `idx_paquetes_portal_consignatario_trgm` (`9.0 MB`) en `paquetes_portal(nombre_consignatario)`
  - `idx_amex_portal_clientes_nombre_trgm` (`416 kB`) en `amex_portal_clientes(nombre)`
- **Índices `B-tree` y funcionales clave:**
  - `uq_paquetes_portal_wr` (`UNIQUE` en `numero_recibo_bodega`), `idx_paquetes_portal_creado` (`creado_en DESC`), `idx_paquetes_portal_estado_tib_creado` (`estado_tib, creado_en DESC`), `idx_paquetes_email_fecha` (`usuario_email, creado_en DESC`), `idx_paquetes_portal_trim_consignatario` (`TRIM(nombre_consignatario)`), `idx_paquetes_usuario_id`, `idx_paquetes_tracking`.
  - En `portal_eventos_uso`: `idx_portal_eventos_fecha`, `idx_portal_eventos_tipo_fecha`, `idx_portal_eventos_email_fecha`.

### Benchmarks Reales Medidos en Producción (`65,022` filas)

| Consulta Real del Portal | Antes (sin GIN) | Después (Actual) | Plan Ejecutado | Aceleración |
|---|---:|---:|---|---:|
| `# Warehouse` (`ILIKE '%507072%'`) | `3,773.28 ms` | **`0.95 ms`** | `Bitmap Index Scan` (`10` bloques) | **~3,976x** |
| `# Tracking` (`ILIKE '%384776%'`) | `85.82 ms` | **`0.48 ms`** | `Bitmap Index Scan` (`17` bloques) | **~179x** |
| Catálogo Consignatarios (`ILIKE '%JORGE%'`) | `60.08 ms` | **`0.55 ms`** | `Bitmap Index Scan` (`18` bloques) | **~109x** |
| Consignatario (`ILIKE '%JORGE ANGULO%'`) | — | **`40.99 ms`** | `Bitmap Index Scan` (`487` bloques) | Óptimo |
| Estado `RECIBIDO` + Fecha Hoy | — | **`0.15 ms`** | `Index Scan` (`25` bloques) | Óptimo |

---

## 5. Historial de Migraciones SQL (`scripts/migrations/`)

| Archivo | Propósito |
|---|---|
| `001_optimizacion_arquitectura_indices.sql` | Índices base iniciales y columna híbrida `usuario_id`. |
| `002_auto_sync_amex_portal_clientes.sql` | Creación de `recalcular_consignatario_catalogo` y sincronización por trigger. |
| `003_drop_estado_visible.sql` | Unificación de estados en `estado_tib`. |
| `004_index_trim_consignatario.sql` | Índice funcional `TRIM(nombre_consignatario)` para el recálculo del catálogo. |
| `005_pg_trgm_consignatario.sql` | Activación de `pg_trgm` e índice `GIN` sobre `nombre_consignatario`. |
| `006_optimizacion_analiticas_y_triggers.sql` | Refactor de triggers a *statement-level* con tablas de transición + índices de analíticas. |
| `007_optimizacion_indices_y_seguridad_rls.sql` | 3 índices `GIN` faltantes + `(estado_tib, creado_en DESC)`, RLS en `portal_eventos_uso`, optimización `auth_rls_initplan` y blindaje `SECURITY DEFINER`. |
| `008_limpieza_indices_duplicados_opcional.sql` | Eliminación de 18 índices duplicados/sin uso (`110 MB` → `98 MB`) y separación de políticas `SELECT` vs. escritura (Advisors a `0` duplicados y `0` políticas solapadas). |
