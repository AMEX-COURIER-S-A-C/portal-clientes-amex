# 01. Arquitectura General del Sistema

## 1. Visión Arquitectónica

El **Portal Clientes AMEX** implementa una **arquitectura desacoplada de 3 capas** (Presentación/API Serverless en Vercel + Persistencia PostgreSQL gestionada en Supabase + Worker persistente 24/7 en Docker VPS). Este diseño garantiza que el portal nunca dependa de la latencia o caídas puntuales del sistema externo de bodega (TIB) para responder búsquedas de clientes.

```mermaid
flowchart TB
    subgraph EXT["Fuentes Externas (Bodega Miami & Correo)"]
        TIBV2["Cargo System API v2\nhttps://api.tibgrupo.com\n(JWT + Refresh · Datos & PDFs)"]
        MEDIAV2["Media TIB v2\nwww.tibgrupo.com (*.webp)"]
        MEDIAV1["Histórico TIB v1\nwww.tibcourier.com (*.png / *.pdf)"]
        RESEND["Resend API\nCorreos transaccionales AMEX"]
    end

    subgraph VPS["Hostinger VPS (Docker 24/7)"]
        DAEMON["amex-tib-mirror\nworker/tib-mirror-daemon.mjs\n• Ciclo Express: 5 min\n• Ciclo Completo: 75 min\n• Escudo fail-closed + Matching"]
    end

    subgraph DB["Supabase — US-West-2 Oregon (PostgreSQL 17.11)"]
        AUTH["Supabase Auth (JWT)"]
        PG[("PostgreSQL 17\n• paquetes_portal (65k+ WRs)\n• clientes_portal\n• amex_portal_clientes\n• usuarios_internos\n• portal_eventos_uso\n+ Triggers + GIN pg_trgm + RLS")]
    end

    subgraph VERCEL["Vercel Producción (Next.js 16.4.6 App Router)"]
        UI["Frontend React 19\n• /warehouse\n• /configuracion & /configurar/[id]\n• /analiticas\n• /login, /registro, /establecer-password"]
        API["22 Route Handlers (/api/*)\n• Consultas paginadas & Excel\n• Proxy Fotos HMAC (/api/foto)\n• Proxy Tickets PDF (/api/ticket)\n• Matching & Analíticas"]
    end

    USERS["Usuarios Finales\n• Clientes AMEX (Web / Móvil)\n• Equipo Interno AMEX\n• Superadmin / Gerencia"]

    TIBV2 --> DAEMON
    DAEMON --> PG
    DAEMON --> RESEND
    TIBV2 --> API
    MEDIAV2 --> API
    MEDIAV1 --> API
    RESEND -.-> USERS
    USERS --> UI
    UI --> AUTH
    UI --> API
    API --> AUTH
    API --> PG
    API --> RESEND
```

---

## 2. Principios y Patrones de Diseño Aplicados

1. **Espejo Local de Datos (*Read-Through Mirror*):**
   - Todas las consultas de usuarios (`/warehouse`, `/analiticas`, `/api/exportar-excel`) leen directamente desde **Supabase PostgreSQL**, nunca contra TIB en vivo.
   - Ventaja: búsquedas en **`< 1 ms` a `40 ms`**, disponibilidad 24/7 incluso si TIB entra en mantenimiento, y conservación del histórico de `65,022+` WRs que TIB v2 ya no expone en el rol agente.
2. **Sincronización Diferencial (*Delta Sync*) con Escudo *Fail-Closed*:**
   - El demonio VPS mantiene huella digital (*fingerprint*) por WR en memoria y valida contra Supabase en **todos los ciclos** (Express y Completo) antes de escribir, preservando fotos históricas, fechas originales y jerarquía de estados (`RECIBIDO < ENVIADO < ENTREGADO`).
3. **Aislamiento de Proveedor (*White-Label Media Proxy*):**
   - Ningún cliente final ve URLs de `tibcourier.com` o `tibgrupo.com`. Las fotos se firman con **HMAC-SHA256** (`PHOTO_LINK_SECRET`) y se entregan mediante `/api/foto/[wr]/[n]?t=...` (y los recibos PDF mediante `/api/ticket/[wr]?t=...`).
4. **Arquitectura de Rutas Reales con Shell Persistente (`app/(portal)/layout.tsx`):**
   - El *Route Group* `(portal)` comparte un único `PortalShell` autenticado (cabecera, navegación por rol, estado global de sesión y *toasts*), con esqueletos de carga GPU (`loading.tsx`) por ruta para transiciones fluidas sin parpadeos.
5. **Canonicidad Temporal (`America/Lima`, UTC-5):**
   - Toda la lógica de filtros por fecha, presets (`Hoy`, `Ayer`, `Últimos 7 días`, etc.), formateo visual, analíticas de logins diarios y exportación a Excel está anclada explícitamente a `America/Lima` (`lib/portal/limaTime.ts`), eliminando desfases entre servidores UTC (Vercel/Supabase), Miami (EDT/EST) y Perú (UTC-5).
6. **Motor de Matching Unificado (Exacto + Siglas de Agencia):**
   - Un único módulo puro (`lib/portal/matching.ts`), replicado en el demonio VPS y validado con simulador en vivo (`/api/preview-matching`), garantiza que las reglas de asignación de paquetes a clientes sean 100% consistentes entre la UI, los filtros, las analíticas y el envío de correos.
