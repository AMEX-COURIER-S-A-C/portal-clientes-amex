# 05. Sincronización Dual TIB (v2 + v1), Demonio VPS 24/7 y Correos Automáticos

## 1. Modo Dual Simultáneo (`api.tibgrupo.com` + `www.tibcourier.com`)

El portal opera en **Modo Dual Simultáneo** de forma automática cuando ambas parejas de credenciales están configuradas (`TIB_V2_EMAIL`/`TIB_V2_PASSWORD` para Cargo System v2 y `TIB_API_EMAIL`/`TIB_API_PASSWORD` para TIB Legacy v1). Si TIB vuelve temporalmente al sistema antiguo, migra de vuelta al nuevo o registra paquetes en ambos a la vez, el portal detecta y fusiona todo **sin reconfiguración manual**.

- **Tolerancia a fallos individuales (`Promise.allSettled`):** si cualquiera de las dos APIs está caída, vacía o da timeout, se registra advertencia y el ciclo continúa normalmente con la API disponible.
- **Fusión inteligente por WR (`lib/tib/dualMerge.ts` y `worker/tib-mirror-daemon.mjs`):**
  - **Estado irreversible:** siempre gana el estado superior (`ENTREGADO > ENVIADO > RECIBIDO`).
  - **Datos editables (consignatario, tracking, peso, tipo, rack):** gana la fuente con la fecha de modificación más reciente (equiparando SQL local `-05:00` de v1 con ISO UTC de v2); en empate, prioriza TIB v2.
  - **Fotos y Tickets PDF:** nunca reemplaza un enlace válido por `null`; preserva fotos y tickets históricos de cualquiera de las dos fuentes.
- **Preservación total del histórico (`65,022+` WRs):** el escudo *fail-closed* (`hydrateAndPreserveExistingPortalRecords`) corre en **todos** los ciclos (v1, v2 o dual) y el borrado automático (`pruneOrphanPackagesSafely`) permanece desactivado por defecto (solo habilitable manualmente en v1 puro con `ALLOW_LEGACY_PRUNE=true`).

### Módulos de Integración
- **Servidor Next.js (`/api/sync-all`):**
  - `lib/tib/apiClient.ts` — credenciales (`isTibV1Configured()`, `isTibV2Configured()`), normalización canónica de WR (`507072` → `WR000507072`) y extracción segura de ID entero (`extractNumericWrId`, evitando el error `HTTP 500 NaN` de TIB v2).
  - `lib/tib/dualMerge.ts` — normalización de timestamps (`parseTibTimestampMs`), fusión pura por WR (`mergeDualTibPackages`) y resumen legible de fuentes (`buildDualSyncSourceSummary`) mostrado en el toast del botón **Sincronizar con API TIB**.
  - `lib/tib/cargoSystemClient.ts` — cliente HTTP autenticado con caché de sesión JWT, renovación automática ante `401` (`POST /user/refresh`) con *fallback* a re-login (`POST /user/login`), reintentos con *backoff* exponencial y descarga autenticada de recibos PDF.
  - `lib/tib/cargoSystemHelpers.ts` — mapeo de estados (`RECEIVED` → `RECIBIDO`; `IN_TRANSIT` / `TEMP_ASSIGNED` / `ASSIGNED` → `ENVIADO`; `DELIVERED` → `ENTREGADO`), limpieza de literales `"null"`/`"undefined"` y validación SSRF de `photoUrl`.
  - `lib/portal/syncTibToPortal.ts` — sincronización manual dual (`v2 + v1` en paralelo) que preserva `existing.tib_imagen_url`, `existing.tib_ticket_pdf_url`, `existing.creado_en` y prioridad de estados.
