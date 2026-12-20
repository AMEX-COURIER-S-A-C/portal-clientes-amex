# Documentación Técnica y Funcional — Portal Clientes AMEX Courier

> **Proyecto:** `portal-clientes-amex` (Casillero Virtual y Gestor de Almacén AMEX Courier Perú)
> **Producción:** `https://clientes.sistemaamexcourier.online`
> **Stack Principal:** Next.js `16.4.6` (App Router + Turbopack) · React `19.2.4` · TypeScript · Tailwind CSS `v4` · Supabase (PostgreSQL `17.11`) · Cloudflare R2 · Resend · Hostinger VPS (Docker / Node.js)
> **Última actualización verificada:** Diciembre 2026 (Hardening de seguridad, Rótulos y Boletas, CI GitHub Actions)

---

## Resumen Ejecutivo

El **Portal Clientes AMEX** es una plataforma web SaaS propia diseñada para centralizar el inventario logístico de paquetes recibidos en Miami y despachados a Lima, brindar seguimiento en tiempo real bajo marca propia a los clientes de **AMEX Courier Perú**, automatizar alertas por correo electrónico y dotar a la gerencia y equipo interno de herramientas de auditoría, exportación a Excel y analíticas de adopción.

El sistema opera de manera híbrida y resiliente: consume los ingresos en tiempo real desde la nueva API **Cargo System (TIB v2 — `api.tibgrupo.com`)**, conserva íntegro el histórico acumulado desde **TIB v1 (`tibcourier.com`)** y protege toda la evidencia fotográfica y estados en una base de datos propia (**Supabase PostgreSQL 17**).

### Métricas Reales Verificadas del Sistema

| Indicador | Valor Real en Producción |
|---|---|
| **Paquetes sincronizados (`paquetes_portal`)** | **`65,022+`** WRs históricos y en vivo (`2021` – `2026`) |
| **Catálogo de consignatarios (`amex_portal_clientes`)** | **`3,468`** consignatarios indexados con métricas automáticas |
| **Cuentas de clientes (`clientes_portal`)** | **`30`** cuentas registradas |
| **Equipo interno (`usuarios_internos`)** | **`7`** cuentas de staff con permisos granulares |
| **Endpoints Backend (`app/api/*` + Auth)** | **`35`** rutas API blindadas con JWT / HMAC / Rate Limiting |
| **Latencia de búsqueda `# Warehouse` / `# Tracking`** | **`0.95 ms`** / **`0.48 ms`** (índices `GIN pg_trgm`) |
| **Ciclo Express del demonio VPS (`amex-tib-mirror`)** | **`~2.9 s`** cada `5 min` (`0.00%` CPU idle, `~37 MiB` RAM) |
| **Suite de pruebas automatizadas (`npm test`)** | **`65/65`** pruebas unitarias y de regresión (`12` suites + CI en GitHub Actions) |

---

## Mapa de Documentación

| # | Documento | Contenido Principal |
|---|---|---|
| **01** | [01-ARQUITECTURA-GENERAL.md](./01-ARQUITECTURA-GENERAL.md) | Arquitectura extremo a extremo, diagramas de componentes, flujo de datos, estructura del repositorio y decisiones de diseño. |
| **02** | [02-STACK-TECNOLOGICO-Y-VENTAJAS.md](./02-STACK-TECNOLOGICO-Y-VENTAJAS.md) | Tecnologías y versiones exactas, justificación técnica, ventajas competitivas y comparativo frente a TIB v1 / Cargo System v2. |
| **03** | [03-BASE-DE-DATOS-Y-RELACIONES.md](./03-BASE-DE-DATOS-Y-RELACIONES.md) | Diagrama Entidad-Relación (ER), diccionario completo de tablas, relaciones físicas y lógicas, índices `GIN pg_trgm`, triggers, migraciones (`001`–`008`) y benchmarks `EXPLAIN ANALYZE`. |
| **04** | [04-API-Y-SEGURIDAD.md](./04-API-Y-SEGURIDAD.md) | Inventario completo de los 35 endpoints API (incluyendo Rótulos, Bridge ERP, alertas por correo, `/api/version` y recuperación autoservicio), matriz de roles, rate limiting, CSP activa + HSTS y RLS. |
| **05** | [05-SINCRONIZACION-TIB-Y-VPS.md](./05-SINCRONIZACION-TIB-Y-VPS.md) | Integración TIB v2 (Cargo System), demonio VPS 24/7 (`amex-tib-mirror`), escudo *fail-closed*, motor de matching (exacto + siglas) y correos automáticos con Resend. |
| **06** | [06-MODULOS-FUNCIONALES-Y-UX.md](./06-MODULOS-FUNCIONALES-Y-UX.md) | Análisis funcional de vistas (`/warehouse`, `/rotulos-boletas`, `/configuracion`, `/analiticas`, auth, error boundaries), componentes clave, UX móvil y zona horaria `America/Lima`. |
| **07** | [07-OPERACION-PRUEBAS-Y-DESPLIEGUE.md](./07-OPERACION-PRUEBAS-Y-DESPLIEGUE.md) | Guía de entorno local, variables de entorno, `npm test` / `npm run check:all`, CI en GitHub Actions, despliegue a Vercel y VPS con SHA-256 y hoja de ruta recomendada. |