7. **Retrocompatibilidad Transparente de Rutas:**
   - `next.config.ts` mantiene *rewrites* automáticos desde el prefijo histórico `/clientes/*` y `/api/clientes/*` hacia `/*` y `/api/*`, asegurando que enlaces antiguos en correos sigan funcionando sin errores 404.

---

## 3. Mapa de Estructura del Repositorio

```text
portal-clientes-amex/
├── app/
│   ├── (portal)/                    # Rutas autenticadas bajo PortalShell compartido
│   │   ├── layout.tsx               # Contenedor de sesión, roles y navegación persistente
│   │   ├── page.tsx                 # Redirección inteligente a /warehouse
│   │   ├── warehouse/               # Vista principal de inventario, filtros, visor y Excel
│   │   ├── configuracion/           # Gestión de clientes, equipo interno y catálogo TIB
│   │   └── analiticas/              # Dashboard ejecutivo de adopción y auditoría interna
│   ├── api/                         # 21 API Route Handlers (REST JSON, Excel, Proxies)
│   ├── auth/v1/verify/              # Enlace seguro de verificación/activación de cuentas
│   ├── configurar/[id]/             # Edición dedicada de reglas de matching por cliente
│   ├── login/                       # Acceso unificado (email cliente o usuario interno)
│   ├── registro/                    # Auto-registro de cuentas
│   └── establecer-password/         # Flujo de definición/restablecimiento de contraseña
├── components/
│   ├── portal/                      # PortalShell (contexto de sesión y barra superior)
│   ├── warehouse/                   # WarehouseView, PhotoLightboxModal, PortalHeader
│   ├── admin/                       # AdminConfigView, Modals, StaffPanel, MatchingPreviewBox
│   ├── analytics/                   # AnalyticsDashboard, InternalAuditSection
│   ├── ui/                          # TablePaginationBar (doble paginación), PortalSkeletons
│   ├── themes/                      # Fondos temáticos dinámicos (aviación / estacionales)
│   └── ExcelExportDropdown.tsx      # Selector de exportación Excel (filtrado vs. completo)
├── lib/
│   ├── supabase/                    # Clientes anon/admin y guardias JWT (auth-guard.ts)
│   ├── tib/                         # Cliente TIB v2 (JWT + refresh), helpers y normalizadores
│   ├── portal/                      # Matching, filtros SQL, tiempo Lima, HMAC fotos/tickets, roles
│   ├── analytics/                   # Telemetría no bloqueante y agregador de logins históricos
│   └── email/                       # Integración Resend y plantillas HTML corporativas
├── worker/
│   └── tib-mirror-daemon.mjs        # Demonio autónomo 24/7 para Docker VPS (Hostinger)
├── scripts/
│   ├── migrations/                  # 8 migraciones SQL versionadas (001 a 008)
│   ├── test-*.mjs                   # 5 suites de pruebas unitarias (18 tests con node --test)
│   ├── security-check.mjs           # Escudo pre-commit contra exposición de secretos
│   ├── dry-run-tib-v2.mjs           # Auditoría en seco solo lectura contra TIB v2
│   └── restore-tib-v1-images.mjs    # Herramienta idempotente de recuperación desde TIB v1
└── DOCUMENTACION/                   # Esta documentación integral del proyecto
```

---

## 4. Flujos de Datos Clave

### A) Flujo de Llegada de un Paquete Nuevo (Miami → Cliente en Lima)
1. El almacén en Miami registra el paquete en **Cargo System (TIB v2)** con su foto `.webp`.
2. En el siguiente ciclo Express (`<= 5 min`), `amex-tib-mirror` en el VPS consulta `api.tibgrupo.com` (JWT), normaliza el WR (`507072` → `WR000507072`) y ejecuta el motor de matching contra `clientes_portal`.
3. El demonio verifica contra `paquetes_portal` (escudo *fail-closed*), inserta el delta en Supabase y los *triggers* de PostgreSQL actualizan automáticamente el catálogo `amex_portal_clientes`.
4. Si el paquete corresponde a un cliente regular activo, el demonio genera enlaces firmados `/api/foto/WR.../1?t=...` y envía el correo corporativo vía **Resend**, registrando el evento `EMAIL_ENVIADO` en `portal_eventos_uso`.

### B) Flujo de Consulta y Visualización en el Portal Web
1. El usuario inicia sesión en `/login` (por email si es cliente/superadmin, o por `username` si es equipo interno AMEX) y obtiene un JWT de Supabase Auth.
2. El navegador envía peticiones autenticadas (`authFetch` con `Authorization: Bearer <token>`) a `/api/paquetes-portal`.
3. El servidor valida el JWT (`requireAuthSession`), resuelve el rol (`Superadmin`, `Equipo Interno` o `Cliente`), aplica el filtro estricto de alcance (`applyClientScopeFilter`) y consulta PostgreSQL aprovechando los índices `GIN pg_trgm` y `B-tree`.
4. Al abrir una foto, el cliente solicita firma temporal a `/api/foto/sign` y el visor carga la imagen desde `/api/foto/[wr]/[n]?t=...`, ocultando por completo el origen de TIB.
