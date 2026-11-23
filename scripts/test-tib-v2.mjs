import test from 'node:test';
import assert from 'node:assert/strict';

import {
  cleanNullableText,
  formatCargoCanonicalWr,
  mapCargoStatusToPortalStatus,
  normalizeCargoPhotoUrls,
  mapCargoWarehouseToPortalItem,
} from '../lib/tib/cargoSystemHelpers.ts';

import {
  extractNumericWrId,
  normalizeTibWr,
} from '../lib/tib/apiClient.ts';

import {
  signTicketToken,
  verifyTicketToken,
  buildSignedTicketPath,
  isAuthorizedLegacyTicketUrl,
  parseTibV2TicketId,
  hasAvailableTicketPdf,
} from '../lib/portal/ticket-link.ts';

import {
  signPhotoToken,
} from '../lib/portal/photo-link.ts';

import {
  parseTibTimestampMs,
  normalizeTibDateToIso,
  mergeDualTibPackages,
  buildDualSyncSourceSummary,
} from '../lib/tib/dualMerge.ts';

test('formatCargoCanonicalWr & extractNumericWrId normalizan ida y vuelta sin NaN', () => {
  assert.deepEqual(formatCargoCanonicalWr(506539), {
    numericId: 506539,
    canonicalWr: 'WR000506539',
  });
  assert.deepEqual(formatCargoCanonicalWr('000506558'), {
    numericId: 506558,
    canonicalWr: 'WR000506558',
  });
  assert.equal(formatCargoCanonicalWr('invalid'), null);
  assert.equal(formatCargoCanonicalWr(0), null);

  assert.equal(extractNumericWrId('WR000506539'), 506539);
  assert.equal(extractNumericWrId('506558'), 506558);
  assert.equal(extractNumericWrId('WR'), null);
  assert.equal(normalizeTibWr('506539'), 'WR000506539');
});

test('cleanNullableText limpia literales "null" y "undefined" devueltos por Cargo System', () => {
  assert.equal(cleanNullableText('null'), null);
  assert.equal(cleanNullableText(' NULL '), null);
  assert.equal(cleanNullableText('undefined'), null);
  assert.equal(cleanNullableText('   '), null);
  assert.equal(cleanNullableText(null), null);
  assert.equal(cleanNullableText('E08LOURDES'), 'E08LOURDES');
});

test('mapCargoStatusToPortalStatus traduce todos los estados de Cargo System', () => {
  assert.equal(mapCargoStatusToPortalStatus('PRERECEIVED'), 'RECIBIDO');
  assert.equal(mapCargoStatusToPortalStatus('RECEIVED'), 'RECIBIDO');
  assert.equal(mapCargoStatusToPortalStatus('IN_TRANSIT'), 'ENVIADO');
  assert.equal(mapCargoStatusToPortalStatus('TEMP_ASSIGNED'), 'ENVIADO');
  assert.equal(mapCargoStatusToPortalStatus('ASSIGNED'), 'ENVIADO');
  assert.equal(mapCargoStatusToPortalStatus('DELIVERED'), 'ENTREGADO');
  assert.equal(mapCargoStatusToPortalStatus('ENTREGADO'), 'ENTREGADO');
});

test('normalizeCargoPhotoUrls autoriza tibgrupo.com y tibcourier.com y bloquea SSRF', () => {
  const webp = 'https://www.tibgrupo.com/cargo_system/data/img/warehouse/d5a61644-1ed5-4b1d-a679-900470eb39d5.webp';
  const legacy = 'https://www.tibcourier.com/global-courier/ajax/fotos/123.jpg';

  assert.equal(normalizeCargoPhotoUrls(webp), webp);
  assert.equal(normalizeCargoPhotoUrls(`${webp}, ${legacy}`), `${webp},${legacy}`);
  assert.equal(normalizeCargoPhotoUrls('http://www.tibgrupo.com/insecure.webp'), null);
  assert.equal(normalizeCargoPhotoUrls('https://evil.example.com/ssrf.webp'), null);
  assert.equal(normalizeCargoPhotoUrls('null'), null);
  assert.equal(normalizeCargoPhotoUrls('https://www.tibgrupo.com/sin_imagen.jpg'), null);
});

