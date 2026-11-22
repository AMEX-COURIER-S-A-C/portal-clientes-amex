export type PackagesSortOrder = 'default' | 'desc' | 'asc';

/**
 * Cicla el estado de ordenamiento de la columna Total Paquetes:
 * original -> mayor a menor -> menor a mayor -> original.
 */
export function nextPackagesSortOrder(current: PackagesSortOrder): PackagesSortOrder {
  if (current === 'default') return 'desc';
  if (current === 'desc') return 'asc';
  return 'default';
}

function getEffectivePackageSortValue<T extends { email: string; paquetes_estimados?: number | null }>(
  client: T,
  isSuperadminFn: (email?: string | null) => boolean
): number {
  if (isSuperadminFn(client.email)) {
    return Number.MAX_SAFE_INTEGER;
  }
  if (typeof client.paquetes_estimados === 'number' && Number.isFinite(client.paquetes_estimados)) {
    return client.paquetes_estimados;
  }
  return -1;
}

/**
 * Devuelve una copia ordenada de clientes según `sortOrder` sin mutar el arreglo original.
 */
export function sortClientsByTotalPackages<
  T extends { email: string; paquetes_estimados?: number | null },
>(
  clients: T[],
  sortOrder: PackagesSortOrder,
  isSuperadminFn: (email?: string | null) => boolean
): T[] {
  if (sortOrder === 'default') {
    return clients;
  }

  return [...clients].sort((a, b) => {
    const aVal = getEffectivePackageSortValue(a, isSuperadminFn);
    const bVal = getEffectivePackageSortValue(b, isSuperadminFn);
    return sortOrder === 'desc' ? bVal - aVal : aVal - bVal;
  });
}
