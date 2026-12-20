# 04. Catálogo de APIs, Roles y Arquitectura de Seguridad

## 1. Modelo de Roles y Permisos

El portal gestiona **3 niveles de acceso** resueltos en servidor (`lib/supabase/auth-guard.ts`, `lib/portal/roles.ts` y `lib/portal/rotulosPermissions.ts`):

| Rol | Identificación | Acceso a Inventario | Exportar Excel | Módulo Rótulos y Boletas | Configuración / Analíticas |
|---|---|---|---|---|---|
| **Superadmin / Gerencia** | Lista autorizada en `lib/portal/superadmin.ts` (`sistemaamexcourier@gmail.com`, `gerencia@amexcourierperu.com`) | Global (`65,022+` WRs y todos los consignatarios) | Siempre permitido | Acceso total (todos los estados y clientes) | Acceso total a `/configuracion`, `/configurar/[id]`, `/analiticas`, `/api/sync-all` y gestión de staff. |
| **Equipo Interno AMEX** | Registro activo en `public.usuarios_internos` | Global (`65,022+` WRs) para atención al cliente | Controlado por bandera `puede_exportar_excel` | Controlado por perfil (`ATC_COBRANZA`, `ALMACEN`, `SUPERVISOR`, `PERSONALIZADO`) | Sin acceso a `/configuracion` ni `/analiticas`; su actividad se audita por separado. |
| **Cliente Regular** | Registro activo en `public.clientes_portal` | **Aislado estrictamente** a sus reglas (`usuario_id`, `usuario_email`, `alias_palabras_clave`, `palabras_clave_grupo`) | Permitido solo sobre sus propios paquetes | **Oculto por defecto**; habilitado por cliente vía bandera `acceso_rotulos` (guardia `403` en APIs) | Solo `/warehouse` (y `/rotulos-boletas` si está habilitado) y gestión de su propia contraseña. |

---

## 2. Inventario Completo de los 35 Endpoints API y Auth

### A) Autenticación, Recuperación y Perfil
| Endpoint | Métodos | Guardia de Seguridad | Función |
|---|---|---|---|
| `/api/auth/login` | `POST` | Público + **Rate Limiting** (`30/15m` IP, `10/15m` IP+cuenta) | Login unificado: acepta email (cliente/superadmin) o `username` (equipo interno AMEX), valida estado activo y resuelve sesión en Supabase Auth. |
| `/api/auth/recuperar-password` | `POST` | Público + **Rate Limiting** (`10/15m` IP, `3/15m` correo) | Recuperación autoservicio de contraseña con respuesta genérica anti-enumeración; envía enlace marca blanca vía Resend únicamente a clientes activos en `clientes_portal`. |
| `/api/auth/perfil` | `GET` | `requireAuthSession` | Devuelve el perfil autenticado, rol resuelto (`isSuperadmin`, `isInternalStaff`), `canExportExcel`, `canAccessRotulos`, permisos granulares de rótulos y conteo de sistema (revalidado en vivo). |
| `/auth/v1/verify` | `GET` | Token de verificación Supabase + **Rate Limiting** (`30/5m` IP) | Procesa enlaces marca blanca de activación y restablecimiento de contraseña bajo el dominio del portal. |

### B) Inventario, Búsqueda y Exportación
| Endpoint | Métodos | Guardia de Seguridad | Función |
|---|---|---|---|
| `/api/paquetes-portal` | `POST` | `requireAuthSession` | Consulta paginada (`50` filas/pág.) con todos los filtros (`wr`, `tracking`, multiconsignatario `consignatarios[]`, `tipo`, `estado`, fechas en hora Lima, peso) y aislamiento automático por rol. |
| `/api/tracking` | `GET` | `requireAuthSession` | Búsqueda puntual de paquete por tracking/WR respetando el alcance del usuario. |
| `/api/listado-amex` | `GET` | `requireAuthSession` | Buscador del catálogo de consignatarios (`amex_portal_clientes` global para Superadmin/Staff; consignatarios asignados para clientes regulares). |
| `/api/exportar-excel` | `POST` | `requireAuthSession` | Genera archivos `.xlsx` reales con `write-excel-file`, aplicando filtros vigentes y verificando permiso `canExportExcel`. |

### C) Proxies Seguros de Media y Tickets PDF (Marca Blanca)
| Endpoint | Métodos | Guardia de Seguridad | Función |
|---|---|---|---|
| `/api/foto/sign` | `POST` | `requireAuthSession` | Verifica pertenencia del WR al usuario y emite URLs firmadas con HMAC (`/api/foto/[wr]/[n]?t=...`). |
| `/api/foto/[wr]/[n]` | `GET` | `verifyPhotoToken` (HMAC-SHA256) | Proxy de imágenes: valida firma en tiempo constante, descarga desde host autorizado (`www.tibcourier.com` o `www.tibgrupo.com`) con timeout controlado y hace stream al navegador sin revelar TIB. |
| `/api/ticket/sign` | `POST` | `requireSuperadminSession` | Emite enlace firmado con namespace aislado (`ticket.<WR>`) para tickets PDF. |
| `/api/ticket/[wr]` | `GET` | `verifyTicketToken` (HMAC-SHA256) | Proxy de recibos PDF: descarga desde TIB v2 (`/warehouse/warehouse/receipt/pdf/{id}/preview` con JWT de servidor y fallback) o PDF legacy de `tibcourier.com`. |