test('mapCargoWarehouseToPortalItem mapea un payload real de Cargo System v2', () => {
  const mapped = mapCargoWarehouseToPortalItem({
    id: 506539,
    tracking: 'E08LOURDES',
    secondTracking: 'null',
    nameClient: 'AMEX JENNIFER TIZNADO',
    emailClient: 'null',
    container: 'CAJA',
    rack: 'S',
    weight: '7.08',
    status: 'RECEIVED',
    photoUrl: 'https://www.tibgrupo.com/cargo_system/data/img/warehouse/abc.webp',
    pdfUrl: null,
    dateRegister: '2026-11-20T17:17:50.707Z',
    dateModify: '2026-11-20T17:18:00.000Z',
  });

  assert.ok(mapped);
  assert.equal(mapped.numericId, 506539);
  assert.equal(mapped.canonicalWr, 'WR000506539');
  assert.equal(mapped.tracking, 'E08LOURDES');
  assert.equal(mapped.nombreConsignatario, 'AMEX JENNIFER TIZNADO');
  assert.equal(mapped.tipoEmpaque, 'CAJA');
  assert.equal(mapped.pesoKg, 7.08);
  assert.equal(mapped.estadoTib, 'RECIBIDO');
  assert.equal(mapped.tibImagenUrl, 'https://www.tibgrupo.com/cargo_system/data/img/warehouse/abc.webp');
  assert.equal(mapped.tibTicketPdfUrl, 'tibv2://receipt/506539');
  assert.equal(mapped.ubicacionAlmacen, 'S');
  assert.equal(mapped.creadoEn, '2026-11-20T17:17:50.707Z');
  assert.equal(mapped.clientEmail, null);
});

test('ticket-link firma y verifica tokens aislados de los tokens de fotos', () => {
  const secret = 'test-hmac-secret-for-unit-tests';
  const wr = 'WR000506539';
  const ticketToken = signTicketToken(wr, secret);
  const photoToken = signPhotoToken(wr, 0, secret);

  assert.notEqual(ticketToken, photoToken);
  assert.equal(verifyTicketToken(wr, ticketToken, secret), true);
  assert.equal(verifyTicketToken(wr, photoToken, secret), false);
  assert.equal(verifyTicketToken('WR000506540', ticketToken, secret), false);
  assert.equal(buildSignedTicketPath(wr, secret), `/api/ticket/WR000506539?t=${ticketToken}`);

  assert.equal(parseTibV2TicketId('tibv2://receipt/506539'), 506539);
  assert.equal(parseTibV2TicketId('tibv2://pdf/506539'), 506539);
  assert.equal(parseTibV2TicketId('https://www.tibcourier.com/global-courier/ajax/t.pdf'), null);

  assert.equal(isAuthorizedLegacyTicketUrl('https://www.tibcourier.com/global-courier/ajax/ticket.pdf'), true);
  assert.equal(isAuthorizedLegacyTicketUrl('https://evil.example.com/ticket.pdf'), false);

  assert.equal(hasAvailableTicketPdf('tibv2://receipt/506539'), true);
  assert.equal(hasAvailableTicketPdf('https://www.tibcourier.com/global-courier/ajax/ticket.pdf'), true);
  assert.equal(hasAvailableTicketPdf('null'), false);
  assert.equal(hasAvailableTicketPdf(null), false);
});

