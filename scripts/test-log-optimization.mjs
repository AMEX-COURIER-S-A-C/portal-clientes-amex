import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  getLimaHour,
  getAdaptiveMirrorIntervalMs,
  selectDeltaWrKeysForLookup,
  hydrateAndPreserveExistingPortalRecords,
} from '../worker/tib-mirror-daemon.mjs';
import { fetchRotulosStats } from '../lib/rotulos/stats.ts';

test('tib-mirror-daemon adapta intervalo día vs madrugada hora Perú (00:00-05:59)', () => {
  // 2026-12-08T09:00:00Z => 04:00 AM America/Lima
  const nightMs = Date.parse('2026-12-08T09:00:00Z');
  // 2026-12-08T15:00:00Z => 10:00 AM America/Lima
  const dayMs = Date.parse('2026-12-08T15:00:00Z');

  assert.equal(getLimaHour(nightMs), 4);
  assert.equal(getLimaHour(dayMs), 10);

  const dayInterval = getAdaptiveMirrorIntervalMs(dayMs);
  const nightInterval = getAdaptiveMirrorIntervalMs(nightMs);
  assert.ok(nightInterval > dayInterval, 'Madrugada debe espaciar ciclos respecto al día');
  assert.ok(nightInterval >= 10 * 60 * 1000);
});

test('selectDeltaWrKeysForLookup omite WRs cacheados sin cambios (cero lecturas repetidas)', () => {
  const recUnchanged = {
    numero_recibo_bodega: 'WR000500001',
    nombre_consignatario: 'CLIENTE UNO',
    tracking: '1Z999',
    peso_kg: 1.5,
    tipo_empaque: 'CAJA',
    estado_tib: 'ENTREGADO',
    tib_imagen_url: 'https://www.tibgrupo.com/a.webp',
    tib_ticket_pdf_url: 'tibv2://1',
    ubicacion_almacen: 'A1',
    usuario_email: 'uno@example.com',
  };

  const processedWrsMap = new Map([
    [
      'WR000500001',
      {
        statusTib: 'ENTREGADO',
        record: recUnchanged,
        rawItem: { fecModify: '2026-12-01T10:00:00Z' },
      },
    ],
    [
      'WR000500002',
      {
        statusTib: 'RECIBIDO',
        record: { ...recUnchanged, numero_recibo_bodega: 'WR000500002', estado_tib: 'RECIBIDO' },
        rawItem: { fecModify: '2026-12-08T10:00:00Z' },
      },
    ],
    [
      'WR000500003',
      {
        statusTib: 'ENVIADO',
        record: { ...recUnchanged, numero_recibo_bodega: 'WR000500003', estado_tib: 'ENVIADO' },
        rawItem: { fecModify: '2026-12-08T11:00:00Z' },
      },
    ],
  ]);

  const dbSnapshotCache = new Map([
    ['WR000500001', recUnchanged],
    ['WR000500003', { ...recUnchanged, numero_recibo_bodega: 'WR000500003', estado_tib: 'RECIBIDO' }],
  ]);

  const statusCache = new Map([
    ['WR000500001', { statusTib: 'ENTREGADO', fingerprint: null }],
    ['WR000500003', { statusTib: 'RECIBIDO', fingerprint: null }],
  ]);

  const deltaKeys = selectDeltaWrKeysForLookup(processedWrsMap, statusCache, dbSnapshotCache);
  assert.deepEqual(deltaKeys.sort(), ['WR000500002', 'WR000500003']);
});

