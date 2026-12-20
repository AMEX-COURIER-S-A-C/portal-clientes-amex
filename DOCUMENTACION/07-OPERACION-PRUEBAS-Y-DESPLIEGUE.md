# 07. Operación, Pruebas, Despliegue y Hoja de Ruta

## 1. Variables de Entorno (Referencia Sin Secretos)

Nunca versionar archivos `.env` o `.env.local`. Las variables se dividen según el entorno donde operan:

| Variable | Local (`.env.local`) | Vercel (Prod) | VPS (`/opt/amex-tib-mirror/.env`) | Propósito |
|---|---:|---:|---:|---|
| `NEXT_PUBLIC_PORTAL_SUPABASE_URL` | Sí | Sí | Sí | URL pública del proyecto Supabase (`zftkbolgcnnkkdfzmtix`). |
| `NEXT_PUBLIC_PORTAL_SUPABASE_ANON_KEY` | Sí | Sí | — | Clave pública anon para Supabase Auth en el navegador. |
| `PORTAL_SUPABASE_SERVICE_ROLE_KEY` | Sí | Sí | Sí | Clave administrativa (exclusiva de servidor/VPS). |
| `PHOTO_LINK_SECRET` | Sí | Sí | Sí | Secreto HMAC-SHA256 compartido para firmar `/api/foto` y `/api/ticket`. |
| `NEXT_PUBLIC_PORTAL_URL` | Sí | Sí | Sí | Dominio base (`https://clientes.sistemaamexcourier.online`). |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Sí | Sí | Sí | Envío de correos transaccionales y alertas de llegada. |
| `TIB_V2_API_URL` / `TIB_V2_EMAIL` / `TIB_V2_PASSWORD` | Sí | Sí | Sí | Credenciales de Cargo System v2 (`https://api.tibgrupo.com`). |
| `TIB_API_URL` / `TIB_API_EMAIL` / `TIB_API_PASSWORD` | Respaldo | Respaldo | Respaldo | Credenciales legacy TIB v1 (mantenidas para *rollback* o recuperación). |
| `SYNC_INTERVAL_MINUTES` | — | — | `5` | Cadencia en minutos del ciclo Express del demonio VPS. |
| `FULL_SWEEP_EVERY_N_CYCLES` | — | — | `15` | Cada cuántos ciclos Express se ejecuta un barrido completo (`75 min`). |
| `TIB_V2_EXPRESS_LOOKBACK_DAYS` | — | — | `7` | Ventana de días consultada en cada ciclo Express. |
| `DISABLE_EMAIL_NOTIFICATIONS` | — | — | `false` | Interruptor de emergencia para pausar alertas de correo sin detener sync. |

---

## 2. Comandos de Desarrollo, Verificación y Pruebas

### Desarrollo Local
```bash
npm install
npm run dev           # Servidor Next.js 16 (Turbopack) en http://localhost:3000
```

### Validación Previa a Cada Despliegue (Checklist Obligatorio)
```bash
# Ejecutar toda la verificación local en un solo comando:
# (security-check + suite completa de pruebas + sintaxis VPS + TypeScript + ESLint)
npm run check:all

# O paso por paso:
npm run security-check   # Escudo anti-secretos (0 tokens o contraseñas expuestas)
npm test                 # Suite completa unificada (12 archivos scripts/test-*.mjs)
npm run check:worker     # Verificación de sintaxis del demonio VPS
npm run typecheck        # Chequeo estricto de tipos TypeScript (tsc --noEmit)
npm run lint             # Análisis estático ESLint 9 (eslint.config.mjs)
npm run build            # Compilación de producción Next.js 16
```

> **Integración Continua (GitHub Actions):** El workflow `.github/workflows/ci.yml` ejecuta automáticamente este mismo pipeline completo (`security-check`, `npm test`, `check:worker`, `typecheck`, `lint` y `build`) en cada `push` y `pull_request` hacia `main`.

### Suites de Pruebas Automatizadas (`scripts/test-*.mjs`)
| Archivo | Cobertura |
|---|---|
| `scripts/test-email-notifications.mjs` | Defaults de notificaciones por cliente (`Recibido=true`), validación de horario Perú, disparador diario sin duplicados, priorización de `ENTREGADO` sobre `ENVIADO` en el mismo día, separación en 2 correos y cancelación ante desactivación previa al corte. |
| `scripts/test-security-hardening.mjs` | Rate limiting (ventana deslizante, buckets duales, `Retry-After`, tope de memoria), CSP activa dev/prod + HSTS, validación anti-enumeración de recuperación y cierre de `/registro`. |
| `scripts/test-tib-v2.mjs` | Normalización WR/ID, limpieza de `"null"`, mapeo de estados v2, whitelist anti-SSRF, tokens HMAC de tickets, fusión dual v1+v2 y preservación *fail-closed* del demonio. |
| `scripts/test-matching.mjs` | Coincidencia exacta, siglas de agencia por palabra completa, bloqueo de homónimos (`AMEX BRIGITTE` vs `CORDOVA`) y generador PostgREST. |
| `scripts/test-lima-time.mjs` | Límites UTC de `America/Lima` (-05:00), presets de fecha tras medianoche UTC, navegación de rangos y opciones de ordenamiento/peso. |
| `scripts/test-analytics-logins.mjs` | Acumulación de logins históricos y conteo diario en hora Lima. |
| `scripts/test-pagination.mjs` | Ventana de páginas centrada, bordes, conteo formateado y caso de página única. |
| `scripts/test-photo-urls.mjs` | Parseo multipágina de URLs de fotos, whitelist anti-SSRF, firma/verificación HMAC y selección inicial preferida. |
| `scripts/test-live-reload-guard.mjs` | Detección de nuevos despliegues vía `/api/version` y protección antiloop de auto-recarga. |
| `scripts/test-log-optimization.mjs` | Intervalos día/madrugada del demonio, delta cache, RPC `get_paquetes_portal_by_wrs` y `get_rotulos_agencia_stats`. |
| `scripts/test-rotulos-fase1.mjs` | Perfiles granulares de Rótulos, ubigeo peruano (25 regiones) y catálogo nacional Shalom (507 agencias). |
| `scripts/test-rotulos-fase2.mjs` | Validación de solicitudes de rótulos, transiciones de 4 estados, permisos por rol y mapeo `slotData` para ERP Módulo 8. |

