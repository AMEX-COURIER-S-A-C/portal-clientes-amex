import { SupabaseClient } from '@supabase/supabase-js';
import { isSuperadminEmail } from './superadmin';
import { isInternalStaffEmail } from './roles';
import {
  applyClientScopeFilter,
  EMPTY_SCOPE_SENTINEL_UUID,
  normalizeMatchingRules,
} from './matching';

export { applyClientScopeFilter, EMPTY_SCOPE_SENTINEL_UUID };

export interface ClientKeywordsInfo {
  isSuperadmin: boolean;
  isInternalStaff: boolean;
  hasGlobalWarehouseAccess: boolean;
  cleanEmail: string;
  exactConsignees: string[];
  groupKeywords: string[];
  /** Unión solo informativa (compatibilidad con lectores existentes) */
  keywords: string[];
}

/**
 * Obtiene las reglas de matching explícitas asignadas a un cliente desde clientes_portal
 * (`alias_palabras_clave` exactos + `palabras_clave_grupo` por palabra completa),
 * sin inyectar `nombre_completo` de forma oculta.
 * Concede acceso global de Warehouse a Superadmin y usuarios internos activos.
 */
export async function getClientKeywords(
  portalAdmin: SupabaseClient,
  rawEmail: string
): Promise<ClientKeywordsInfo> {
  const cleanEmail = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (!cleanEmail) {
    return {
      isSuperadmin: false,
      isInternalStaff: false,
      hasGlobalWarehouseAccess: false,
      cleanEmail: '',
      exactConsignees: [],
      groupKeywords: [],
      keywords: [],
    };
  }

  const isSuperadmin = isSuperadminEmail(cleanEmail);
  if (isSuperadmin) {
    return {
      isSuperadmin: true,
      isInternalStaff: false,
      hasGlobalWarehouseAccess: true,
      cleanEmail,
      exactConsignees: [],
      groupKeywords: [],
      keywords: [],
    };
  }

  if (isInternalStaffEmail(cleanEmail)) {
    const { data: staff } = await portalAdmin
      .from('usuarios_internos')
      .select('activo')
      .eq('auth_email', cleanEmail)
      .maybeSingle();

    const isActiveStaff = Boolean(staff && staff.activo !== false);
    return {
      isSuperadmin: false,
      isInternalStaff: isActiveStaff,
      hasGlobalWarehouseAccess: isActiveStaff,
      cleanEmail: isActiveStaff ? cleanEmail : '',
      exactConsignees: [],
      groupKeywords: [],
      keywords: [],
    };
  }

  const { data: profile } = await portalAdmin
    .from('clientes_portal')
    .select('alias_palabras_clave, palabras_clave_grupo')
    .eq('email', cleanEmail)
    .maybeSingle();

  const { exactConsignees, groupKeywords } = normalizeMatchingRules({
    exactConsignees: profile?.alias_palabras_clave,
    groupKeywords: profile?.palabras_clave_grupo,
    isSuperadmin: false,
    applyFallbackWhenEmpty: false,
  });

  return {
    isSuperadmin: false,
    isInternalStaff: false,
    hasGlobalWarehouseAccess: false,
    cleanEmail,
    exactConsignees,
    groupKeywords,
    keywords: [...exactConsignees, ...groupKeywords],
  };
}