- **Demonio Persistente 24/7 (Hostinger VPS):**
  - `worker/tib-mirror-daemon.mjs` — proceso autónomo standalone en el contenedor Docker **`amex-tib-mirror`** (`/opt/amex-tib-mirror/tib-mirror-daemon.mjs`). Al incluir la lógica dual autocontenida, solo requiere copiar el archivo actualizado y reiniciar el contenedor para activar el modo dual (asegurando que `.env` en el VPS tenga tanto `TIB_API_EMAIL`/`TIB_API_PASSWORD` como `TIB_V2_EMAIL`/`TIB_V2_PASSWORD`).

---

## 2. Flujo del Demonio Espejo (`amex-tib-mirror`)

```mermaid
sequenceDiagram
    autonumber
    participant D as VPS amex-tib-mirror
    participant T as TIB v2 (api.tibgrupo.com)
    participant S as Supabase (PostgreSQL 17)
    participant R as Resend (Email AMEX)

    Note over D: Cada 5 min: Ciclo Express (RECEIVED últimos 7 días)<br/>Cada 75 min / arranque: Ciclo Completo (todos los estados)
    D->>S: Leer clientes_portal activos (alias exactos + siglas grupo)
    D->>T: GET /warehouse/warehouse/find-all-warehouse (Bearer JWT)
    alt HTTP 401 (Token expirado)
        D->>T: POST /user/refresh (o /user/login)
        D->>T: Reintentar GET warehouses
    end
    T-->>D: Lista JSON de paquetes (photoUrl .webp, dateRegister UTC)
    D->>S: Bloque 3.B (TODOS los ciclos): Leer paquetes_portal existentes
    alt Error al leer Supabase
        Note over D: Protección FAIL-CLOSED: aborta ciclo sin sobrescribir nada
    else Lectura exitosa
        Note over D: Preservar tib_imagen_url histórica, creado_en original,<br/>jerarquía estado_tib (RECIBIDO < ENVIADO < ENTREGADO) y propietario
        D->>S: Upsert por lotes de 500 únicamente para deltas reales
        S->>S: Triggers FOR EACH STATEMENT actualizan amex_portal_clientes
        opt Paquete nuevo en RECIBIDO para cliente regular activo
            D->>R: Enviar alerta HTML con enlace firmado /api/foto/WR/1?t=hmac
            D->>S: Registrar EMAIL_ENVIADO en portal_eventos_uso
        end
    end
```

### Garantías de Resiliencia del Demonio
1. **Cadencia Dual Optimizada:**
   - **Ciclo Express (`SYNC_INTERVAL_MINUTES=5`):** consulta únicamente `RECEIVED` en ventana de `7` días (`TIB_V2_EXPRESS_LOOKBACK_DAYS=7`) — duración promedio real **`2.7s` – `3.1s`**.
   - **Ciclo Completo (`FULL_SWEEP_EVERY_N_CYCLES=15`, cada `75 min` + arranque):** consulta los 5 estados activos de Cargo System (`RECEIVED`, `IN_TRANSIT`, `TEMP_ASSIGNED`, `ASSIGNED`, `DELIVERED`) sin recorte de fecha.
2. **Escudo *Fail-Closed* en Todos los Ciclos (`hydrateAndPreserveExistingPortalRecords`):**
   - En **todos** los ciclos TIB v2 (Arranque, Completo y Express), cruza contra `paquetes_portal` en lotes de `500` antes de calcular deltas:
     - Nunca reemplaza una foto existente (`tib_imagen_url`) con `null` (protegiendo el histórico v1 frente a paquetes pre-`20/11` que TIB v2 envía con `photoUrl: null`).
     - Nunca degrada un estado superior (`ENVIADO` / `ENTREGADO`) de vuelta a `RECIBIDO`.
     - Conserva la fecha original `creado_en` y el propietario coincidente.
     - Si falla la lectura previa de Supabase, aborta el ciclo de forma segura (*fail-closed*) en vez de escribir datos incompletos.
3. **Preservación Histórica (`65,022+` WRs):**
   - En modo TIB v2, la purga automática de huérfanos (`pruneOrphanPackagesSafely`) se desactiva deliberadamente porque TIB v2 no expone los `~64,000` paquetes históricos antiguos.