test('worker/tib-mirror-daemon preserva foto histórica, creado_en y estado superior en ciclos Express', async () => {
  const {
    applyExistingPortalPreservation,
    doesRecordMatchExistingDb,
    hydrateAndPreserveExistingPortalRecords,
  } = await import('../worker/tib-mirror-daemon.mjs');

  const legacyPhoto = 'https://www.tibcourier.com/global-courier/ajax/files/packageimg/foto_6afde97833fc09.99646198.png';
  const v2Photo = 'https://www.tibgrupo.com/cargo_system/data/img/warehouse/new-photo.webp';

  const makeEntry = (overrides = {}) => ({
    priority: 1,
    statusTib: 'RECIBIDO',
    matchedEmail: 'cliente@example.com',
    matchedEmails: new Set(['cliente@example.com', 'otro@example.com']),
    record: {
      numero_recibo_bodega: 'WR000505482',
      nombre_consignatario: 'AMEX JORGE ANGULO',
      tracking: '1679',
      peso_kg: 2.1,
      tipo_empaque: 'CAJA',
      estado_tib: 'RECIBIDO',
      tib_imagen_url: null,
      tib_ticket_pdf_url: 'tibv2://receipt/505482',
      ubicacion_almacen: null,
      usuario_email: 'cliente@example.com',
      creado_en: '2026-11-18T18:07:52.000Z',
      ...overrides,
    },
  });

  // 1. Ciclo Express con photoUrl: null preserva foto histórica, creado_en y estado ENVIADO
  const entryExpress = makeEntry();
  const existingDb = {
    numero_recibo_bodega: 'WR000505482',
    nombre_consignatario: 'AMEX JORGE ANGULO',
    tracking: '1679',
    peso_kg: 2.1,
    tipo_empaque: 'CAJA',
    estado_tib: 'ENVIADO',
    tib_imagen_url: legacyPhoto,
    tib_ticket_pdf_url: 'tibv2://receipt/505482',
    ubicacion_almacen: null,
    usuario_email: 'otro@example.com',
    creado_en: '2026-11-18T13:07:52.000Z',
  };

  applyExistingPortalPreservation(entryExpress, existingDb);
  assert.equal(entryExpress.record.tib_imagen_url, legacyPhoto);
  assert.equal(entryExpress.record.estado_tib, 'ENVIADO');
  assert.equal(entryExpress.statusTib, 'ENVIADO');
  assert.equal(entryExpress.priority, 2);
  assert.equal(entryExpress.record.creado_en, '2026-11-18T13:07:52.000Z');
  assert.equal(entryExpress.record.usuario_email, 'otro@example.com');
  assert.equal(doesRecordMatchExistingDb(existingDb, entryExpress.record), true);

  // 2. Foto nueva .webp de TIB v2 sí reemplaza cuando viene poblada
  const entryNewPhoto = makeEntry({ tib_imagen_url: v2Photo });
  applyExistingPortalPreservation(entryNewPhoto, existingDb);
  assert.equal(entryNewPhoto.record.tib_imagen_url, v2Photo);
  assert.equal(doesRecordMatchExistingDb(existingDb, entryNewPhoto.record), false);

  // 3. hydrateAndPreserveExistingPortalRecords consulta Supabase e hidrata el Map
  const processedMap = new Map([['WR000505482', makeEntry()]]);
  const mockSbOk = {
    from() {
      return {
        select() {
          return {
            async in() {
              return { data: [existingDb], error: null };
            },
          };
        },
      };
    },
  };
  const hydrated = await hydrateAndPreserveExistingPortalRecords({
    sbClient: mockSbOk,
    processedWrsMap: processedMap,
  });
  assert.equal(hydrated.size, 1);
  assert.equal(processedMap.get('WR000505482').record.tib_imagen_url, legacyPhoto);
  assert.equal(processedMap.get('WR000505482').record.estado_tib, 'ENVIADO');

  // 4. Protección fail-closed: si falla la lectura de Supabase, lanza error en lugar de escribir null
  const mockSbErr = {
    from() {
      return {
        select() {
          return {
            async in() {
              return { data: null, error: { message: 'timeout de conexión' } };
            },
          };
        },
      };
    },
  };
  await assert.rejects(
    () =>
      hydrateAndPreserveExistingPortalRecords({
        sbClient: mockSbErr,
        processedWrsMap: new Map([['WR000505482', makeEntry()]]),
      }),
    /fail-closed/i
  );
});

test('dualMerge: parseTibTimestampMs equipara hora local TIB v1 (-05:00) con ISO UTC de TIB v2', () => {
  const v1Ms = parseTibTimestampMs('2026-11-18 13:07:52');
  const v2Ms = parseTibTimestampMs('2026-11-18T18:07:52.000Z');
  assert.ok(v1Ms !== null && v2Ms !== null);
  assert.equal(v1Ms, v2Ms);
  assert.equal(normalizeTibDateToIso('2026-11-18 13:07:52', 'fallback'), '2026-11-18T18:07:52.000Z');
  assert.equal(parseTibTimestampMs('null'), null);
  assert.equal(parseTibTimestampMs(''), null);
});

