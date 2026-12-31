import {
  buildPostgrestMatchingOrFilter,
  validateExactConsigneesAgainstCatalog,
  type CatalogValidationResult,
} from '@/lib/portal/matching';
import { cleanExactString } from '@/lib/portal/keywords';

const QUERY_CHUNK_SIZE = 40;

/**
 * Verifica contra `public.amex_portal_clientes` que los consignatarios exactos nuevos
 * existan realmente en el Catálogo Oficial TIB.
 * Respeta cualquier alias histórico ya guardado en `existingAllowed` para no romper
 * ediciones de clientes antiguos.
 */
export async function verifyExactConsigneesInTibCatalog(
  portalAdmin: any,
  exactConsignees: string[],
  existingAllowed: string[] = []
): Promise<CatalogValidationResult & { errorMessage?: string }> {
  if (!Array.isArray(exactConsignees) || exactConsignees.length === 0) {
    return { valid: true, invalidConsignees: [], canonicalConsignees: [] };
  }

  const legacySet = new Set(existingAllowed.map((v) => cleanExactString(v)).filter(Boolean));
  const newToVerify = exactConsignees
    .map((v) => cleanExactString(v))
    .filter((v) => Boolean(v) && !legacySet.has(v));

  if (newToVerify.length === 0) {
    return validateExactConsigneesAgainstCatalog({
      exactConsignees,
      catalogNames: [],
      existingAllowed,
    });
  }

  const foundCatalogNames: string[] = [];
  for (let i = 0; i < newToVerify.length; i += QUERY_CHUNK_SIZE) {
    const chunk = newToVerify.slice(i, i + QUERY_CHUNK_SIZE);
    const orFilter = buildPostgrestMatchingOrFilter('nombre', chunk, []);
    if (!orFilter) continue;

    const { data, error } = await portalAdmin
      .from('amex_portal_clientes')
      .select('nombre')
      .or(orFilter);

    if (error) {
      throw new Error(`No se pudo validar contra el Catálogo Oficial TIB: ${error.message}`);
    }

    for (const row of data || []) {
      if (row?.nombre) foundCatalogNames.push(String(row.nombre));
    }
  }

  const result = validateExactConsigneesAgainstCatalog({
    exactConsignees,
    catalogNames: foundCatalogNames,
    existingAllowed,
  });

  if (!result.valid) {
    const listText = result.invalidConsignees.join(', ');
    return {
      ...result,
      errorMessage: `Los siguientes consignatarios no existen en el Catálogo Oficial TIB: ${listText}. Selecciónalos desde el Catálogo TIB o usa Siglas / Prefijos de Agencia.`,
    };
  }

  return result;
}