4. **Exportable y Testeable:**
   - Las funciones críticas (`applyExistingPortalPreservation`, `doesRecordMatchExistingDb`, `hydrateAndPreserveExistingPortalRecords`) están exportadas y cubiertas por pruebas unitarias en `scripts/test-tib-v2.mjs`, mientras el arranque del bucle infinito solo se dispara bajo ejecución directa (`isMainModule()`).

---

## 3. Motor de Matching Unificado (Exacto + Siglas de Agencia)

Implementado de forma idéntica en `lib/portal/matching.ts` y `worker/tib-mirror-daemon.mjs`:

1. **Normalización (`cleanExactString`):** elimina espacios dobles/invisibles y convierte a mayúsculas.
2. **Regla 1 — Coincidencia Exacta (`alias_palabras_clave`):**
   - Solo asigna si el consignatario normalizado coincide exactamente con el alias configurado.
   - Evita fugas por homónimos (ej. `AMEX BRIGITTE` jamás captura a `AMEX BRIGITTE CORDOVA`).
   - No inyecta `nombre_completo` de forma oculta.
3. **Regla 2 — Siglas de Agencia (`palabras_clave_grupo`):**
   - Coincidencia por **palabra completa** con límites alfanuméricos Unicode (`RUTA` coincide con `AMEX RUTA KATHI`, pero nunca con `FRUTA`).
   - Mínimo `3` caracteres y lista negra estricta (`BLOCKED_GROUP_KEYWORDS`: `AMEX`, `COURIER`, `PERU`, `MIAMI`, `LIMA`, `SAC`, `S.A.C`, `EIRL`, `SRL`).
4. **Cuentas Compartidas y Simulador:**
   - Un mismo WR puede notificar a más de un cliente si ambos comparten legítimamente una regla, y el Superadmin puede previsualizar el impacto exacto en `/api/preview-matching` antes de guardar cambios.

---

## 4. Sistema de Correos Automáticos (Resend) y Resumen Nocturno

- **Remitente corporativo:** `AMEX Courier <notificaciones@sistemaamexcourier.online>`.
- **Control granular por cliente (`clientes_portal`, migración `017`):**
  - `notif_email_recibido` (default **`true`**): correo en **tiempo real** al ingresar el WR en Miami (con fotos firmadas `/api/foto/...` sin revelar TIB).
  - `notif_email_enviado` (default **`false`**): transiciones futuras a `ENVIADO` encoladas en `cola_notificaciones_diarias` y despachadas en un correo exclusivo nocturno.
  - `notif_email_entregado` (default **`false`**): transiciones futuras a `ENTREGADO` encoladas en `cola_notificaciones_diarias` y despachadas en un correo exclusivo nocturno separado.
- **Bucle Nocturno Configurable (`portal_notificaciones_config`):**
  - Hora global en calendario Perú (`America/Lima`, UTC-5, default **`22:00`**) editable por Superadmin / Gerencia desde `/configuracion`.
  - Al llegar la hora de corte una vez por día, el VPS fuerza un **barrido completo previo**, revalida permisos/preferencias en vivo (cancelando filas si se desactivó el cliente o el estado), prioriza el estado final del día (si un mismo WR pasó a `ENVIADO` y `ENTREGADO`, solo aparece en `ENTREGADO` y marca `ENVIADO` como `SUPERADO`) y despacha **2 correos separados por estado** (`En vuelo` y `Entregados`).
- **Protección Anti-Ráfaga y Anti-Duplicados:**
  - Pausas dosificadas (`1.2s` entre destinatarios distintos, `2.0s` al mismo destinatario) para evitar *greylisting* en Gmail.
  - Al reiniciar el VPS, `recoverMissedNotificationsOnStartup` recupera únicamente alertas `RECIBIDO` pendientes de clientes con `notif_email_recibido = true`, mientras `ENVIADO`/`ENTREGADO` persisten de forma idempotente en `cola_notificaciones_diarias`.
