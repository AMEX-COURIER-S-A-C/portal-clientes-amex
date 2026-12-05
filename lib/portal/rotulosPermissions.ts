/**
 * Utilidades canónicas de perfiles y permisos granulares del módulo Rótulos y Boletas.
 * Módulo autocontenido para pruebas directas con `node --test` y uso en cliente/servidor.
 */

export type PortalRole = 'superadmin' | 'interno' | 'cliente';

export type RotulosPerfil =
  | 'SIN_ACCESO'
  | 'ATC_COBRANZA'
  | 'ALMACEN'
  | 'SUPERVISOR'
  | 'PERSONALIZADO';

export interface RotulosPermissions {
  puedePreparar: boolean;
  puedeEmbalar: boolean;
  puedeDespachar: boolean;
}

export const ROTULOS_PERFIL_OPTIONS: ReadonlyArray<{
  id: RotulosPerfil;
  label: string;
  description: string;
  permissions: RotulosPermissions;
}> = [
  {
    id: 'SIN_ACCESO',
    label: 'Sin acceso en Rótulos',
    description: 'Solo consulta Warehouse; no puede operar avisos ni boletas.',
    permissions: { puedePreparar: false, puedeEmbalar: false, puedeDespachar: false },
  },
  {
    id: 'ATC_COBRANZA',
    label: 'ATC / Cobranza',
    description: 'Revisa pendientes, observa errores, pasa a En Preparación y sube boleta final.',
    permissions: { puedePreparar: true, puedeEmbalar: false, puedeDespachar: true },
  },
  {
    id: 'ALMACEN',
    label: 'Almacén / Despacho',
    description: 'Embala pedidos en preparación con fotos de cajas y puede subir boleta de agencia.',
    permissions: { puedePreparar: false, puedeEmbalar: true, puedeDespachar: true },
  },
  {
    id: 'SUPERVISOR',
    label: 'Supervisor de Operaciones',
    description: 'Control operativo completo (revisar, embalar, despachar y corregir antes del cierre).',
    permissions: { puedePreparar: true, puedeEmbalar: true, puedeDespachar: true },
  },
  {
    id: 'PERSONALIZADO',
    label: 'Personalizado',
    description: 'Combinación manual de permisos según necesidad del colaborador.',
    permissions: { puedePreparar: false, puedeEmbalar: false, puedeDespachar: false },
  },
];

export const VALID_ROTULOS_PERFILES = new Set<RotulosPerfil>([
  'SIN_ACCESO',
  'ATC_COBRANZA',
  'ALMACEN',
  'SUPERVISOR',
  'PERSONALIZADO',
]);

export function normalizeRotulosPerfil(raw: unknown): RotulosPerfil {
  const val = String(raw || '').trim().toUpperCase() as RotulosPerfil;
  return VALID_ROTULOS_PERFILES.has(val) ? val : 'SIN_ACCESO';
}

export function inferRotulosPerfilFromPermissions(perms: RotulosPermissions): RotulosPerfil {
  const { puedePreparar, puedeEmbalar, puedeDespachar } = perms;
  if (!puedePreparar && !puedeEmbalar && !puedeDespachar) return 'SIN_ACCESO';
  if (puedePreparar && !puedeEmbalar && puedeDespachar) return 'ATC_COBRANZA';
  if (!puedePreparar && puedeEmbalar && puedeDespachar) return 'ALMACEN';
  if (puedePreparar && puedeEmbalar && puedeDespachar) return 'SUPERVISOR';
  return 'PERSONALIZADO';
}

export function getPresetPermissionsForPerfil(perfil: RotulosPerfil): RotulosPermissions | null {
  if (perfil === 'PERSONALIZADO') return null;
  const found = ROTULOS_PERFIL_OPTIONS.find((opt) => opt.id === perfil);
  return found ? { ...found.permissions } : { puedePreparar: false, puedeEmbalar: false, puedeDespachar: false };
}
