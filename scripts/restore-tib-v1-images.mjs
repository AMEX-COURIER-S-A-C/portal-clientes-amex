/**
 * AMEX COURIER — RESTAURACIÓN SEGURA DE IMÁGENES Y ESTADOS DESDE TIB v1 → SUPABASE
 *
 * Uso:
 *   node scripts/restore-tib-v1-images.mjs --dry-run
 *   node scripts/restore-tib-v1-images.mjs --dry-run --sync-status
 *   node scripts/restore-tib-v1-images.mjs --apply --sync-status [--backup-path <ruta.json>]
 *
 * Seguridad:
 *   - Por defecto corre en modo solo lectura (--dry-run).
 *   - Antes de escribir en Supabase con --apply, genera un respaldo JSON con los valores previos.
 *   - Usa UPDATE quirúrgico por ID (solo modifica tib_imagen_url y opcionalmente estado_tib),
 *     sin sobrescribir tib_ticket_pdf_url, creado_en ni enviar correos de Resend.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvFiles() {
  for (const rel of ['.env.local', '.env']) {
    const p = path.resolve(process.cwd(), rel);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

loadEnvFiles();

const args = process.argv.slice(2);
const isApply = args.includes('--apply');
const syncStatus = args.includes('--sync-status');
const backupFlagIdx = args.indexOf('--backup-path');
const customBackupPath = backupFlagIdx !== -1 && args[backupFlagIdx + 1] ? args[backupFlagIdx + 1] : null;

const SUPABASE_URL =
  process.env.PORTAL_SUPABASE_URL || process.env.NEXT_PUBLIC_PORTAL_SUPABASE_URL || '';
const SUPABASE_KEY =
  process.env.PORTAL_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const TIB_V1_URL = (process.env.TIB_API_URL || 'https://www.tibcourier.com/api/list-warehouse').trim();
const TIB_V1_EMAIL = (process.env.TIB_API_EMAIL || '').trim();
const TIB_V1_PASSWORD = (process.env.TIB_API_PASSWORD || '').trim();
const TIB_MEDIA_BASE_URL = 'https://www.tibcourier.com/global-courier/ajax/';
const ALLOWED_LEGACY_HOST = 'www.tibcourier.com';

const STATUS_PRIORITY = {
  RECIBIDO: 1,
  ENVIADO: 2,
  ENTREGADO: 3,
};

// Corte exacto: 2026-11-20 00:00:00 America/Lima = 2026-11-20T05:00:00Z
const PRE_TIB_V2_CUTOFF_ISO = '2026-11-20T05:00:00Z';
// Ventana afectada por el bug del ciclo Express (7 días desde el 20/11, con margen desde 12/11)
const IMAGE_RECOVERY_MIN_CREADO_ISO = '2026-11-12T00:00:00Z';

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Faltan credenciales de Supabase en .env.local');
  process.exit(1);
}
if (!TIB_V1_EMAIL || !TIB_V1_PASSWORD) {
  console.error('❌ Faltan credenciales TIB_API_EMAIL / TIB_API_PASSWORD en .env.local');
  process.exit(1);
}

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function normalizeWr(rawWr, seqwr) {
  const str = String(rawWr || seqwr || '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
  if (!str) return '';
  if (/^WR[A-Z0-9]{9}$/.test(str)) return str;
  const digits = str.replace(/\D/g, '');
  if (digits.length > 0 && digits.length <= 9) {
    return `WR${digits.padStart(9, '0')}`;
  }
  return str;
}

function normalizeLegacyImgUrls(rawImg) {
  const s = String(rawImg || '').trim();
  if (!s || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined') return null;

  const valid = [];
  for (const part of s.split(',')) {
    const item = part.trim();
    if (!item || item.toLowerCase().includes('sin_imagen')) continue;
    const full = item.startsWith('http')
      ? item
      : `${TIB_MEDIA_BASE_URL}${item.replace(/^\/+/, '')}`;
    try {
      const parsed = new URL(full);
      if (parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === ALLOWED_LEGACY_HOST) {
        if (!valid.includes(full)) valid.push(full);
      }
    } catch {
      // Ignorar URL malformada
    }
  }
  return valid.length > 0 ? valid.join(',') : null;
}

async function fetchAllPaginated(queryBuilderFactory) {
  const out = [];
  let offset = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await queryBuilderFactory()
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    out.push(...data);
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return out;
}

async function fetchTibV1Snapshot() {
  const v1Map = new Map(); // canonicalWr -> { status, imgUrl }
  const counts = {};

  for (const status of ['RECIBIDO', 'ENVIADO', 'ENTREGADO']) {
    const res = await fetch(TIB_V1_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: TIB_V1_EMAIL,
        password: TIB_V1_PASSWORD,
        status,
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} al consultar TIB v1 (${status})`);
    }
    const json = await res.json();
    const rows = Array.isArray(json?.data) ? json.data : [];
    counts[status] = rows.length;

    for (const r of rows) {
      const wr = normalizeWr(r.wr, r.seqwr);
      if (!wr) continue;
      const imgUrl = normalizeLegacyImgUrls(r.img);
      const prev = v1Map.get(wr);
      if (!prev || STATUS_PRIORITY[status] > STATUS_PRIORITY[prev.status]) {
        v1Map.set(wr, {
          status,
          imgUrl: imgUrl || prev?.imgUrl || null,
        });
      } else if (!prev.imgUrl && imgUrl) {
        prev.imgUrl = imgUrl;
      }
    }
  }

  return { v1Map, counts };
}

async function main() {
  console.log('==================================================================');
  console.log(
    `🛠️  RESTAURACIÓN TIB v1 → SUPABASE (${isApply ? 'MODO APPLY (ESCRITURA)' : 'MODO DRY-RUN (SOLO LECTURA)'})`
  );
  console.log(`   Sincronizar estados avanzados (--sync-status): ${syncStatus ? 'SÍ' : 'NO'}`);
  console.log('==================================================================');

  const { v1Map, counts } = await fetchTibV1Snapshot();
  console.log('✅ Snapshot TIB v1 descargado:', counts, `| WRs únicos: ${v1Map.size}`);

  // 1. Filas sin imagen en la ventana afectada (>= 2026-11-12)
  const missingImgRows = await fetchAllPaginated(() =>
    sb
      .from('paquetes_portal')
      .select('id, numero_recibo_bodega, nombre_consignatario, estado_tib, tib_imagen_url, creado_en')
      .gte('creado_en', IMAGE_RECOVERY_MIN_CREADO_ISO)
      .or('tib_imagen_url.is.null,tib_imagen_url.eq.')
  );

  // 2. (Opcional --sync-status) Filas RECIBIDO anteriores al 20/11/2026 Lima
  const recibidoRows = syncStatus
    ? await fetchAllPaginated(() =>
        sb
          .from('paquetes_portal')
          .select('id, numero_recibo_bodega, nombre_consignatario, estado_tib, tib_imagen_url, creado_en')
          .eq('estado_tib', 'RECIBIDO')
          .lt('creado_en', PRE_TIB_V2_CUTOFF_ISO)
      )
    : [];

  const planById = new Map();

  let imagesToRestore = 0;
  let imagesNotFoundInV1 = 0;
  let jorgeAnguloImages = 0;

  for (const row of missingImgRows) {
    const v1 = v1Map.get(row.numero_recibo_bodega);
    if (!v1?.imgUrl) {
      imagesNotFoundInV1++;
      continue;
    }
    imagesToRestore++;
    if (String(row.nombre_consignatario || '').toUpperCase().includes('JORGE ANGULO')) {
      jorgeAnguloImages++;
    }
    planById.set(row.id, {
      id: row.id,
      numero_recibo_bodega: row.numero_recibo_bodega,
      nombre_consignatario: row.nombre_consignatario,
      before: {
        tib_imagen_url: row.tib_imagen_url,
        estado_tib: row.estado_tib,
      },
      patch: {
        tib_imagen_url: v1.imgUrl,
      },
    });
  }

  let statusesToEnviado = 0;
  let statusesToEntregado = 0;
  let jorgeAnguloStatuses = 0;

  for (const row of recibidoRows) {
    const v1 = v1Map.get(row.numero_recibo_bodega);
    if (!v1) continue;
    const currentPrio = STATUS_PRIORITY[String(row.estado_tib || '').toUpperCase()] || 1;
    const v1Prio = STATUS_PRIORITY[v1.status] || 1;
    if (v1Prio <= currentPrio) continue;

    if (v1.status === 'ENVIADO') statusesToEnviado++;
    else if (v1.status === 'ENTREGADO') statusesToEntregado++;

    if (String(row.nombre_consignatario || '').toUpperCase().includes('JORGE ANGULO')) {
      jorgeAnguloStatuses++;
    }

    const existingPlan = planById.get(row.id);
    if (existingPlan) {
      existingPlan.patch.estado_tib = v1.status;
    } else {
      planById.set(row.id, {
        id: row.id,
        numero_recibo_bodega: row.numero_recibo_bodega,
        nombre_consignatario: row.nombre_consignatario,
        before: {
          tib_imagen_url: row.tib_imagen_url,
          estado_tib: row.estado_tib,
        },
        patch: {
          estado_tib: v1.status,
        },
      });
    }
  }

  const updates = Array.from(planById.values());
  console.log('\n📊 Resumen del Plan:');
  console.log(`   - Imágenes a restaurar:          ${imagesToRestore} (no encontradas en v1: ${imagesNotFoundInV1})`);
  console.log(`     · de AMEX JORGE ANGULO:        ${jorgeAnguloImages}`);
  console.log(`   - Estados a avanzar (ENVIADO):   ${statusesToEnviado}`);
  console.log(`   - Estados a avanzar (ENTREGADO): ${statusesToEntregado}`);
  if (syncStatus) {
    console.log(`     · de AMEX JORGE ANGULO:        ${jorgeAnguloStatuses}`);
  }
  console.log(`   - Total filas únicas a tocar:    ${updates.length}`);

  if (updates.length > 0) {
    console.log('\n🔎 Muestra de primeros 5 cambios:');
    for (const u of updates.slice(0, 5)) {
      console.log(
        `   - ${u.numero_recibo_bodega} (${u.nombre_consignatario}): img=${Boolean(u.patch.tib_imagen_url)} | estado=${u.before.estado_tib} -> ${u.patch.estado_tib || u.before.estado_tib}`
      );
    }
  }

  if (!isApply) {
    console.log('\nℹ️  Dry-run completado. No se modificó ningún registro en Supabase.');
    return;
  }

  if (updates.length === 0) {
    console.log('\n✅ No hay registros pendientes de restaurar.');
    return;
  }

  // Respaldo JSON previo obligatorio antes de escribir en Supabase
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath =
    customBackupPath || path.join(os.tmpdir(), `backup_restore_tib_v1_${ts}.json`);
  fs.mkdirSync(path.dirname(backupPath), { recursive: true });
  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        syncStatus,
        summary: {
          imagesToRestore,
          statusesToEnviado,
          statusesToEntregado,
          totalRows: updates.length,
        },
        rows: updates,
      },
      null,
      2
    ),
    'utf8'
  );
  console.log(`\n💾 Respaldo previo guardado en: ${backupPath}`);

  // Ejecución por lotes de concurrencia controlada (UPDATE quirúrgico por id)
  const CONCURRENCY = 20;
  let updatedOk = 0;
  const failures = [];

  for (let i = 0; i < updates.length; i += CONCURRENCY) {
    const batch = updates.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (u) => {
        const { error } = await sb
          .from('paquetes_portal')
          .update(u.patch)
          .eq('id', u.id);
        return { u, error };
      })
    );
    for (const r of results) {
      if (r.error) {
        failures.push({ wr: r.u.numero_recibo_bodega, id: r.u.id, error: r.error.message });
      } else {
        updatedOk++;
      }
    }
  }

  console.log(`\n✅ Restauración completada: ${updatedOk}/${updates.length} filas actualizadas.`);
  if (failures.length > 0) {
    console.error(`❌ Errores (${failures.length}):`, failures.slice(0, 10));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('❌ Error fatal en restore-tib-v1-images:', err.message);
  process.exit(1);
});
