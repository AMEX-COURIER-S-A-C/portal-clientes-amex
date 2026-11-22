import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseLimaDateRangeBound,
  formatLimaDateForInput,
  getLimaDatePresetRange,
  getRecentLimaMonthOptions,
  normalizeLimaDateRange,
  getMatchingLimaMonthValue,
  shiftLimaDateRange,
  canShiftLimaDateRangeForward,
  formatLimaDateRangeSummary,
  formatLimaDateTimeParts,
  formatLimaDateTimeString,
} from '../lib/portal/limaTime.ts';
import {
  DEFAULT_PACKAGE_SORT,
  findMatchingWeightPresetId,
  formatWeightRangeSummary,
  normalizePackageSortBy,
  normalizeWeightRange,
} from '../lib/portal/packageQueryOptions.ts';

test('parseLimaDateRangeBound convierte YYYY-MM-DD a límites UTC exactos de America/Lima (-05:00)', () => {
  assert.equal(parseLimaDateRangeBound('2026-11-20', 'start'), '2026-11-20T05:00:00.000Z');
  assert.equal(parseLimaDateRangeBound('2026-11-20', 'end'), '2026-11-21T04:59:59.999Z');

  // Un paquete registrado el 20/11 a las 21:30 hora Lima (= 21/11 02:30Z) cae dentro de "2026-11-20"
  const pkgNightLimaUtc = '2026-11-21T02:30:00.000Z';
  const start = parseLimaDateRangeBound('2026-11-20', 'start');
  const end = parseLimaDateRangeBound('2026-11-20', 'end');
  assert.ok(start && end);
  assert.equal(pkgNightLimaUtc >= start && pkgNightLimaUtc <= end, true);

  // Fechas inexistentes o vacías se rechazan limpiamente
  assert.equal(parseLimaDateRangeBound('2026-02-31', 'start'), null);
  assert.equal(parseLimaDateRangeBound('', 'start'), null);
  assert.equal(parseLimaDateRangeBound('invalida', 'end'), null);
});

test('formatLimaDateTimeParts y formatLimaDateTimeString siempre muestran hora Lima aunque el servidor corra en UTC', () => {
  // 2026-11-20T19:35:13.983Z = 20/11/2026 14:35:13 Lima
  assert.deepEqual(formatLimaDateTimeParts('2026-11-20T19:35:13.983Z'), {
    date: '20/11/2026',
    time: '14:35:13',
  });
  assert.equal(formatLimaDateTimeString('2026-11-20T19:35:13.983Z'), '20/11/2026 14:35:13');

  // 2026-11-21T01:15:00.000Z = 20/11/2026 20:15:00 Lima (cruza medianoche UTC, sigue siendo día 20 en Lima)
  assert.deepEqual(formatLimaDateTimeParts('2026-11-21T01:15:00.000Z'), {
    date: '20/11/2026',
    time: '20:15:00',
  });
  assert.equal(formatLimaDateTimeString(null), '—');
});

