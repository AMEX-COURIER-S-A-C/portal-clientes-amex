# 06. Módulos Funcionales, Componentes y Experiencia de Usuario (UX)

## 1. Mapa de Rutas de la Aplicación

| Ruta | Acceso | Propósito Principal |
|---|---|---|
| `/` | Autenticado | Redirección inmediata a `/warehouse`. |
| `/login` | Público | Acceso unificado (clientes/superadmin por email o equipo interno por `username`) con modal de **recuperación autoservicio de contraseña** por correo. |
| `/registro` | Público (informativo) | Pantalla institucional de acceso controlado: informa que el alta de casilleros es gestionada exclusivamente por AMEX Courier (autorregistro público cerrado). |
| `/establecer-password` | Token de enlace | Definición inicial o cambio de contraseña desde correos marca blanca de activación/recuperación. |
| `/warehouse` | Todos los roles | **Vista central:** consulta paginada de paquetes, filtro multiconsignatario, filtros avanzados, carrusel fotográfico y Excel. |
| `/rotulos-boletas` | Superadmin / Staff autorizado / Clientes con `acceso_rotulos` | **Módulo de envíos nacionales:** creación y seguimiento de avisos de agencia (`Shalom 507`, `Olva`, `Marvisur`, etc.), flujo operativo de 4 estados, evidencias en R2 y puente con ERP Módulo 8. |
| `/configuracion` | Solo Superadmin | Administración de clientes (incluyendo toggle individual de acceso a Rótulos), equipo interno AMEX y catálogo TIB paginado. |
| `/configurar/[id]` | Solo Superadmin | Edición completa de reglas de matching (`alias_palabras_clave` + `palabras_clave_grupo`), permisos de módulos y simulador en vivo. |
| `/analiticas` | Solo Superadmin | Inteligencia de adopción de clientes, logins históricos y auditoría separada de equipo interno. |
| `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx` | Global | Pantallas corporativas AMEX ante errores inesperados (con `retry()` y código `digest`) y rutas inexistentes (HTTP `404`). |

> **Retrocompatibilidad:** Cualquier enlace histórico con prefijo `/clientes/*` redirige de forma transparente vía `next.config.ts`.

---

## 2. Desglose Funcional por Módulo

### 2.1 Módulo Warehouse (`/warehouse`)
- **Archivos principales:** `app/(portal)/warehouse/page.tsx`, `components/warehouse/WarehouseView.tsx`, `components/warehouse/WarehouseAdvancedFiltersPanel.tsx`, `components/warehouse/PhotoLightboxModal.tsx`, `components/ExcelExportDropdown.tsx`, `components/ui/TablePaginationBar.tsx`.
- **Experiencia de Búsqueda y Filtros:**
  - **Campos `# Warehouse` y `# Tracking`:** grupo compuesto con anillo `focus-within` unificado (sin recortar el botón de limpieza `X`) y botón lupa de borde completo. La búsqueda en texto es **estrictamente manual** (`Enter`, lupa o `BUSCAR`), mientras que limpiar recarga de inmediato.
  - **Filtro Multiconsignatario:** buscador integrado sobre catálogo (`3,468+` consignatarios) con selección múltiple, cierre automático al seleccionar y fijado (*pinning*) de los consignatarios activos al reabrir el desplegable.
  - **Selectores inmediatos:** `Tipo de Paquete` (`CAJA`, `BOLSA`, `SOBRE`, `OTRO`) y `Estado` (`RECIBIDO`, `ENVIADO`, `ENTREGADO`).
  - **Filtros Avanzados (`FILTROS Y FECHAS`):** presets rápidos anclados a **hora oficial de Lima (`America/Lima`, UTC-5)** (`Hoy`, `Ayer`, `Últimos 7 días`, `Últimos 30 días`, `Este mes`, `Mes anterior`), selector de fecha por registro o modificación, y rango de peso (`kg`).
  - **Persistencia en sesión:** recuerda filtros activos y página actual en `sessionStorage` al navegar entre vistas.
- **Doble Paginación y Scroll Inteligente:**
  - Componente reutilizable `TablePaginationBar` visible arriba y abajo de la tabla con conteo exacto visible.
  - Paginar desde arriba mantiene la posición del scroll; paginar desde abajo desplaza suavemente al inicio de la tabla (`scrollMarginTop: 72px`).
- **Optimización Específica para Celulares (`< 768px`):**
  - `enterKeyHint="search"` muestra la tecla nativa **Buscar** en iOS y Android.
  - Al ejecutar una búsqueda desde celular, cierra automáticamente el teclado virtual (`dismissMobileKeyboard`) y baja suavemente al inicio de la tabla.
- **Visor Fotográfico Multipágina (`PhotoLightboxModal`):**
  - Carrusel con decodificación atómica de carga, metadatos del WR (consignatario, peso, tipo de paquete y tracking), navegación por teclado, cierre con `ESC` y enlaces firmados `/api/foto/[wr]/[n]?t=...`.
- **Exportación a Excel (`ExcelExportDropdown`):**
  - Exportación real `.xlsx` con los filtros aplicados actualmente o vista completa (visible solo si `canExportExcel === true`).

---

### 2.2 Módulo Rótulos y Boletas de Agencias (`/rotulos-boletas`)
- **Archivos principales:** `app/(portal)/rotulos-boletas/page.tsx`, `components/rotulos/RotulosBoletasView.tsx`, `components/rotulos/RotuloSolicitudCard.tsx`, `components/rotulos/RotuloSolicitudFormModal.tsx`, `components/rotulos/RotuloWorkflowModals.tsx`, `components/rotulos/ShalomAgencySelector.tsx`, `components/rotulos/NationalAgencySelector.tsx`.
- **Control de Acceso Progresivo:**
  - Oculto por defecto para nuevos clientes (`acceso_rotulos = false`); Superadmin puede activarlo/desactivarlo por cliente desde `/configuracion` o `/configurar/[id]` con revalidación en vivo y guardias `403` en el backend.