### D) Módulo Rótulos y Boletas de Agencias + Bridge ERP
| Endpoint | Métodos | Guardia de Seguridad | Función |
|---|---|---|---|
| `/api/rotulos-boletas` | `GET`, `POST` | `requireAuthSession` + `canAccessRotulos` (`403` si no habilitado) | Lista avisos paginados con estadísticas unificadas (RPC `get_rotulos_agencia_stats`) y crea nuevas solicitudes de envío nacional (`SHALOM`, `OLVA`, `MARVISUR`, `FLORES`, `CRUZ_DEL_SUR`, `OTRA`). |
| `/api/rotulos-boletas/[id]` | `GET`, `PATCH`, `DELETE` | `requireAuthSession` + `canAccessRotulos` | Consulta detalle, edita solicitudes en estado `PENDIENTE` (o según rol) y gestiona anulación/borrado controlado. |
| `/api/rotulos-boletas/[id]/estado` | `POST` | `requireAuthSession` + permisos granulares de flujo | Ejecuta transiciones del flujo de 4 estados (`PENDIENTE` → `EN_PREPARACION` → `DESPACHADO` / `ANULADO`) y registro de embalaje/bultos reales con control de concurrencia optimista (`409`). |
| `/api/rotulos-boletas/[id]/evidencias` | `POST` | `requireAuthSession` + permisos de embalaje/despacho | Sube fotos/evidencias de `EMBALAJE` o `BOLETA` hacia Cloudflare R2 validando MIME y tamaño. |
| `/api/rotulos-boletas/evidencia/[evidenciaId]` | `GET`, `DELETE` | Token HMAC (`verifyEvidenceToken`) / `requireAuthSession` | Proxy seguro de lectura desde Cloudflare R2 y eliminación controlada de evidencias. |
| `/api/agencias/shalom` | `GET` | `requireAuthSession` | Consulta el catálogo nacional de 507 agencias Shalom y ubigeo peruano (`lib/data/shalomAgenciesSnapshot.json`). |
| `/api/bridge/rotulos-pendientes` | `GET` | `requireBridgeAuth` (Bearer secret dedicado `ERP_BRIDGE_SECRET`) | Expone solicitudes listas para importar al Módulo 8 del ERP Maestro en formato `slotData` (incluyendo `modalidad` dedicada). |
| `/api/bridge/rotulos-pendientes/[id]/importado` | `POST` | `requireBridgeAuth` | Marca una solicitud como importada al ERP registrando `importado_erp_en`, `importado_erp_por` y `erp_lote_id`. |

### E) Administración de Clientes, Matching y Staff (Solo Superadmin)
| Endpoint | Métodos | Guardia de Seguridad | Función |
|---|---|---|---|
| `/api/listar-portal` | `GET` | `requireSuperadminSession` | Lista cuentas de clientes con sus reglas de matching, estado `acceso_rotulos` y métricas de paquetes. |
| `/api/crear-usuario` | `POST` | `requireSuperadminSession` | Crea cuenta en Auth + `clientes_portal` (con `acceso_rotulos: false` por defecto), vincula paquetes históricos y envía correo de activación. |
| `/api/actualizar-usuario` | `GET`, `PUT` | `requireSuperadminSession` | Consulta y actualiza datos, `alias_palabras_clave`, `palabras_clave_grupo` y `acceso_rotulos` de un cliente con revinculación atómica RPC. |
| `/api/toggle-estado-cliente` | `POST` | `requireSuperadminSession` | Activa o desactiva una cuenta de cliente. |
| `/api/toggle-rotulos-cliente` | `POST` | `requireSuperadminSession` | Habilita o revoca el acceso al módulo Rótulos y Boletas para un cliente específico en tiempo real. |
| `/api/actualizar-notificaciones-cliente` | `POST` | `requireSuperadminSession` | Activa o desactiva individualmente los correos automáticos (`Recibido`, `Enviado`, `Entregado`) por cliente. |
| `/api/configuracion-notificaciones` | `GET`, `PUT` | `requireSuperadminSession` | Lee y actualiza la hora global del resumen nocturno (hora Perú, default `22:00`) en `portal_notificaciones_config`. |
| `/api/reenviar-activacion` | `POST` | `requireSuperadminSession` | Reenvía correo de bienvenida/activación vía Resend. |
| `/api/restablecer-password` | `POST` | `requireSuperadminSession` | Genera y envía enlace administrativo de restablecimiento de contraseña vía Resend. |
| `/api/preview-matching` | `POST` | `requireSuperadminSession` | Simulador en vivo: calcula exactamente qué consignatarios y cuántos paquetes coincidirían antes de guardar reglas, alertando sobre cuentas compartidas. |
| `/api/usuarios-internos` | `GET`, `POST`, `PATCH`, `DELETE` | `requireSuperadminSession` | CRUD completo de cuentas del Equipo Interno AMEX, permisos de Excel y perfiles granulares de Rótulos. |
| `/api/sync-all` | `POST` | `requireSuperadminSession` | Disparador manual de sincronización delta contra TIB v2 (con fallback automático a v1). |

