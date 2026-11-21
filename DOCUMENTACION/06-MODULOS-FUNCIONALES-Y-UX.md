# 06. Módulos Funcionales, Componentes y Experiencia de Usuario (UX)

## 1. Mapa de Rutas de la Aplicación

| Ruta | Acceso | Propósito Principal |
|---|---|---|
| `/` | Autenticado | Redirección inmediata a `/warehouse`. |
| `/login` | Público | Acceso unificado: clientes/superadmin por email o equipo interno por `username`. |
| `/registro` | Público | Alta asistida de nuevas cuentas de clientes. |
| `/establecer-password` | Token de enlace | Definición inicial o cambio de contraseña desde correos de activación/recuperación. |
| `/warehouse` | Todos los roles | **Vista central:** consulta paginada de paquetes, filtros avanzados, fotos y Excel. |
| `/configuracion` | Solo Superadmin | Administración de clientes, equipo interno AMEX y catálogo TIB paginado. |
| `/configurar/[id]` | Solo Superadmin | Edición completa de reglas de matching (`alias_palabras_clave` + `palabras_clave_grupo`) con simulador en vivo. |
| `/analiticas` | Solo Superadmin | Inteligencia de adopción de clientes, logins históricos y auditoría separada de equipo interno. |

> **Retrocompatibilidad:** Cualquier enlace histórico con prefijo `/clientes/*` redirige de forma transparente vía `next.config.ts`.

---

## 2. Desglose Funcional por Módulo

### 2.1 Módulo Warehouse (`/warehouse`)
- **Archivos principales:** `app/(portal)/warehouse/page.tsx`, `components/warehouse/WarehouseView.tsx`, `components/warehouse/PhotoLightboxModal.tsx`, `components/ExcelExportDropdown.tsx`, `components/ui/TablePaginationBar.tsx`.
- **Experiencia de Búsqueda y Filtros:**
  - **Campos `# Warehouse` y `# Tracking`:** diseño de grupo integrado con botón lupa de borde completo (`100%` alto, resaltado en naranja AMEX al escribir) + botón `X` de limpieza inmediata. La búsqueda en texto es **estrictamente manual** (al pulsar `Enter`, la lupa o `BUSCAR`, evitando consultas innecesarias mientras se teclea), mientras que limpiar con `X` o quitar el chip recarga de inmediato.
  - **Buscador Integrado de Consignatarios:** campo `<input>` directo dentro de la fila principal (sin doble buscador interno), selección estricta de catálogo (`3,468+` consignatarios), selección automática de texto al enfocar para cambiar rápido de cliente y restauración automática si se cierra sin elegir otro.
  - **Selectores inmediatos:** `Tipo de Paquete` (`CAJA`, `BOLSA`, `SOBRE`, `OTRO`) y `Estado` (`RECIBIDO`, `ENVIADO`, `ENTREGADO`).
  - **Filtros Avanzados (`FILTROS Y FECHAS`):** presets rápidos anclados a **hora oficial de Lima (`America/Lima`, UTC-5)** (`Hoy`, `Ayer`, `Últimos 7 días`, `Últimos 30 días`, `Este mes`, `Mes anterior`), selector de fecha por registro o modificación, y rango de peso (`kg`).
  - **Persistencia en sesión:** recuerda filtros activos y página actual en `sessionStorage` al navegar entre vistas.
- **Doble Paginación y Scroll Inteligente:**
  - Componente reutilizable `TablePaginationBar` visible tanto **arriba** como **abajo** de la tabla (incluso con 1 sola página para mostrar el conteo exacto).
  - Paginar desde arriba mantiene la posición del scroll; paginar desde abajo desplaza suavemente al inicio de la tabla (`scrollMarginTop: 72px`).
- **Optimización Específica para Celulares (`< 768px`):**
  - `enterKeyHint="search"` muestra la tecla nativa **Buscar** en iOS y Android.
  - Al ejecutar una búsqueda desde celular (lupa, teclado o `BUSCAR`), cierra automáticamente el teclado virtual (`dismissMobileKeyboard`) y baja suavemente al inicio de la tabla apenas cargan los resultados (en PC/tablets `>= 768px` se mantiene estático).
