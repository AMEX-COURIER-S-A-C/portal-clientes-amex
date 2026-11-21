# 04. Catálogo de APIs, Roles y Arquitectura de Seguridad

## 1. Modelo de Roles y Permisos

El portal gestiona **3 niveles de acceso** resueltos en servidor (`lib/supabase/auth-guard.ts` y `lib/portal/roles.ts`):

| Rol | Identificación | Acceso a Inventario | Exportar Excel | Configuración / Analíticas |
|---|---|---|---|---|
| **Superadmin / Gerencia** | Lista autorizada en `lib/portal/superadmin.ts` (`sistemaamexcourier@gmail.com`, `gerencia@amexcourierperu.com`) | Global (`65,022+` WRs y todos los consignatarios) | Siempre permitido | Acceso total a `/configuracion`, `/configurar/[id]`, `/analiticas`, `/api/sync-all` y gestión de staff. |
| **Equipo Interno AMEX** | Registro activo en `public.usuarios_internos` | Global (`65,022+` WRs) para atención al cliente | Controlado por bandera `puede_exportar_excel` | Sin acceso a `/configuracion` ni `/analiticas`; su actividad se audita por separado. |
| **Cliente Regular** | Registro activo en `public.clientes_portal` | **Aislado estrictamente** a sus reglas (`usuario_id`, `usuario_email`, `alias_palabras_clave`, `palabras_clave_grupo`) | Permitido solo sobre sus propios paquetes | Solo `/warehouse` y gestión de su propia contraseña. |

---

## 2. Inventario Completo de los 22 Endpoints API

### A) Autenticación y Perfil
| Endpoint | Métodos | Guardia de Seguridad | Función |
|---|---|---|---|
| `/api/auth/login` | `POST` | Público (validación de credenciales) | Login unificado: acepta email (cliente/superadmin) o `username` (equipo interno AMEX) y resuelve sesión en Supabase Auth. |
| `/api/auth/perfil` | `GET` | `requireAuthSession` | Devuelve el perfil autenticado, rol resuelto (`isSuperadmin`, `isInternalStaff`), `canExportExcel` y conteo de sistema. |
| `/auth/v1/verify` | `GET` | Token de verificación Supabase | Procesa enlaces de activación y restablecimiento de contraseña bajo el dominio del portal. |

### B) Inventario, Búsqueda y Exportación
| Endpoint | Métodos | Guardia de Seguridad | Función |
|---|---|---|---|
| `/api/paquetes-portal` | `POST` | `requireAuthSession` | Consulta paginada (`50` filas/pág.) con todos los filtros (`wr`, `tracking`, `consignatario`, `tipo`, `estado`, fechas en hora Lima, peso) y aislamiento automático por rol. |
| `/api/tracking` | `GET` | `requireAuthSession` | Búsqueda puntual de paquete por tracking/WR respetando el alcance del usuario. |
| `/api/listado-amex` | `GET` | `requireAuthSession` | Buscador del catálogo de consignatarios (`amex_portal_clientes` global para Superadmin/Staff; consignatarios asignados para clientes regulares). |
| `/api/exportar-excel` | `POST` | `requireAuthSession` | Genera archivos `.xlsx` reales con `write-excel-file`, aplicando filtros vigentes y verificando permiso `canExportExcel`. |

### C) Proxies Seguros de Media y Tickets PDF (Marca Blanca)
| Endpoint | Métodos | Guardia de Seguridad | Función |
|---|---|---|---|
| `/api/foto/sign` | `POST` | `requireAuthSession` | Verifica pertenencia del WR al usuario y emite URLs firmadas con HMAC (`/api/foto/[wr]/[n]?t=...`). |
| `/api/foto/[wr]/[n]` | `GET` | `verifyPhotoToken` (HMAC-SHA256) | Proxy de imágenes: valida firma en tiempo constante, descarga desde host autorizado (`www.tibcourier.com` o `www.tibgrupo.com`) y hace stream al navegador sin revelar TIB. |
| `/api/ticket/sign` | `POST` | `requireSuperadmin` | Emite enlace firmado con namespace aislado (`ticket.<WR>`) para tickets PDF. |
| `/api/ticket/[wr]` | `GET` | `verifyTicketToken` (HMAC-SHA256) | Proxy de recibos PDF: descarga desde TIB v2 (`/warehouse/warehouse/receipt/pdf/{id}/preview` con JWT de servidor y fallback) o PDF legacy de `tibcourier.com`. |

