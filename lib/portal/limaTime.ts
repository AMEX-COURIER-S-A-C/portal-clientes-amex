/**
 * Utilidades canónicas de fecha y zona horaria para AMEX Courier Perú (America/Lima, UTC-5 permanente).
 * Módulo autocontenido (sin imports relativos sin extensión) para pruebas directas con `node --test`.
 */

export const LIMA_TIME_ZONE = 'America/Lima';
export const LIMA_UTC_OFFSET = '-05:00';

const YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const YM_REGEX = /^(\d{4})-(\d{2})$/;

const SPANISH_MONTHS_FULL = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

const SPANISH_MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

function parseValidYmd(raw: string | null | undefined): { year: number; month: number; day: number } | null {
  const clean = String(raw || '').trim();
  const match = clean.match(YMD_REGEX);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function getLastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function shiftYmdByDays(ymd: string, deltaDays: number): string {
  const parsed = parseValidYmd(ymd);
  if (!parsed) return '';
  const shifted = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays));
  return formatYmd(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

function diffYmdDaysInclusive(desde: string, hasta: string): number | null {
  const start = parseValidYmd(desde);
  const end = parseValidYmd(hasta);
  if (!start || !end) return null;
  const ms =
    Date.UTC(end.year, end.month - 1, end.day) -
    Date.UTC(start.year, start.month - 1, start.day);
  if (ms < 0) return null;
  return Math.round(ms / 86_400_000) + 1;
}

function getLimaCalendarParts(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LIMA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Convierte una fecha de filtro (`YYYY-MM-DD`) en el límite ISO-8601 UTC exacto
 * correspondiente a `00:00:00.000-05:00` (start) o `23:59:59.999-05:00` (end) en America/Lima.
 */
export function parseLimaDateRangeBound(
  rawDate: string | null | undefined,
  boundary: 'start' | 'end'
): string | null {
  const clean = String(rawDate || '').trim();
  if (!clean) return null;

  const ymd = clean.match(YMD_REGEX);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    // Validar existencia real en calendario gregoriano (evita rollover de fechas como 2026-02-31)
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() + 1 !== month ||
      check.getUTCDate() !== day
    ) {
      return null;
    }

    const timePart = boundary === 'end' ? '23:59:59.999' : '00:00:00.000';
    const d = new Date(`${clean}T${timePart}${LIMA_UTC_OFFSET}`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  // Si ya trae hora explícita con offset o Z, respetarlo; si no trae offset, asumir Lima (-05:00)
  const hasExplicitTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(clean);
  const candidate = hasExplicitTz ? clean : `${clean}${LIMA_UTC_OFFSET}`;
  const parsed = new Date(candidate);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/**
 * Formatea un Date como `YYYY-MM-DD` en zona horaria America/Lima (UTC-5).
 */
export function formatLimaDateForInput(d: Date): string {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  const { year, month, day } = getLimaCalendarParts(d);
  return formatYmd(year, month, day);
}

/**
 * Calcula los rangos de presets rápidos ("today", "yesterday", "thisWeek", "7days", "14days",
 * "30days", "90days", "thisMonth", "lastMonth", "thisYear", "month:YYYY-MM")
 * anclados estrictamente al calendario de America/Lima, sin depender de la zona horaria del navegador.
 */
export function getLimaDatePresetRange(
  preset: string,
  referenceDate: Date = new Date()
): { desde: string; hasta: string } {
  if (preset === 'all') {
    return { desde: '', hasta: '' };
  }

  const { year, month, day } = getLimaCalendarParts(referenceDate);
  const todayStr = formatYmd(year, month, day);

  const shiftDays = (deltaDays: number): string => {
    const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays));
    return formatYmd(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
  };

  if (preset === 'today') {
    return { desde: todayStr, hasta: todayStr };
  }
  if (preset === 'yesterday') {
    const yestStr = shiftDays(-1);
    return { desde: yestStr, hasta: yestStr };
  }
  if (preset === 'thisWeek') {
    const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0 = domingo, 1 = lunes...
    const daysSinceMonday = dow === 0 ? 6 : dow - 1;
    return { desde: shiftDays(-daysSinceMonday), hasta: todayStr };
  }
  if (preset === '7days') {
    return { desde: shiftDays(-6), hasta: todayStr };
  }
  if (preset === '14days') {
    return { desde: shiftDays(-13), hasta: todayStr };
  }
  if (preset === '30days') {
    return { desde: shiftDays(-29), hasta: todayStr };
  }
  if (preset === '90days') {
    return { desde: shiftDays(-89), hasta: todayStr };
  }
  if (preset === 'thisMonth') {
    return { desde: formatYmd(year, month, 1), hasta: todayStr };
  }
  if (preset === 'lastMonth') {
    const prevFirst = new Date(Date.UTC(year, month - 2, 1));
    const prevLast = new Date(Date.UTC(year, month - 1, 0));
    return {
      desde: formatYmd(prevFirst.getUTCFullYear(), prevFirst.getUTCMonth() + 1, prevFirst.getUTCDate()),
      hasta: formatYmd(prevLast.getUTCFullYear(), prevLast.getUTCMonth() + 1, prevLast.getUTCDate()),
    };
  }
  if (preset === 'thisYear') {
    return { desde: formatYmd(year, 1, 1), hasta: todayStr };
  }

  if (preset.startsWith('month:')) {
    const rawYm = preset.slice('month:'.length).trim();
    const match = rawYm.match(YM_REGEX);
    if (!match) return { desde: '', hasta: '' };
    const targetYear = Number(match[1]);
    const targetMonth = Number(match[2]);
    if (targetMonth < 1 || targetMonth > 12) return { desde: '', hasta: '' };

    const targetStart = formatYmd(targetYear, targetMonth, 1);
    if (targetStart > todayStr) {
      return { desde: '', hasta: '' };
    }
    const lastDay = getLastDayOfMonth(targetYear, targetMonth);
    const rawEnd = formatYmd(targetYear, targetMonth, lastDay);
    return {
      desde: targetStart,
      hasta: rawEnd > todayStr ? todayStr : rawEnd,
    };
  }

  return { desde: '', hasta: '' };
}

export interface LimaMonthOption {
  value: string;
  label: string;
  desde: string;
  hasta: string;
}

/**
 * Genera las últimas `count` opciones de Mes/Año en español ancladas al calendario de America/Lima.
 */
export function getRecentLimaMonthOptions(
  count = 24,
  referenceDate: Date = new Date()
): LimaMonthOption[] {
  const { year, month, day } = getLimaCalendarParts(referenceDate);
  const todayStr = formatYmd(year, month, day);
  const safeCount = Math.max(1, Math.min(60, Math.floor(count)));
  const options: LimaMonthOption[] = [];

  for (let i = 0; i < safeCount; i++) {
    const d = new Date(Date.UTC(year, month - 1 - i, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const value = `${y}-${pad2(m)}`;
    const desde = formatYmd(y, m, 1);
    const fullEnd = formatYmd(y, m, getLastDayOfMonth(y, m));
    const hasta = fullEnd > todayStr ? todayStr : fullEnd;
    options.push({
      value,
      label: `${SPANISH_MONTHS_FULL[m - 1]} ${y}`,
      desde,
      hasta,
    });
  }

  return options;
}

/**
 * Normaliza un rango de fechas (`YYYY-MM-DD`): valida formato, limita fechas futuras a Hoy (Lima)
 * e invierte automáticamente si `desde > hasta`.
 */
export function normalizeLimaDateRange(
  rawDesde: string | null | undefined,
  rawHasta: string | null | undefined,
  referenceDate: Date = new Date()
): { desde: string; hasta: string; swapped: boolean; clampedFuture: boolean } {
  const todayStr = formatLimaDateForInput(referenceDate);
  let desde = parseValidYmd(rawDesde) ? String(rawDesde).trim() : '';
  let hasta = parseValidYmd(rawHasta) ? String(rawHasta).trim() : '';
  let clampedFuture = false;
  let swapped = false;

  if (desde && todayStr && desde > todayStr) {
    desde = todayStr;
    clampedFuture = true;
  }
  if (hasta && todayStr && hasta > todayStr) {
    hasta = todayStr;
    clampedFuture = true;
  }
  if (desde && hasta && desde > hasta) {
    const temp = desde;
    desde = hasta;
    hasta = temp;
    swapped = true;
  }

  return { desde, hasta, swapped, clampedFuture };
}

function isCalendarMonthRange(
  desde: string,
  hasta: string,
  todayStr: string
): { year: number; month: number } | null {
  if (desde === hasta) return null;
  const s = parseValidYmd(desde);
  const e = parseValidYmd(hasta);
  if (!s || !e) return null;
  if (s.year !== e.year || s.month !== e.month || s.day !== 1) return null;
  const lastDay = getLastDayOfMonth(s.year, s.month);
  const isFullMonth = e.day === lastDay;
  const isCurrentMonthToToday = hasta === todayStr;
  return isFullMonth || isCurrentMonthToToday ? { year: s.year, month: s.month } : null;
}

function isCalendarYearRange(desde: string, hasta: string, todayStr: string): number | null {
  if (desde === hasta) return null;
  const s = parseValidYmd(desde);
  const e = parseValidYmd(hasta);
  if (!s || !e) return null;
  if (s.year !== e.year || s.month !== 1 || s.day !== 1) return null;
  const isFullYear = e.month === 12 && e.day === 31;
  const isCurrentYearToToday = hasta === todayStr;
  return isFullYear || isCurrentYearToToday ? s.year : null;
}

/**
 * Detecta si el rango corresponde a un mes calendario (`YYYY-MM`) para sincronizar el selector Mes/Año.
 */
export function getMatchingLimaMonthValue(
  desde: string | null | undefined,
  hasta: string | null | undefined,
  referenceDate: Date = new Date()
): string {
  if (!desde || !hasta) return '';
  const todayStr = formatLimaDateForInput(referenceDate);
  const matched = isCalendarMonthRange(desde, hasta, todayStr);
  return matched ? `${matched.year}-${pad2(matched.month)}` : '';
}

function detectKnownPresetForRange(desde: string, hasta: string, referenceDate: Date): string {
  const standardPresets = ['today', 'yesterday', 'thisWeek', '7days', '14days', '30days', '90days', 'thisMonth', 'lastMonth', 'thisYear'];
  for (const preset of standardPresets) {
    const range = getLimaDatePresetRange(preset, referenceDate);
    if (range.desde === desde && range.hasta === hasta) {
      return preset;
    }
  }
  const monthValue = getMatchingLimaMonthValue(desde, hasta, referenceDate);
  if (monthValue) {
    return `month:${monthValue}`;
  }
  return 'custom';
}

/**
 * Desplaza el rango de fechas hacia atrás (-1) o adelante (+1) respetando la granularidad:
 * día único (±1 día), mes calendario (±1 mes), año calendario (±1 año) o ventana de N días.
 */
export function shiftLimaDateRange(
  rawDesde: string | null | undefined,
  rawHasta: string | null | undefined,
  direction: -1 | 1,
  referenceDate: Date = new Date()
): { desde: string; hasta: string; preset: string } | null {
  const { desde: cleanDesde, hasta: cleanHasta } = normalizeLimaDateRange(rawDesde, rawHasta, referenceDate);
  if (!cleanDesde && !cleanHasta) return null;

  const todayStr = formatLimaDateForInput(referenceDate);
  const baseDesde = cleanDesde || cleanHasta;
  const baseHasta = cleanHasta || cleanDesde;

  // 1. Mes calendario (completo o mes actual hasta hoy; priorizar mes sobre año en enero)
  const monthRange = isCalendarMonthRange(baseDesde, baseHasta, todayStr);
  if (monthRange !== null) {
    const targetDate = new Date(Date.UTC(monthRange.year, monthRange.month - 1 + direction, 1));
    const targetYear = targetDate.getUTCFullYear();
    const targetMonth = targetDate.getUTCMonth() + 1;
    const nextDesde = formatYmd(targetYear, targetMonth, 1);
    if (nextDesde > todayStr) return null;
    const fullMonthEnd = formatYmd(targetYear, targetMonth, getLastDayOfMonth(targetYear, targetMonth));
    const nextHasta = fullMonthEnd > todayStr ? todayStr : fullMonthEnd;
    if (nextDesde === baseDesde && nextHasta === baseHasta) return null;
    return {
      desde: nextDesde,
      hasta: nextHasta,
      preset: detectKnownPresetForRange(nextDesde, nextHasta, referenceDate),
    };
  }

  // 2. Año calendario
  const yearRange = isCalendarYearRange(baseDesde, baseHasta, todayStr);
  if (yearRange !== null) {
    const targetYear = yearRange + direction;
    const nextDesde = formatYmd(targetYear, 1, 1);
    if (nextDesde > todayStr) return null;
    const fullYearEnd = formatYmd(targetYear, 12, 31);
    const nextHasta = fullYearEnd > todayStr ? todayStr : fullYearEnd;
    if (nextDesde === baseDesde && nextHasta === baseHasta) return null;
    return {
      desde: nextDesde,
      hasta: nextHasta,
      preset: detectKnownPresetForRange(nextDesde, nextHasta, referenceDate),
    };
  }

  // 3. Día único o ventana de N días
  const spanDays = diffYmdDaysInclusive(baseDesde, baseHasta);
  if (!spanDays) return null;
  const delta = direction * spanDays;
  const nextDesde = shiftYmdByDays(baseDesde, delta);
  const rawNextHasta = shiftYmdByDays(baseHasta, delta);
  if (!nextDesde || !rawNextHasta) return null;
  if (direction === 1 && nextDesde > todayStr) return null;

  const nextHasta = rawNextHasta > todayStr ? todayStr : rawNextHasta;
  if (nextDesde === baseDesde && nextHasta === baseHasta) return null;

  return {
    desde: nextDesde,
    hasta: nextHasta,
    preset: detectKnownPresetForRange(nextDesde, nextHasta, referenceDate),
  };
}

export function canShiftLimaDateRangeForward(
  rawDesde: string | null | undefined,
  rawHasta: string | null | undefined,
  referenceDate: Date = new Date()
): boolean {
  return shiftLimaDateRange(rawDesde, rawHasta, 1, referenceDate) !== null;
}

function formatYmdShortEs(ymd: string, includeYear = true): string {
  const parsed = parseValidYmd(ymd);
  if (!parsed) return ymd;
  const base = `${pad2(parsed.day)} ${SPANISH_MONTHS_SHORT[parsed.month - 1]}`;
  return includeYear ? `${base} ${parsed.year}` : base;
}

/**
 * Formatea un rango `YYYY-MM-DD` a etiquetas legibles en español (evitando la confusión de mm/dd/yyyy).
 */
export function formatLimaDateRangeSummary(
  rawDesde: string | null | undefined,
  rawHasta: string | null | undefined,
  referenceDate: Date = new Date()
): { shortLabel: string; detailLabel: string; daysCount: number | null } {
  const desde = parseValidYmd(rawDesde) ? String(rawDesde).trim() : '';
  const hasta = parseValidYmd(rawHasta) ? String(rawHasta).trim() : '';
  const todayStr = formatLimaDateForInput(referenceDate);

  if (!desde && !hasta) {
    return { shortLabel: 'Todo el historial', detailLabel: 'Todo el historial', daysCount: null };
  }
  if (desde && !hasta) {
    const label = `Desde ${formatYmdShortEs(desde, true)}`;
    return { shortLabel: label, detailLabel: `${label} hasta hoy`, daysCount: null };
  }
  if (!desde && hasta) {
    const label = `Hasta ${formatYmdShortEs(hasta, true)}`;
    return { shortLabel: label, detailLabel: label, daysCount: null };
  }

  const daysCount = diffYmdDaysInclusive(desde, hasta);
  const daysSuffix = daysCount ? ` · ${daysCount} ${daysCount === 1 ? 'día' : 'días'}` : '';

  if (desde === hasta) {
    const dayStr = formatYmdShortEs(desde, true);
    const shortLabel = desde === todayStr ? `Hoy (${dayStr})` : dayStr;
    return {
      shortLabel,
      detailLabel: `${shortLabel}${daysSuffix}`,
      daysCount,
    };
  }

  const monthMatch = isCalendarMonthRange(desde, hasta, todayStr);
  if (monthMatch) {
    const monthTitle = `${SPANISH_MONTHS_FULL[monthMatch.month - 1]} ${monthMatch.year}`;
    const rangeSpan = `${formatYmdShortEs(desde, false)} – ${formatYmdShortEs(hasta, false)}`;
    return {
      shortLabel: monthTitle,
      detailLabel: `${monthTitle} (${rangeSpan})${daysSuffix}`,
      daysCount,
    };
  }

  const startParsed = parseValidYmd(desde)!;
  const endParsed = parseValidYmd(hasta)!;
  const sameYear = startParsed.year === endParsed.year;
  const shortLabel = sameYear
    ? `${formatYmdShortEs(desde, false)} – ${formatYmdShortEs(hasta, true)}`
    : `${formatYmdShortEs(desde, true)} – ${formatYmdShortEs(hasta, true)}`;

  return {
    shortLabel,
    detailLabel: `${shortLabel}${daysSuffix}`,
    daysCount,
  };
}

/**
 * Formatea un timestamp ISO a `{ date: 'DD/MM/YYYY', time: 'HH:MM:SS' }` en hora de Lima (UTC-5).
 */
export function formatLimaDateTimeParts(isoString?: string | null): { date: string; time: string } {
  if (!isoString) return { date: '—', time: '' };
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return { date: '—', time: '' };
    const { year, month, day, hour, minute, second } = getLimaCalendarParts(d);
    return {
      date: `${pad2(day)}/${pad2(month)}/${year}`,
      time: `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
    };
  } catch {
    return { date: '—', time: '' };
  }
}

/**
 * Formatea un timestamp ISO a `'DD/MM/YYYY HH:MM:SS'` en hora de Lima (para exportación Excel).
 */
export function formatLimaDateTimeString(isoString?: string | null): string {
  const { date, time } = formatLimaDateTimeParts(isoString);
  if (date === '—') return '—';
  return time ? `${date} ${time}` : date;
}