- **Visor Fotográfico (`PhotoLightboxModal`):**
  - Título normalizado (`Foto de Recepción Miami — #WR000507072`, sin prefijos duplicados), soporte multipágina para múltiples fotos, cierre con `ESC` o clic externo y apertura en tamaño original mediante enlace firmado `/api/foto/[wr]/[n]?t=...`.
- **Exportación a Excel (`ExcelExportDropdown`):**
  - Exportación real `.xlsx` con los filtros aplicados actualmente o vista completa (visible solo si `canExportExcel === true`).

---

### 2.2 Módulo de Configuración (`/configuracion` y `/configurar/[id]`)
- **Archivos principales:** `app/(portal)/configuracion/page.tsx`, `components/admin/AdminConfigView.tsx`, `components/admin/AdminClientModals.tsx`, `components/admin/InternalStaffPanel.tsx`, `components/admin/MatchingPreviewBox.tsx`, `components/admin/TibConsigneeSearchInput.tsx`, `app/configurar/[id]/page.tsx`.
- **3 sub-pestañas integradas:**
  1. **Clientes del Portal:** alta rápida, edición en modal o página dedicada, activación/suspensión, reenvío de activación/restablecimiento de contraseña y buscador instantáneo.
  2. **Equipo Interno AMEX:** gestión de trabajadores con acceso por `username`, control de estado activo y conmutador de permiso `puede_exportar_excel`.
  3. **Catálogo Consignatarios TIB:** directorio paginado con doble barra `TablePaginationBar` (arriba y abajo), buscador en tiempo real y desglose por estado (`Recibidos`, `Enviados`, `Entregados`).
- **Simulador de Matching en Vivo (`MatchingPreviewBox`):** muestra exactamente cuántos consignatarios y paquetes serán vinculados antes de guardar cambios, advirtiendo visualmente sobre siglas amplias o cuentas compartidas.

---

### 2.3 Módulo de Analíticas y Auditoría (`/analiticas`)
- **Archivos principales:** `app/(portal)/analiticas/page.tsx`, `components/analytics/AnalyticsDashboard.tsx`, `components/analytics/InternalAuditSection.tsx`, `lib/analytics/loginStats.ts`.
- **Analíticas de Clientes:**
  - Filtros de período (`7`, `15`, `30`, `90` días y `Todo el año`) + botón de refresco y exportación CSV.
  - Tarjetas KPI ejecutivas: **Logins Históricos** (con sub-métrica de ingresos hoy en hora Lima), **Búsquedas de Paquetes**, **Fotos Almacén Vistas**, **Reportes Descargados**, **Correos Automáticos** (contabilizados aparte para no inflar la actividad real) y **Cliente Más Activo**.
  - **Salud de la Base de Clientes:** Tasa de Activación, Nunca Ingresaron, Clientes en Riesgo y Solo Reciben Correos.
  - **Directorio de Clientes y Modal de Auditoría:** línea de tiempo de actividad por cliente con doble paginación (`TablePaginationBar`) y detalles de cada evento.
- **Auditoría de Equipo Interno (`InternalAuditSection`):**
  - Pestaña independiente para auditar logins, búsquedas, fotos vistas y descargas Excel realizadas por trabajadores AMEX, con filtros por trabajador, tipo de evento y búsqueda libre.

---

### 2.4 Detalles de Rendimiento y Pulido Visual (UI/UX)
- **Esqueletos GPU (`PortalSkeletons.tsx`):** transiciones instantáneas sin pantallas en blanco al cambiar entre `/warehouse`, `/configuracion` y `/analiticas`.
- **Estándar Horario Único (`lib/portal/limaTime.ts`):** todas las fechas visibles, filtros y reportes muestran consistentemente hora peruana (`America/Lima`, UTC-5), evitando confusiones tras las 19:00 Lima (medianoche UTC).
- **Fondos Temáticos (`lib/themes/seasonalConfig.ts`):** soporte modular para personalización visual de la pantalla de login.
