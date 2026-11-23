/**
 * AMEX COURIER - UTILIDADES PURAS DE FUSIÓN DUAL (TIB v2 Cargo System + TIB v1 Legacy)
 *
 * Permite consultar ambas APIs simultáneamente y combinar paquetes por WR canónico:
 * - Jerarquía de estados irreversible: ENTREGADO (3) > ENVIADO (2) > RECIBIDO (1).
 * - Preservación de fotos y tickets PDF: nunca reemplaza un enlace válido con null.
 * - Resolución de datos editables (consignatario, tracking, peso, tipo, rack):
 *   gana el registro con fecha de modificación más reciente (normalizando TIB v1
 *   sin zona horaria como -05:00 Miami/Lima frente a ISO UTC de TIB v2); en empate,
 *   prioriza TIB v2.
 */

export type DualPortalTibStatus = 'RECIBIDO' | 'ENVIADO' | 'ENTREGADO';

export const DUAL_STATUS_PRIORITY: Record<DualPortalTibStatus, number> = {
  RECIBIDO: 1,
  ENVIADO: 2,
  ENTREGADO: 3,
};

export type TibPackageSource = 'tib_v1' | 'tib_v2';

export interface DualTibPackageCandidate {
  source: TibPackageSource;
  canonicalWr: string;
  tracking: string | null;
  nombreConsignatario: string;
  tipoEmpaque: string;
  pesoKg: number;
  estadoTib: DualPortalTibStatus;
  tibImagenUrl: string | null;
  tibTicketPdfUrl: string | null;
  ubicacionAlmacen: string | null;
  creadoEn: string;
  modificadoEn: string | null;
}

export interface TibSourceFetchStatus {
  configured: boolean;
  ok: boolean;
  count: number;
  error?: string | null;
}

/**
 * Convierte fechas de TIB v2 (ISO UTC con `Z`/`±HH:MM`) o TIB v1 (SQL local sin zona
 * `YYYY-MM-DD HH:mm:ss`, hora Miami/Lima `-05:00`) a epoch milisegundos comparables.
 */
export function parseTibTimestampMs(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === 'null' || lower === 'undefined') return null;

  // ISO con zona horaria explícita (Z o ±HH:MM / ±HHMM)
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const ms = Date.parse(trimmed);
    return Number.isNaN(ms) ? null : ms;
  }

  // Formato SQL sin zona horaria (TIB v1: "YYYY-MM-DD HH:mm:ss" o "YYYY-MM-DDTHH:mm:ss(.sss)")
  const sqlMatch = trimmed.match(
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?)$/
  );
  if (sqlMatch) {
    const ms = Date.parse(`${sqlMatch[1]}T${sqlMatch[2]}-05:00`);
    return Number.isNaN(ms) ? null : ms;
  }

  // Solo fecha YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const ms = Date.parse(`${trimmed}T00:00:00-05:00`);
    return Number.isNaN(ms) ? null : ms;
  }

  const fallback = Date.parse(trimmed);
  return Number.isNaN(fallback) ? null : fallback;
}

/**
 * Normaliza una fecha cruda de TIB v1/v2 a cadena ISO UTC, retornando fallbackIso si es inválida.
 */
export function normalizeTibDateToIso(raw: unknown, fallbackIso: string): string {
  const ms = parseTibTimestampMs(raw);
  if (ms === null) return fallbackIso;
  return new Date(ms).toISOString();
}

function getEffectiveTimestampMs(candidate: DualTibPackageCandidate): number | null {
  return (
    parseTibTimestampMs(candidate.modificadoEn) ??
    parseTibTimestampMs(candidate.creadoEn)
  );
}

function resolveEarliestIso(a: string, b: string): string {
  const aMs = parseTibTimestampMs(a);
  const bMs = parseTibTimestampMs(b);
  if (aMs !== null && bMs !== null) {
    return aMs <= bMs ? new Date(aMs).toISOString() : new Date(bMs).toISOString();
  }
  if (aMs !== null) return new Date(aMs).toISOString();
  if (bMs !== null) return new Date(bMs).toISOString();
  return a || b;
}