### D) Administración de Clientes, Matching y Staff (Solo Superadmin)
| Endpoint | Métodos | Guardia de Seguridad | Función |
|---|---|---|---|
| `/api/listar-portal` | `GET` | `requireSuperadmin` | Lista cuentas de clientes con sus reglas de matching y métricas de paquetes. |
| `/api/crear-usuario` | `POST` | `requireSuperadmin` | Crea cuenta en Auth + `clientes_portal`, vincula paquetes históricos y envía correo de activación. |
| `/api/actualizar-usuario` | `GET`, `PUT` | `requireSuperadmin` | Consulta y actualiza datos, `alias_palabras_clave` y `palabras_clave_grupo` de un cliente. |
| `/api/toggle-estado-cliente` | `POST` | `requireSuperadmin` | Activa o desactiva una cuenta de cliente. |
| `/api/reenviar-activacion` | `POST` | `requireSuperadmin` | Reenvía correo de bienvenida/activación vía Resend. |
| `/api/restablecer-password` | `POST` | `requireSuperadmin` | Genera y envía enlace de restablecimiento de contraseña vía Resend. |
| `/api/preview-matching` | `POST` | `requireSuperadmin` | Simulador en vivo: calcula exactamente qué consignatarios y cuántos paquetes coincidirían antes de guardar reglas, alertando sobre cuentas compartidas. |
| `/api/usuarios-internos` | `GET`, `POST`, `PATCH`, `DELETE` | `requireSuperadmin` | CRUD completo de cuentas del Equipo Interno AMEX y sus permisos de Excel. |
| `/api/sync-all` | `POST` | `requireSuperadmin` | Disparador manual de sincronización delta contra TIB v2 (con fallback automático a v1). |

### E) Analíticas y Telemetría
| Endpoint | Métodos | Guardia de Seguridad | Función |
|---|---|---|---|
| `/api/analiticas-uso` | `GET` | `requireSuperadmin` | Consolida KPIs reales (logins históricos y del período, búsquedas, fotos vistas, descargas Excel, correos automáticos, salud de cartera) y auditoría separada de Equipo Interno. |
| `/api/telemetria/evento` | `POST` | `requireAuthSession` | Registra eventos de uso del portal en `portal_eventos_uso` (con anonimización de IP y detección de dispositivo/navegador). |

---

## 3. Arquitectura de Seguridad en Profundidad

1. **Autenticación estricta por Bearer Token:**
   - El frontend inyecta automáticamente el JWT vigente vía `lib/portal/authFetch.ts`.
   - El servidor valida cada token directamente contra Supabase Auth (`lib/supabase/auth-guard.ts`) antes de ejecutar cualquier lógica.
2. **Row Level Security (RLS) blindado y optimizado en PostgreSQL:**
   - `portal_eventos_uso`: RLS activado sin políticas públicas (solo accesible por backend `service_role`).
   - `paquetes_portal` y `clientes_portal`: políticas separadas (`FOR SELECT` vs. `FOR INSERT/UPDATE/DELETE`) evaluando `(SELECT auth.jwt())` una sola vez por consulta (`0` warnings `auth_rls_initplan` y `0` `multiple_permissive_policies`).
   - `usuarios_internos`: cada usuario autenticado solo puede leer su propio registro (`(SELECT auth.uid()) = id`).
3. **Hardening de funciones `SECURITY DEFINER`:**
   - Las 5 funciones de catálogo/trigger tienen `search_path = public, pg_temp` fijo y `EXECUTE` revocado para `PUBLIC`, `anon` y `authenticated` (`GRANT EXECUTE` exclusivo para `service_role` en `recalcular_consignatario_catalogo`).
4. **Protección Anti-SSRF y Criptografía de Media:**
   - Tanto `lib/portal/photo-urls.ts` como `lib/portal/ticket-link.ts` validan protocolo `https:` y lista blanca estricta de dominios (`www.tibcourier.com`, `www.tibgrupo.com`).
   - Verificación HMAC-SHA256 con `crypto.timingSafeEqual` y separación de espacios de nombres entre tokens de foto y tokens de ticket.
5. **Control de Caché HTTP (`next.config.ts`):**
   - Cabeceras `Cache-Control: no-cache, no-store, must-revalidate` en HTML y APIs para evitar fuga de sesiones cacheadas, permitiendo caché inmutable únicamente en `/_next/static` e imágenes públicas.
6. **Escudo Pre-Commit (`scripts/security-check.mjs`):**
   - Escanea todos los archivos rastreados del repositorio verificando `0` tokens JWT, llaves de Supabase, claves de Resend o contraseñas hardcodeadas antes de cada commit/despliegue.