test('dualMerge: fusiona v1 y v2 por fecha mas reciente, sin retroceder estado ni perder fotos/tickets', () => {
  const legacyPhoto = 'https://www.tibcourier.com/global-courier/ajax/files/packageimg/foto1.jpg';
  const legacyTicket = 'https://www.tibcourier.com/global-courier/ajax/ticket1.pdf';
  const v2Photo = 'https://www.tibgrupo.com/cargo_system/data/img/warehouse/foto2.webp';

  const baseV1 = {
    source: 'tib_v1',
    canonicalWr: 'WR000507100',
    tracking: 'TRK-V1',
    nombreConsignatario: 'AMEX CLIENTE UNO',
    tipoEmpaque: 'CAJA',
    pesoKg: 3.5,
    estadoTib: 'RECIBIDO',
    tibImagenUrl: legacyPhoto,
    tibTicketPdfUrl: legacyTicket,
    ubicacionAlmacen: 'A1',
    creadoEn: '2026-11-20T15:00:00.000Z',
    modificadoEn: '2026-11-20 10:00:00', // 15:00:00Z
  };

  const baseV2 = {
    source: 'tib_v2',
    canonicalWr: 'WR000507100',
    tracking: 'TRK-V2',
    nombreConsignatario: 'AMEX CLIENTE UNO V2',
    tipoEmpaque: 'SOBRE',
    pesoKg: 4.2,
    estadoTib: 'ENVIADO',
    tibImagenUrl: null,
    tibTicketPdfUrl: 'tibv2://receipt/507100',
    ubicacionAlmacen: null,
    creadoEn: '2026-11-20T15:05:00.000Z',
    modificadoEn: '2026-11-20T15:00:00.000Z', // Empate exacto con v1 (10:00:00-05:00)
  };

  // 1. Empate de fecha -> gana v2 en datos editables, conserva foto y rack de v1, estado ENVIADO y creadoEn mas antiguo
  const mergedTie = mergeDualTibPackages(baseV1, baseV2);
  assert.equal(mergedTie.source, 'tib_v2');
  assert.equal(mergedTie.nombreConsignatario, 'AMEX CLIENTE UNO V2');
  assert.equal(mergedTie.pesoKg, 4.2);
  assert.equal(mergedTie.estadoTib, 'ENVIADO');
  assert.equal(mergedTie.tibImagenUrl, legacyPhoto);
  assert.equal(mergedTie.ubicacionAlmacen, 'A1');
  assert.equal(mergedTie.creadoEn, '2026-11-20T15:00:00.000Z');

  // 2. Edicion posterior en TIB v1 -> gana datos de v1, pero nunca retrocede estado ENVIADO de v2
  const newerV1 = {
    ...baseV1,
    nombreConsignatario: 'AMEX CLIENTE CORREGIDO EN V1',
    pesoKg: 5.1,
    modificadoEn: '2026-11-20 11:30:00', // 16:30:00Z (mas reciente que v2 15:00:00Z)
  };
  const mergedV1Newer = mergeDualTibPackages(baseV2, newerV1);
  assert.equal(mergedV1Newer.source, 'tib_v1');
  assert.equal(mergedV1Newer.nombreConsignatario, 'AMEX CLIENTE CORREGIDO EN V1');
  assert.equal(mergedV1Newer.pesoKg, 5.1);
  assert.equal(mergedV1Newer.estadoTib, 'ENVIADO');
  assert.equal(mergedV1Newer.tibImagenUrl, legacyPhoto);

  // 3. Edicion posterior en TIB v2 con foto nueva -> reemplaza foto y actualiza estado a ENTREGADO
  const newerV2 = {
    ...baseV2,
    estadoTib: 'ENTREGADO',
    tibImagenUrl: v2Photo,
    modificadoEn: '2026-11-20T17:00:00.000Z',
  };
  const mergedV2Newer = mergeDualTibPackages(newerV1, newerV2);
  assert.equal(mergedV2Newer.source, 'tib_v2');
  assert.equal(mergedV2Newer.estadoTib, 'ENTREGADO');
  assert.equal(mergedV2Newer.tibImagenUrl, v2Photo);

  // 4. Resumen legible de fuentes para UI/logs
  assert.equal(
    buildDualSyncSourceSummary({
      v2: { configured: true, ok: true, count: 120 },
      v1: { configured: true, ok: true, count: 85 },
    }),
    'TIB v2: OK (120) · TIB v1: OK (85)'
  );
  assert.equal(
    buildDualSyncSourceSummary({
      v2: { configured: true, ok: false, count: 0, error: 'timeout' },
      v1: { configured: true, ok: true, count: 85 },
    }),
    'TIB v2: sin conexión · TIB v1: OK (85)'
  );
});