### F) Analíticas, Telemetría y Control de Despliegues
| Endpoint | Métodos | Guardia de Seguridad | Función |
|---|---|---|---|
| `/api/analiticas-uso` | `GET` | `requireSuperadminSession` | Consolida KPIs reales (logins históricos y del período, búsquedas, fotos vistas, descargas Excel, correos automáticos, salud de cartera) y auditoría separada de Equipo Interno. |
| `/api/telemetria/evento` | `POST` | `requireAuthSession` | Registra eventos de uso del portal en `portal_eventos_uso` (con anonimización de IP y detección de dispositivo/navegador). |
| `/api/version` | `GET` | Público + **Rate Limiting** (`120/1m` IP) | Devuelve el `buildId` del despliegue activo (`no-store`) sin tocar base de datos, permitiendo auto-recarga silenciosa cuando hay un nuevo despliegue en Vercel. |

---

## 3. Arquitectura de Seguridad en Profundidad

1. **Autenticación estricta por Bearer Token y cierre de autorregistro:**
   - El frontend inyecta automáticamente el JWT vigente vía `lib/portal/authFetch.ts` (`cache: 'no-store'`).
   - El servidor valida cada token directamente contra Supabase Auth (`lib/supabase/auth-guard.ts`) antes de ejecutar cualquier lógica.
   - La ruta `/registro` mantiene **deshabilitado el autorregistro público** (sin `auth.signUp()` ni escritura directa en `clientes_portal`); todas las altas se gestionan exclusivamente por Superadmin.
2. **Rate Limiting y protección anti-enumeración (`lib/security/rateLimit.ts`):**
   - Limitador de ventana deslizante acotado en memoria con cabeceras estándar (`Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`) en `/api/auth/login`, `/api/auth/recuperar-password`, `/auth/v1/verify` y `/api/version`.
   - En `/login`, los rechazos definitivos (`400`/`401`/`403`/`429`) bloquean cualquier fallback directo al SDK cliente de Supabase.
   - `/api/auth/recuperar-password` responde con un mensaje genérico idéntico (`HTTP 200`) para evitar enumeración de correos y solo emite enlaces de recuperación para clientes activos verificados en `clientes_portal`.
3. **Política de Seguridad de Contenidos (CSP activa) y HSTS (`lib/security/csp.ts` + `next.config.ts`):**
   - `Content-Security-Policy` activa (promovida desde `Report-Only`) restringiendo orígenes de `script-src`, `style-src`, `img-src`, `connect-src`, `font-src`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'` y `form-action 'self'`.
   - En producción, elimina `'unsafe-eval'`, habilita `upgrade-insecure-requests` y agrega `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`.
   - Acompañada de `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `COOP` y `CORP`.
4. **Row Level Security (RLS) blindado y optimizado en PostgreSQL:**
   - `portal_eventos_uso`: RLS activado sin políticas públicas (solo accesible por backend `service_role`).
   - `paquetes_portal`, `clientes_portal` y `solicitudes_rotulo_agencia`: políticas separadas evaluando `(SELECT auth.jwt())` una sola vez por consulta (`0` warnings `auth_rls_initplan`).
   - `usuarios_internos`: cada usuario autenticado solo puede leer su propio registro (`(SELECT auth.uid()) = id`).
5. **Hardening de funciones `SECURITY DEFINER`:**
   - Funciones de catálogo, revinculación atómica y estadísticas con `search_path = public, pg_temp` fijo y `EXECUTE` revocado para `PUBLIC`, `anon` y `authenticated`.
6. **Protección Anti-SSRF y Criptografía de Media:**
   - `lib/portal/photo-urls.ts`, `lib/portal/ticket-link.ts` y `lib/rotulos/evidenceLink.ts` validan lista blanca estricta de dominios y verificación HMAC-SHA256 con `crypto.timingSafeEqual` y separación de namespaces.
7. **Control de Caché HTTP (`next.config.ts`) y Revalidación en Vivo:**
   - `Cache-Control: no-store, no-cache, must-revalidate` en `/api/*` y `/auth/*`; `no-cache` en documentos HTML preservando `bfcache`.
   - `PortalShell.tsx` + `lib/portal/liveReloadGuard.ts` revalidan permisos en vivo al enfocar/volver a la pestaña y detectan despliegues nuevos vía `/api/version`.
8. **Escudo Pre-Commit y CI Automatizado (`scripts/security-check.mjs` + `.github/workflows/ci.yml`):**
   - Escanea archivos rastreados verificando `0` tokens JWT, llaves de Supabase, claves de Resend o contraseñas literales antes de cada commit y en cada push/PR en GitHub Actions.
