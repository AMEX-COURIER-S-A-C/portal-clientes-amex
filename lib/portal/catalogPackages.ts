import { CatalogPackageEntry, normalizeCatalogPackageEntries } from './matching';

interface SupabaseCatalogClient {
  from: (table: string) => any;
}

/**
 * Obtiene y normaliza todo el catálogo de consignatarios (`amex_portal_clientes`)
 * paginando de 1,000 en 1,000 para evitar el límite por defecto de PostgREST.
 */
export async function fetchCatalogPackageEntries(
  portalAdmin: SupabaseCatalogClient
): Promise<CatalogPackageEntry[]> {
  const allRows: Array<{ nombre?: unknown; total_paquetes?: unknown }> = [];
  let from = 0;
  const step = 1000;

  while (true) {
    const { data, error } = await portalAdmin
      .from('amex_portal_clientes')
      .select('nombre, total_paquetes')
      .range(from, from + step - 1);

    if (error) {
      throw error;
    }
    if (!data || data.length === 0) {
      break;
    }

    allRows.push(...data);
    if (data.length < step) {
      break;
    }
    from += step;
  }

  return normalizeCatalogPackageEntries(allRows);
}