test('getLimaDatePresetRange calcula presets anclados al calendario de Lima incluso tras medianoche UTC', () => {
  // 2026-11-21T02:00:00.000Z es todavía 2026-11-20 21:00 en Lima
  const ref = new Date('2026-11-21T02:00:00.000Z');
  assert.equal(formatLimaDateForInput(ref), '2026-11-20');
  assert.deepEqual(getLimaDatePresetRange('today', ref), { desde: '2026-11-20', hasta: '2026-11-20' });
  assert.deepEqual(getLimaDatePresetRange('yesterday', ref), { desde: '2026-11-19', hasta: '2026-11-19' });
  assert.deepEqual(getLimaDatePresetRange('7days', ref), { desde: '2026-11-14', hasta: '2026-11-20' });
  assert.deepEqual(getLimaDatePresetRange('thisMonth', ref), { desde: '2026-11-01', hasta: '2026-11-20' });
  assert.deepEqual(getLimaDatePresetRange('lastMonth', ref), { desde: '2026-10-01', hasta: '2026-10-31' });
  assert.deepEqual(getLimaDatePresetRange('all', ref), { desde: '', hasta: '' });

  // Nuevos presets avanzados: Esta semana (lunes 16 nov), 14 días, 90 días, Este año y month:YYYY-MM
  assert.deepEqual(getLimaDatePresetRange('thisWeek', ref), { desde: '2026-11-16', hasta: '2026-11-20' });
  assert.deepEqual(getLimaDatePresetRange('14days', ref), { desde: '2026-11-07', hasta: '2026-11-20' });
  assert.deepEqual(getLimaDatePresetRange('90days', ref), { desde: '2026-08-23', hasta: '2026-11-20' });
  assert.deepEqual(getLimaDatePresetRange('thisYear', ref), { desde: '2026-01-01', hasta: '2026-11-20' });
  assert.deepEqual(getLimaDatePresetRange('month:2026-10', ref), { desde: '2026-10-01', hasta: '2026-10-31' });
  assert.deepEqual(getLimaDatePresetRange('month:2026-11', ref), { desde: '2026-11-01', hasta: '2026-11-20' });
  assert.deepEqual(getLimaDatePresetRange('month:2026-12', ref), { desde: '', hasta: '' });
});

test('getRecentLimaMonthOptions genera 24 meses en español y normaliza febrero/mes actual', () => {
  const ref = new Date('2026-11-21T15:00:00.000Z'); // 2026-11-21 10:00 Lima
  const months = getRecentLimaMonthOptions(24, ref);
  assert.equal(months.length, 24);
  assert.deepEqual(months[0], {
    value: '2026-11',
    label: 'Noviembre 2026',
    desde: '2026-11-01',
    hasta: '2026-11-21',
  });
  assert.deepEqual(months[1], {
    value: '2026-10',
    label: 'Octubre 2026',
    desde: '2026-10-01',
    hasta: '2026-10-31',
  });
  const feb2026 = months.find((m) => m.value === '2026-02');
  assert.deepEqual(feb2026, {
    value: '2026-02',
    label: 'Febrero 2026',
    desde: '2026-02-01',
    hasta: '2026-02-28',
  });
  assert.equal(months[23].value, '2024-12');
  assert.equal(months[23].label, 'Diciembre 2024');
});

test('normalizeLimaDateRange invierte Desde > Hasta y limita fechas futuras a Hoy (Lima)', () => {
  const ref = new Date('2026-11-21T15:00:00.000Z');
  assert.deepEqual(normalizeLimaDateRange('2026-11-20', '2026-11-10', ref), {
    desde: '2026-11-10',
    hasta: '2026-11-20',
    swapped: true,
    clampedFuture: false,
  });
  assert.deepEqual(normalizeLimaDateRange('2026-11-10', '2026-12-30', ref), {
    desde: '2026-11-10',
    hasta: '2026-11-21',
    swapped: false,
    clampedFuture: true,
  });
  assert.deepEqual(normalizeLimaDateRange('2026-12-15', '2026-11-05', ref), {
    desde: '2026-11-05',
    hasta: '2026-11-21',
    swapped: true,
    clampedFuture: true,
  });
});