test('hydrateAndPreserveExistingPortalRecords usa POST RPC get_paquetes_portal_by_wrs sin GET .in()', async () => {
  let rpcCalls = 0;
  let fromCalls = 0;

  const existingRow = {
    numero_recibo_bodega: 'WR000511000',
    nombre_consignatario: 'AMEX TEST',
    tracking: 'TRK-1',
    peso_kg: 2.0,
    tipo_empaque: 'CAJA',
    estado_tib: 'ENVIADO',
    tib_imagen_url: 'https://www.tibcourier.com/foto.png',
    tib_ticket_pdf_url: 'tibv2://receipt/1',
    ubicacion_almacen: 'B2',
    usuario_email: 'cliente@example.com',
    creado_en: '2026-12-01T12:00:00.000Z',
  };

  const mockSb = {
    async rpc(fnName, args) {
      rpcCalls++;
      assert.equal(fnName, 'get_paquetes_portal_by_wrs');
      assert.deepEqual(args.p_wrs, ['WR000511000']);
      return { data: [existingRow], error: null };
    },
    from() {
      fromCalls++;
      throw new Error('No debía llamar .from() GET cuando RPC POST está disponible');
    },
  };

  const cache = new Map();
  const processed = new Map([
    [
      'WR000511000',
      {
        priority: 1,
        statusTib: 'RECIBIDO',
        matchedEmail: 'cliente@example.com',
        matchedEmails: new Set(['cliente@example.com']),
        record: {
          numero_recibo_bodega: 'WR000511000',
          nombre_consignatario: 'AMEX TEST',
          tracking: 'TRK-1',
          peso_kg: 2.0,
          tipo_empaque: 'CAJA',
          estado_tib: 'RECIBIDO',
          tib_imagen_url: null,
          tib_ticket_pdf_url: null,
          ubicacion_almacen: null,
          usuario_email: 'cliente@example.com',
          creado_en: '2026-12-08T12:00:00.000Z',
        },
      },
    ],
  ]);

  const hydrated = await hydrateAndPreserveExistingPortalRecords({
    sbClient: mockSb,
    processedWrsMap: processed,
    existingCacheByWr: cache,
    wrKeysOverride: ['WR000511000'],
  });

  assert.equal(rpcCalls, 1);
  assert.equal(fromCalls, 0);
  assert.equal(hydrated.size, 1);
  assert.equal(processed.get('WR000511000').record.estado_tib, 'ENVIADO');
  assert.equal(processed.get('WR000511000').record.tib_imagen_url, existingRow.tib_imagen_url);
});

test('fetchRotulosStats reemplaza los 6 HEAD por 1 sola llamada RPC get_rotulos_agencia_stats', async () => {
  let rpcCalls = 0;
  let fromCalls = 0;

  const mockPortalAdmin = {
    async rpc(fnName, params) {
      rpcCalls++;
      assert.equal(fnName, 'get_rotulos_agencia_stats');
      assert.equal(params.p_cliente_id, '11111111-1111-1111-1111-111111111111');
      return {
        data: {
          pendientes: 2,
          observados: 1,
          enPreparacion: 40,
          embalados: 3,
          despachadosHoy: 5,
          rezagados24h: 38,
        },
        error: null,
      };
    },
    from() {
      fromCalls++;
      throw new Error('No debe disparar 6 queries HEAD cuando el RPC responde');
    },
  };

  const stats = await fetchRotulosStats(mockPortalAdmin, {
    scopedClienteId: '11111111-1111-1111-1111-111111111111',
    todayStartIso: '2026-12-08T05:00:00.000Z',
    cutoff24hIso: '2026-12-07T05:00:00.000Z',
  });

  assert.equal(rpcCalls, 1);
  assert.equal(fromCalls, 0);
  assert.deepEqual(stats, {
    pendientes: 2,
    observados: 1,
    enPreparacion: 40,
    embalados: 3,
    despachadosHoy: 5,
    rezagados24h: 38,
  });
});

test('syncTibToPortal.ts y tib-mirror-daemon.mjs eliminaron el schema-check select(usuario_id).limit(1)', () => {
  const root = process.cwd();
  const syncSrc = readFileSync(path.join(root, 'lib', 'portal', 'syncTibToPortal.ts'), 'utf8');
  const daemonSrc = readFileSync(path.join(root, 'worker', 'tib-mirror-daemon.mjs'), 'utf8');

  assert.equal(syncSrc.includes(".select('usuario_id')"), false);
  assert.equal(daemonSrc.includes(".select('usuario_id')"), false);
  assert.equal(syncSrc.includes('get_paquetes_portal_by_wrs'), true);
});