test('worker/tib-mirror-daemon: mergeDualTibEntries fusiona entradas v1 y v2 preservando foto, estado y propietario más reciente', async () => {
  const { parseTibTimestampMs: daemonParseTs, mergeDualTibEntries } = await import(
    '../worker/tib-mirror-daemon.mjs'
  );

  assert.equal(
    daemonParseTs('2026-11-20 10:00:00'),
    daemonParseTs('2026-11-20T15:00:00.000Z')
  );

  const v1Photo = 'https://www.tibcourier.com/global-courier/ajax/files/packageimg/v1.jpg';
  const entryV1 = {
    source: 'tib_v1',
    priority: 1,
    statusTib: 'RECIBIDO',
    matchedEmail: 'cliente-a@example.com',
    matchedEmails: new Set(['cliente-a@example.com']),
    rawItem: { _source: 'tib_v1', fecRegister: '2026-11-20 10:00:00', fecModify: '2026-11-20 10:00:00' },
    record: {
      numero_recibo_bodega: 'WR000507200',
      tracking: 'TRK-OLD',
      nombre_consignatario: 'AMEX CLIENTE A',
      usuario_email: 'cliente-a@example.com',
      tipo_empaque: 'CAJA',
      peso_kg: 2.5,
      estado_tib: 'RECIBIDO',
      tib_imagen_url: v1Photo,
      tib_ticket_pdf_url: 'https://www.tibcourier.com/global-courier/ajax/t.pdf',
      ubicacion_almacen: 'B2',
      creado_en: '2026-11-20T15:00:00.000Z',
    },
  };

  const entryV2 = {
    source: 'tib_v2',
    priority: 2,
    statusTib: 'ENVIADO',
    matchedEmail: 'cliente-b@example.com',
    matchedEmails: new Set(['cliente-b@example.com']),
    rawItem: { _source: 'tib_v2', fecRegister: '2026-11-20T15:02:00.000Z', fecModify: '2026-11-20T15:00:00.000Z' },
    record: {
      numero_recibo_bodega: 'WR000507200',
      tracking: 'TRK-V2',
      nombre_consignatario: 'AMEX CLIENTE B',
      usuario_email: 'cliente-b@example.com',
      tipo_empaque: 'SOBRE',
      peso_kg: 3.1,
      estado_tib: 'ENVIADO',
      tib_imagen_url: null,
      tib_ticket_pdf_url: 'tibv2://receipt/507200',
      ubicacion_almacen: null,
      creado_en: '2026-11-20T15:02:00.000Z',
    },
  };

  // Empate exacto de fecha -> gana v2 en datos/propietario, pero preserva foto y rack de v1 y creado_en original
  const mergedTie = mergeDualTibEntries(entryV1, entryV2);
  assert.equal(mergedTie.source, 'tib_v2');
  assert.equal(mergedTie.statusTib, 'ENVIADO');
  assert.equal(mergedTie.record.nombre_consignatario, 'AMEX CLIENTE B');
  assert.equal(mergedTie.record.usuario_email, 'cliente-b@example.com');
  assert.equal(mergedTie.record.tib_imagen_url, v1Photo);
  assert.equal(mergedTie.record.ubicacion_almacen, 'B2');
  assert.equal(mergedTie.record.creado_en, '2026-11-20T15:00:00.000Z');

  // Si luego v1 tiene modificación posterior -> gana datos/propietario de v1 pero conserva estado ENVIADO
  const entryV1Newer = {
    ...entryV1,
    rawItem: { ...entryV1.rawItem, fecModify: '2026-11-20 11:00:00' }, // 16:00:00Z
    record: { ...entryV1.record, nombre_consignatario: 'AMEX CLIENTE A EDITADO' },
  };
  const mergedV1Newer = mergeDualTibEntries(mergedTie, entryV1Newer);
  assert.equal(mergedV1Newer.source, 'tib_v1');
  assert.equal(mergedV1Newer.statusTib, 'ENVIADO');
  assert.equal(mergedV1Newer.record.estado_tib, 'ENVIADO');
  assert.equal(mergedV1Newer.record.nombre_consignatario, 'AMEX CLIENTE A EDITADO');
  assert.equal(mergedV1Newer.record.usuario_email, 'cliente-a@example.com');
});
