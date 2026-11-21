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