- **Flujo Operativo Simplificado de 4 Estados:**
  - `PENDIENTE` → `EN_PREPARACION` → `DESPACHADO` (y `ANULADO`), con KPIs unificados vía RPC (`Pendientes`, `En Preparación`, `Despachados`, `Anulados` y alerta de `Rezagados > 24h`).
  - Selección obligatoria de `modalidad_envio` (`TERRESTRE` / `AEREO`) en todas las agencias, selector de 507 agencias Shalom con ubigeo de 3 niveles (Departamento / Provincia / Distrito) y validación estricta de `cajas_estimadas >= 1`.
  - Evidencias fotográficas opcionales de embalaje y obligatorias/respaldo de boleta almacenadas en Cloudflare R2 y servidas vía proxy firmado.
  - Tarjetas bloqueadas tras salir de `PENDIENTE` incluyen acción directa de contacto al WhatsApp oficial AMEX (`+51 942 804 464`).
  - Puente directo hacia el ERP Maestro (Módulo 8) mediante `/api/bridge/rotulos-pendientes`.

---

### 2.3 Módulo de Configuración (`/configuracion` y `/configurar/[id]`)
- **Archivos principales:** `app/(portal)/configuracion/page.tsx`, `components/admin/AdminConfigView.tsx`, `components/admin/AdminClientModals.tsx`, `components/admin/InternalStaffPanel.tsx`, `components/admin/MatchingPreviewBox.tsx`, `components/admin/TibConsigneeSearchInput.tsx`, `app/configurar/[id]/page.tsx`.
- **3 sub-pestañas integradas:**
  1. **Clientes del Portal:** alta rápida, edición en modal o página dedicada, activación/suspensión, interruptor individual de **Rótulos y Boletas**, nueva columna **Alertas Email** (`Recibido`, `Enviado`, `Entregado` independientes, por defecto solo `Recibido = ON`), **selector global de hora nocturna (Hora Perú, default `22:00`)**, reenvío de activación/restablecimiento de contraseña y buscador instantáneo.
  2. **Equipo Interno AMEX:** gestión de trabajadores con acceso por `username`, estado activo, permiso `puede_exportar_excel` y perfil operativo de Rótulos (`ATC_COBRANZA`, `ALMACEN`, `SUPERVISOR`, `PERSONALIZADO`).
  3. **Catálogo Consignatarios TIB:** directorio paginado con doble barra `TablePaginationBar`, buscador en tiempo real y desglose por estado (`Recibidos`, `Enviados`, `Entregados`).
- **Simulador de Matching en Vivo (`MatchingPreviewBox`):** muestra exactamente cuántos consignatarios y paquetes serán vinculados antes de guardar cambios, advirtiendo visualmente sobre siglas amplias o cuentas compartidas.

---

### 2.4 Módulo de Analíticas y Auditoría (`/analiticas`)
- **Archivos principales:** `app/(portal)/analiticas/page.tsx`, `components/analytics/AnalyticsDashboard.tsx`, `components/analytics/InternalAuditSection.tsx`, `lib/analytics/loginStats.ts`.
- **Analíticas de Clientes:**
  - Filtros de período (`7`, `15`, `30`, `90` días y `Todo el año`) + botón de refresco y exportación CSV.
  - Tarjetas KPI ejecutivas: **Logins Históricos** (con ingresos hoy en hora Lima), **Búsquedas de Paquetes**, **Fotos Almacén Vistas**, **Reportes Descargados**, **Correos Automáticos** y **Cliente Más Activo**.
  - **Salud de la Base de Clientes:** Tasa de Activación, Nunca Ingresaron, Clientes en Riesgo y Solo Reciben Correos.
  - **Directorio de Clientes y Modal de Auditoría:** línea de tiempo de actividad por cliente con doble paginación (`TablePaginationBar`).
- **Auditoría de Equipo Interno (`InternalAuditSection`):**
  - Pestaña independiente para auditar logins, búsquedas, fotos vistas y descargas Excel realizadas por trabajadores AMEX.

---

### 2.5 Resiliencia, Navegación y Pulido Visual (UI/UX)
- **Cabecera siempre fija (`PortalHeader.tsx`) + Drawer de Módulos (`PortalSidebarDrawer.tsx`):** elevación al desplazarse y soporte `safe-area-inset-top` para móviles.
- **Revalidación en vivo y auto-recarga silenciosa (`PortalShell.tsx` + `lib/portal/liveReloadGuard.ts`):** sincroniza permisos en caliente al cambiar de pestaña/foco y recarga de forma segura con protección antiloop cuando Vercel publica un nuevo `buildId`.
- **Modales nativos (`NativeModalDialog.tsx`):** migrados a `<dialog>.showModal()` con Top Layer, trampa de foco nativa y fallback para `closedby="any"` en Safari.
- **Esqueletos GPU (`PortalSkeletons.tsx`):** transiciones instantáneas sin pantallas en blanco entre módulos.
- **Estándar Horario Único (`lib/portal/limaTime.ts`):** todas las fechas visibles, filtros y reportes usan `America/Lima` (UTC-5).
- **Límites de error globales (`app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx`):** recuperación guiada con branding AMEX sin exponer trazas técnicas al cliente.