### Herramientas Operativas (`scripts/`)
- `node scripts/dry-run-tib-v2.mjs` — Auditoría **100% solo lectura** contra `api.tibgrupo.com` (cruza con Supabase, matching y prueba fotos/PDF sin escribir nada ni enviar correos).
- `node scripts/restore-tib-v1-images.mjs --dry-run [--sync-status]` — Auditoría o restauración quirúrgica (`--apply`) de fotos/estados desde TIB v1 con respaldo JSON automático previo.

---

## 3. Flujo de Despliegue a Producción

### A) Portal Web y APIs (Vercel)
1. Ejecutar el checklist completo (`node --test`, `security-check`, `tsc --noEmit`, `npm run build`).
2. Hacer commit limpio únicamente de los archivos modificados (sin incluir archivos locales no rastreados) y `git push origin main`.
3. Vercel compila y despliega automáticamente en ~`40–60 segundos` sobre `https://clientes.sistemaamexcourier.online`.
4. Verificar HTTP `200` y presencia del nuevo chunk en `/warehouse`, `/configuracion` y `/analiticas`.

### B) Demonio Espejo en VPS Hostinger (`amex-tib-mirror`)
Solo necesario cuando se modifica `worker/tib-mirror-daemon.mjs`:
1. Respaldar el archivo remoto existente (`/opt/amex-tib-mirror/tib-mirror-daemon.mjs.bak_<timestamp>`).
2. Subir la nueva versión de forma atómica (`*.tmp` → `mv`) y verificar coincidencia exacta de hash **`sha256sum`** entre local y VPS.
3. Validar sintaxis dentro del contenedor (`node --check`), reiniciar `docker restart amex-tib-mirror` y confirmar en `docker logs` que tanto el **Ciclo #1 (Completo)** como el **Ciclo #2 (Express a los 5 min)** terminan sin errores ni sobrescrituras indebidas.

---

## 4. Salud de Referencia en Producción (Baseline Verificado)

| Componente | Métrica Saludable de Referencia |
|---|---|
| **Supabase `paquetes_portal`** | `0` errores en `postgres_logs` · `0` duplicados de índices · `0` errores de seguridad en Advisor · `# Warehouse` `< 1 ms`, `# Tracking` `< 1 ms`. |
| **Vercel Producción** | `/warehouse`, `/analiticas` y `/configuracion` en `330–650 ms` (HTTP `200`). |
| **VPS `amex-tib-mirror`** | `~37 MiB` RAM (`< 1%`) · `0.00%` CPU en reposo · ciclos Express en `2.7s–3.1s`. |
| **VPS `amex-worker` (sistema paralelo)** | Servicio independiente en `/opt/amex-worker` (`~313 MiB` RAM, `0.01%` CPU), sin conflictos con el portal. |

---

## 5. Hoja de Ruta Estratégica Recomendada

1. **Prioridad 1 — Respaldo Propio de Fotos (Cloudflare R2 o Supabase Storage):**
   - Guardar copia `.webp` propia para eliminar dependencia permanente de `tibcourier.com` (histórico) y `tibgrupo.com` (actual).
2. **Prioridad 2 — Alertas por WhatsApp Business + Módulo de Pre-alertas para Clientes:**
   - Notificaciones instantáneas por WhatsApp Cloud API (mayor tasa de apertura en Perú) y formulario propio de pre-alerta con valor FOB y factura PDF.
3. **Prioridad 3 — Monitoreo y Alertas Técnicas Automáticas del VPS:**
   - *Heartbeat* automático que alerte a gerencia si `amex-tib-mirror` falla 2 ciclos seguidos, si `api.tibgrupo.com` devuelve `401/500` o si caen los porcentajes de fotos.
4. **Prioridad 4 — Seguimiento de Vuelos / Masters y PWA Móvil:**
   - Exponer avance de vuelos (`Master`) en cuanto TIB active `IN_TRANSIT`/`DELIVERED` en v2, y agregar `manifest.json` para instalar el portal como app móvil en 1 clic.
5. **Prioridad 5 — Refactor Gradual de Estilos a Tailwind CSS v4:**
   - Modularizar gradualmente vistas grandes (`WarehouseView.tsx`, `AnalyticsDashboard.tsx`) migrando estilos `inline` a clases utilitarias Tailwind v4 para reducir tamaño de bundles y agilizar cambios futuros.