test('shiftLimaDateRange navega por día, mes calendario, año y ventanas de N días respetando tope Hoy', () => {
  const ref = new Date('2026-11-21T15:00:00.000Z'); // 2026-11-21 Lima

  // Día único: Hoy -> Ayer -> Hoy, sin avanzar más allá de hoy
  assert.equal(canShiftLimaDateRangeForward('2026-11-21', '2026-11-21', ref), false);
  assert.deepEqual(shiftLimaDateRange('2026-11-21', '2026-11-21', -1, ref), {
    desde: '2026-11-20',
    hasta: '2026-11-20',
    preset: 'yesterday',
  });
  assert.deepEqual(shiftLimaDateRange('2026-11-20', '2026-11-20', 1, ref), {
    desde: '2026-11-21',
    hasta: '2026-11-21',
    preset: 'today',
  });

  // Mes calendario: Noviembre (hasta hoy) <-> Octubre <-> Septiembre
  assert.equal(getMatchingLimaMonthValue('2026-10-01', '2026-10-31', ref), '2026-10');
  assert.deepEqual(shiftLimaDateRange('2026-11-01', '2026-11-21', -1, ref), {
    desde: '2026-10-01',
    hasta: '2026-10-31',
    preset: 'lastMonth',
  });
  assert.deepEqual(shiftLimaDateRange('2026-10-01', '2026-10-31', 1, ref), {
    desde: '2026-11-01',
    hasta: '2026-11-21',
    preset: 'thisMonth',
  });
  assert.equal(canShiftLimaDateRangeForward('2026-11-01', '2026-11-21', ref), false);

  // Ventana de 7 días (15..21 nov -> 08..14 nov)
  assert.deepEqual(shiftLimaDateRange('2026-11-15', '2026-11-21', -1, ref), {
    desde: '2026-11-08',
    hasta: '2026-11-14',
    preset: 'custom',
  });

  // Caso borde: día 1 del mes seleccionado como "Hoy" debe retroceder 1 día, no 1 mes
  const firstDayRef = new Date('2026-11-01T15:00:00.000Z');
  assert.deepEqual(shiftLimaDateRange('2026-11-01', '2026-11-01', -1, firstDayRef), {
    desde: '2026-10-31',
    hasta: '2026-10-31',
    preset: 'yesterday',
  });
});

test('formatLimaDateRangeSummary genera etiquetas legibles en español', () => {
  const ref = new Date('2026-11-21T15:00:00.000Z');
  assert.equal(formatLimaDateRangeSummary('2026-11-21', '2026-11-21', ref).detailLabel, 'Hoy (21 nov 2026) · 1 día');
  assert.equal(
    formatLimaDateRangeSummary('2026-10-01', '2026-10-31', ref).detailLabel,
    'Octubre 2026 (01 oct – 31 oct) · 31 días'
  );
  assert.equal(
    formatLimaDateRangeSummary('2026-11-05', '2026-11-18', ref).detailLabel,
    '05 nov – 18 nov 2026 · 14 días'
  );
  assert.equal(
    formatLimaDateRangeSummary('2025-12-20', '2026-01-05', ref).detailLabel,
    '20 dic 2025 – 05 ene 2026 · 17 días'
  );
});

test('packageQueryOptions valida sortBy whitelisted y normaliza rangos y presets de peso', () => {
  assert.equal(normalizePackageSortBy('peso_desc'), 'peso_desc');
  assert.equal(normalizePackageSortBy('wr_desc'), 'wr_desc');
  assert.equal(normalizePackageSortBy('DROP TABLE paquetes_portal'), DEFAULT_PACKAGE_SORT);
  assert.equal(normalizePackageSortBy(''), DEFAULT_PACKAGE_SORT);

  assert.deepEqual(normalizeWeightRange('15', '5'), {
    min: 5,
    max: 15,
    minStr: '5',
    maxStr: '15',
    swapped: true,
  });
  assert.deepEqual(normalizeWeightRange('-3', '10'), {
    min: null,
    max: 10,
    minStr: '',
    maxStr: '10',
    swapped: false,
  });

  assert.equal(findMatchingWeightPresetId('', '1'), 'lt1');
  assert.equal(findMatchingWeightPresetId('1', '5'), '1to5');
  assert.equal(findMatchingWeightPresetId('20', ''), 'gt20');
  assert.equal(findMatchingWeightPresetId('2', '8'), null);

  assert.equal(formatWeightRangeSummary('1', '5'), '1 – 5 kg');
  assert.equal(formatWeightRangeSummary('', '1'), '≤ 1 kg');
  assert.equal(formatWeightRangeSummary('20', ''), '≥ 20 kg');
});