function resolveLatestNullableIso(a: string | null, b: string | null): string | null {
  const aMs = parseTibTimestampMs(a);
  const bMs = parseTibTimestampMs(b);
  if (aMs !== null && bMs !== null) {
    return aMs >= bMs ? new Date(aMs).toISOString() : new Date(bMs).toISOString();
  }
  if (aMs !== null) return new Date(aMs).toISOString();
  if (bMs !== null) return new Date(bMs).toISOString();
  return a || b || null;
}

/**
 * Fusiona dos representaciones del mismo WR (v1 + v2 o múltiples estados) de forma inmutable.
 */
export function mergeDualTibPackages(
  current: DualTibPackageCandidate,
  incoming: DualTibPackageCandidate
): DualTibPackageCandidate {
  const curStatusPrio = DUAL_STATUS_PRIORITY[current.estadoTib] || 1;
  const incStatusPrio = DUAL_STATUS_PRIORITY[incoming.estadoTib] || 1;
  const resolvedEstado: DualPortalTibStatus =
    incStatusPrio > curStatusPrio ? incoming.estadoTib : current.estadoTib;

  const curTs = getEffectiveTimestampMs(current);
  const incTs = getEffectiveTimestampMs(incoming);

  let winner: DualTibPackageCandidate;
  let other: DualTibPackageCandidate;

  if (curTs !== null && incTs !== null && curTs !== incTs) {
    if (incTs > curTs) {
      winner = incoming;
      other = current;
    } else {
      winner = current;
      other = incoming;
    }
  } else if (current.source !== incoming.source) {
    // En empate de fecha (o fecha ausente) entre v1 y v2, priorizar TIB v2
    if (incoming.source === 'tib_v2') {
      winner = incoming;
      other = current;
    } else {
      winner = current;
      other = incoming;
    }
  } else if (incStatusPrio > curStatusPrio) {
    winner = incoming;
    other = current;
  } else if (curStatusPrio > incStatusPrio) {
    winner = current;
    other = incoming;
  } else {
    winner = incoming;
    other = current;
  }

  const winnerConsignee = (winner.nombreConsignatario || '').trim();
  const otherConsignee = (other.nombreConsignatario || '').trim();
  const winnerTipo = (winner.tipoEmpaque || '').trim().toUpperCase();
  const otherTipo = (other.tipoEmpaque || '').trim().toUpperCase();

  return {
    source: winner.source,
    canonicalWr: current.canonicalWr || incoming.canonicalWr,
    tracking: winner.tracking || other.tracking || null,
    nombreConsignatario: winnerConsignee || otherConsignee,
    tipoEmpaque: winnerTipo || otherTipo || 'CAJA',
    pesoKg:
      winner.pesoKg > 0
        ? winner.pesoKg
        : other.pesoKg > 0
          ? other.pesoKg
          : 0,
    estadoTib: resolvedEstado,
    tibImagenUrl: winner.tibImagenUrl || other.tibImagenUrl || null,
    tibTicketPdfUrl: winner.tibTicketPdfUrl || other.tibTicketPdfUrl || null,
    ubicacionAlmacen: winner.ubicacionAlmacen || other.ubicacionAlmacen || null,
    creadoEn: resolveEarliestIso(current.creadoEn, incoming.creadoEn),
    modificadoEn: resolveLatestNullableIso(current.modificadoEn, incoming.modificadoEn),
  };
}

/**
 * Genera un resumen legible de las APIs consultadas para logs y notificaciones de UI.
 */
export function buildDualSyncSourceSummary(sources: {
  v2: TibSourceFetchStatus;
  v1: TibSourceFetchStatus;
}): string {
  const parts: string[] = [];

  if (sources.v2.configured) {
    parts.push(
      sources.v2.ok
        ? `TIB v2: OK (${sources.v2.count.toLocaleString()})`
        : 'TIB v2: sin conexión'
    );
  }

  if (sources.v1.configured) {
    parts.push(
      sources.v1.ok
        ? `TIB v1: OK (${sources.v1.count.toLocaleString()})`
        : 'TIB v1: sin conexión'
    );
  }

  if (parts.length === 0) {
    return 'Sin APIs TIB configuradas';
  }

  return parts.join(' · ');
}
