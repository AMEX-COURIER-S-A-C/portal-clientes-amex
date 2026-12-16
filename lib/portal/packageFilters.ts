import { ClientKeywordsInfo, applyClientScopeFilter } from './clientFilter';
import { normalizeLimaDateRange, parseLimaDateRangeBound } from './limaTime';
import {
  normalizePackageSortBy,
  normalizeWeightRange,
  type PackageSortBy,
} from './packageQueryOptions';

export const MAX_CONSIGNATARIOS_FILTER = 50;

export interface PackageQueryFilters {
  wr?: string;
  tracking?: string;
  consignatario?: string;
  consignatarios?: string[];
  tipo?: string;
  estado?: string;
  fechaTipo?: string;
  fechaDesde?: string;
  fechaHasta?: string;
  pesoMin?: string | number;
  pesoMax?: string | number;
  sortBy?: PackageSortBy | string;
}

/**
 * Normaliza y deduplica la lista de consignatarios (soporta array nuevo y string legado),
 * aplicando un tope seguro de 50 valores por consulta.
 */
export function normalizeConsignatariosFilter(
  consignatarios?: unknown,
  singleConsignatario?: unknown
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushClean = (raw: unknown) => {
    if (typeof raw !== 'string') return;
    const clean = raw.trim();
    if (!clean || seen.has(clean)) return;
    if (result.length >= MAX_CONSIGNATARIOS_FILTER) return;
    seen.add(clean);
    result.push(clean);
  };

  if (Array.isArray(consignatarios)) {
    for (const item of consignatarios) {
      pushClean(item);
    }
  }

  if (result.length === 0 && typeof singleConsignatario === 'string') {
    pushClean(singleConsignatario);
  }

  return result;
}

/**
 * Aplica de forma unificada el alcance del cliente y los filtros de búsqueda
 * tanto para /api/paquetes-portal como para /api/exportar-excel.
 */
export function applyPackageQueryFilters(
  query: any,
  clientInfo: ClientKeywordsInfo,
  filters: PackageQueryFilters = {}
): any {
  let q = applyClientScopeFilter(query, clientInfo);

  const {
    wr = '',
    tracking = '',
    consignatario = '',
    consignatarios,
    tipo = '',
    estado = '',
    fechaTipo = 'creado_en',
    fechaDesde = '',
    fechaHasta = '',
    pesoMin = '',
    pesoMax = '',
  } = filters;

  if (wr && typeof wr === 'string' && wr.trim()) {
    q = q.ilike('numero_recibo_bodega', `%${wr.trim()}%`);
  }
  if (tracking && typeof tracking === 'string' && tracking.trim()) {
    q = q.ilike('tracking', `%${tracking.trim()}%`);
  }
  const normalizedConsignatarios = normalizeConsignatariosFilter(consignatarios, consignatario);
  if (normalizedConsignatarios.length === 1) {
    q = q.eq('nombre_consignatario', normalizedConsignatarios[0]);
  } else if (normalizedConsignatarios.length > 1) {
    q = q.in('nombre_consignatario', normalizedConsignatarios);
  }
  if (tipo && typeof tipo === 'string' && tipo.trim()) {
    q = q.eq('tipo_empaque', tipo.trim());
  }
  if (estado && typeof estado === 'string' && estado.trim()) {
    q = q.eq('estado_tib', estado.trim().toUpperCase());
  }

  const colFecha = fechaTipo === 'actualizado_en' ? 'actualizado_en' : 'creado_en';
  const normalizedDates = normalizeLimaDateRange(
    typeof fechaDesde === 'string' ? fechaDesde : '',
    typeof fechaHasta === 'string' ? fechaHasta : ''
  );
  const effectiveDesde = normalizedDates.desde || (typeof fechaDesde === 'string' ? fechaDesde.trim() : '');
  const effectiveHasta = normalizedDates.hasta || (typeof fechaHasta === 'string' ? fechaHasta.trim() : '');

  if (effectiveDesde) {
    const startIso = parseLimaDateRangeBound(effectiveDesde, 'start');
    if (startIso) {
      q = q.gte(colFecha, startIso);
    }
  }
  if (effectiveHasta) {
    const endIso = parseLimaDateRangeBound(effectiveHasta, 'end');
    if (endIso) {
      q = q.lte(colFecha, endIso);
    }
  }

  const { min: normalizedPesoMin, max: normalizedPesoMax } = normalizeWeightRange(pesoMin, pesoMax);
  if (normalizedPesoMin !== null) {
    q = q.gte('peso_kg', normalizedPesoMin);
  }
  if (normalizedPesoMax !== null) {
    q = q.lte('peso_kg', normalizedPesoMax);
  }

  return q;
}

/**
 * Aplica el ordenamiento whitelisted tanto para el listado paginado como para la exportación Excel.
 */
export function applyPackageSortOrder(query: any, rawSortBy?: unknown): any {
  const sortBy = normalizePackageSortBy(rawSortBy);
  switch (sortBy) {
    case 'creado_asc':
      return query.order('creado_en', { ascending: true });
    case 'actualizado_desc':
      return query
        .order('actualizado_en', { ascending: false, nullsFirst: false })
        .order('creado_en', { ascending: false });
    case 'peso_desc':
      return query
        .order('peso_kg', { ascending: false, nullsFirst: false })
        .order('creado_en', { ascending: false });
    case 'peso_asc':
      return query
        .order('peso_kg', { ascending: true, nullsFirst: false })
        .order('creado_en', { ascending: false });
    case 'wr_desc':
      return query.order('numero_recibo_bodega', { ascending: false });
    case 'creado_desc':
    default:
      return query.order('creado_en', { ascending: false });
  }
}
