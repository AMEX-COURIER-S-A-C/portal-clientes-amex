/**
 * Opciones compartidas de ordenamiento y rangos de peso para el módulo Warehouse y Exportar Excel.
 * Módulo autocontenido sin dependencias externas para reutilizarse en cliente, APIs y pruebas Node.
 */

export type PackageSortBy =
  | 'creado_desc'
  | 'creado_asc'
  | 'actualizado_desc'
  | 'peso_desc'
  | 'peso_asc'
  | 'wr_desc';

export const DEFAULT_PACKAGE_SORT: PackageSortBy = 'creado_desc';

export const PACKAGE_SORT_OPTIONS: ReadonlyArray<{
  value: PackageSortBy;
  label: string;
  shortLabel: string;
}> = [
  { value: 'creado_desc', label: 'Registro: más recientes', shortLabel: 'Más recientes' },
  { value: 'creado_asc', label: 'Registro: más antiguos', shortLabel: 'Más antiguos' },
  { value: 'actualizado_desc', label: 'Modificados recientemente', shortLabel: 'Modificados ↓' },
  { value: 'peso_desc', label: 'Mayor peso (Kg)', shortLabel: 'Mayor peso' },
  { value: 'peso_asc', label: 'Menor peso (Kg)', shortLabel: 'Menor peso' },
  { value: 'wr_desc', label: '# Warehouse (descendente)', shortLabel: '# WR ↓' },
];

const VALID_SORT_SET = new Set<string>(PACKAGE_SORT_OPTIONS.map((o) => o.value));

export function normalizePackageSortBy(raw: unknown): PackageSortBy {
  const clean = String(raw || '').trim();
  if (VALID_SORT_SET.has(clean)) {
    return clean as PackageSortBy;
  }
  return DEFAULT_PACKAGE_SORT;
}

export function getPackageSortOption(sortBy: PackageSortBy) {
  return (
    PACKAGE_SORT_OPTIONS.find((opt) => opt.value === sortBy) || PACKAGE_SORT_OPTIONS[0]
  );
}

export const WEIGHT_RANGE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  min: string;
  max: string;
}> = [
  { id: 'lt1', label: '< 1 kg', min: '', max: '1' },
  { id: '1to5', label: '1 – 5 kg', min: '1', max: '5' },
  { id: '5to20', label: '5 – 20 kg', min: '5', max: '20' },
  { id: 'gt20', label: '> 20 kg', min: '20', max: '' },
];

function parseNonNegativeWeight(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

/**
 * Normaliza un rango de peso (Mín/Máx en Kg): descarta negativos/inválidos e invierte si Mín > Máx.
 */
export function normalizeWeightRange(
  rawMin: string | number | null | undefined,
  rawMax: string | number | null | undefined
): {
  min: number | null;
  max: number | null;
  minStr: string;
  maxStr: string;
  swapped: boolean;
} {
  let min = parseNonNegativeWeight(rawMin);
  let max = parseNonNegativeWeight(rawMax);
  let minStr = min !== null ? String(rawMin).trim() : '';
  let maxStr = max !== null ? String(rawMax).trim() : '';
  let swapped = false;

  if (min !== null && max !== null && min > max) {
    const tmpNum = min;
    min = max;
    max = tmpNum;

    const tmpStr = minStr;
    minStr = maxStr;
    maxStr = tmpStr;
    swapped = true;
  }

  return { min, max, minStr, maxStr, swapped };
}

export function findMatchingWeightPresetId(minStr: string, maxStr: string): string | null {
  const minVal = parseNonNegativeWeight(minStr);
  const maxVal = parseNonNegativeWeight(maxStr);

  for (const preset of WEIGHT_RANGE_PRESETS) {
    const presetMin = parseNonNegativeWeight(preset.min);
    const presetMax = parseNonNegativeWeight(preset.max);
    if (minVal === presetMin && maxVal === presetMax) {
      return preset.id;
    }
  }
  return null;
}

export function formatWeightRangeSummary(minStr: string, maxStr: string): string {
  const { min, max } = normalizeWeightRange(minStr, maxStr);
  if (min !== null && max !== null) return `${min} – ${max} kg`;
  if (min !== null) return `≥ ${min} kg`;
  if (max !== null) return `≤ ${max} kg`;
  return '';
}
