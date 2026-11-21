# 02. Stack Tecnológico y Ventajas Competitivas

## 1. Inventario Exacto de Tecnologías (`package.json` y Producción)

| Capa | Tecnología | Versión Verificada | Uso en el Proyecto |
|---|---|---:|---|
| **Framework Full-Stack** | **Next.js** (App Router + Turbopack) | `16.4.6` | Enrutamiento SSR/CSR, API Routes serverless, optimización de bundles y *rewrites*. |
| **Librería UI** | **React / React DOM** | `19.2.4` | Interfaces reactivas, hooks de estado y composición modular de vistas. |
| **Lenguaje** | **TypeScript** | `6.x` / `native 7.x` | Tipado estático estricto en cliente, servidor, APIs y contratos de datos. |
| **Estilos** | **Tailwind CSS** (`@tailwindcss/postcss`) | `4.x` | Utilidades responsivas, grids adaptativos móvil/escritorio y skeletons GPU. |
| **Iconografía** | **Lucide React** | `1.28.0` | Sistema de iconos vectoriales ligeros con *tree-shaking*. |
| **Base de Datos & Auth** | **Supabase** (`@supabase/supabase-js`) | `2.111.0` / PG `17.11` | PostgreSQL gestionado, Auth JWT, RLS, índices `pg_trgm` y triggers SQL. |
| **Correo Transaccional** | **Resend** | `6.34.1` | Envío de alertas de recepción, bienvenida y restablecimiento bajo dominio AMEX. |
| **Exportación Excel** | **write-excel-file** | `4.1.1` | Generación directa de archivos `.xlsx` en servidor sin dependencias pesadas ni binarios nativos. |
| **Hosting Web / Edge** | **Vercel** | Producción | Despliegue automático desde `origin/main`, SSL gestionado y baja latencia. |
| **Worker 24/7** | **Docker + Node.js** (Hostinger VPS) | Node `24.x` | Contenedor persistente `amex-tib-mirror` sin límites de timeout serverless. |
| **Calidad y Testing** | **Node Test Runner + ESLint** | `node --test` / ESLint `9` | Pruebas unitarias nativas sin overhead de frameworks pesados + verificación estática. |

---

## 2. Por Qué Este Stack es Óptimo para el Proyecto (Ventajas Técnicas)

### A) Rendimiento Real y Escalabilidad
- **Zero-lag en búsquedas sobre `65,000+` registros:** PostgreSQL 17 + `pg_trgm` (`GIN`) responde búsquedas parciales `ILIKE '%...%'` en **`< 1 ms`** (`0.95 ms` en `# Warehouse`, `0.48 ms` en `# Tracking`), frente a segundos en escaneos secuenciales.
- **Paginación real en servidor:** A diferencia de SPAs que descargan miles de registros de golpe en el navegador, `/api/paquetes-portal` entrega exactamente `50` filas por página, manteniendo liviana la memoria del navegador incluso en celulares gama media.
- **Compilación ultrarrápida con Turbopack:** Builds completos de producción de `17` rutas estáticas + `22` APIs en ~`8–12 segundos`.

### B) Resiliencia Operativa y Separación de Cargas
- **Serverless (Vercel) + Proceso Persistente (VPS):** Combinar Vercel para la web/API con un contenedor Docker dedicado en VPS para el sincronizador evita los límites de ejecución de funciones serverless y permite polling cada `5 minutos` 24/7 consumiendo apenas **`37 MiB` de RAM** y **`0.00%` CPU** en reposo.
- **Continuidad ante cambios del proveedor (TIB):** Cuando TIB migró de v1 a v2 sin migrar los `~64,000` paquetes históricos ni las fotos previas al `20/11`, el portal mantuvo intactos el 100% de los registros y recuperó/protegió las fotos históricas sin interrumpir el servicio a los clientes.

### C) Seguridad Empresarial y Marca Blanca
- **Cero exposición de credenciales externas:** Las claves de TIB v2 (`TIB_V2_*`), `PORTAL_SUPABASE_SERVICE_ROLE_KEY` y `RESEND_API_KEY` jamás salen del servidor/VPS.
- **Dominio 100% AMEX (`sistemaamexcourier.online`):** Los clientes reciben correos, abren fotos y consultan tickets sin ver nunca URLs ni marcas de terceros.
- **Seguridad en profundidad:** JWT + Guardias API por rol + RLS en PostgreSQL + HMAC-SHA256 con `timingSafeEqual` en proxies de media + escudo automatizado `security-check.mjs`.

### D) Eficiencia de Costos y Mantenibilidad
- **Dependencias mínimas (solo `6` paquetes en producción):** Menor superficie de ataque, actualizaciones más seguras y builds más rápidos.
- **Código compartido y testeable:** Las reglas críticas (matching, zona horaria Lima, paginación, normalización TIB v2, preservación del demonio) viven en módulos puros con `18` pruebas automatizadas que previenen regresiones antes de cada despliegue.

---

## 3. Ventajas frente a los Sistemas Externos de TIB (v1 y Cargo System v2)

| Capacidad | TIB Legacy v1 | Cargo System (TIB v2) | Portal Clientes AMEX |
|---|---|---|---|
| **Histórico accesible** | Congelado al `19/11/2026` | Solo `1,384` WRs recientes (`RECEIVED`) | **`65,022+` WRs completos (`2021`–hoy)** |
| **Cobertura fotográfica** | Solo `.png` antiguos | Solo `.webp` desde `20/11/2026` | **Dual 100% (v1 `.png` + v2 `.webp`) vía proxy propio** |
| **Estados visibles (agente)** | 3 estados congelados | Solo `RECEIVED` (`ENVIADO`/`ENTREGADO` en `0`) | **`RECIBIDO`, `ENVIADO` y `ENTREGADO` protegidos** |
| **Búsqueda y paginación** | Básica | Client-side (~1.7 MB, `139` botones sin `...`, error `500` con `"WR..."`) | **Server-side `< 1 ms`, doble barra, buscador integrado, UX móvil** |
| **Exportación Excel** | Básica | No disponible en Warehouses | **Completa (`/api/exportar-excel`) con permisos por rol** |
| **Notificaciones y Marca** | Genérica de TIB | Sin alertas personalizadas AMEX | **Correos automáticos Resend 100% marca AMEX** |
| **Analíticas y Auditoría** | Inexistente | Solo operador de bodega Miami | **Dashboard ejecutivo + auditoría clientes/staff separada** |
| **Control físico de bodega** | Básico | **Fuerte:** QR racks, pistola barras, pre-alertas, masters | Consume los datos sincronizados (complementario) |

> **Conclusión estratégica:** El stack actual (`Next.js 16 + React 19 + Supabase PG 17 + Vercel + Docker VPS + Resend`) está en el estándar óptimo para SaaS logístico en 2026. No requiere migración de framework; las futuras inversiones generan mayor retorno en funcionalidades de negocio (Storage propio R2, WhatsApp Business, Pre-alertas y monitoreo automático).
