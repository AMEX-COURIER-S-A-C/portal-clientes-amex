import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  RotuloEstado,
  SolicitudRotuloAgencia,
  SolicitudRotuloEvidencia,
} from './types';
import { buildSignedEvidenceViewPath } from './evidenceLink';

export interface PortalClienteRecord {
  id: string;
  nombre_completo: string;
  email: string;
  activo: boolean;
  acceso_rotulos: boolean;
}

export async function resolveClientePortalByEmail(
  portalAdmin: SupabaseClient,
  email: string
): Promise<PortalClienteRecord | null> {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return null;

  const { data, error } = await portalAdmin
    .from('clientes_portal')
    .select('id, nombre_completo, email, activo, acceso_rotulos')
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (error || !data) return null;
  return {
    id: data.id,
    nombre_completo: data.nombre_completo,
    email: data.email,
    activo: data.activo !== false,
    acceso_rotulos: data.acceso_rotulos === true,
  };
}

export function attachViewUrlsToEvidences(
  evidences: SolicitudRotuloEvidencia[]
): SolicitudRotuloEvidencia[] {
  return evidences.map((ev) => ({
    ...ev,
    view_url: buildSignedEvidenceViewPath(ev.id),
  }));
}

export async function fetchEvidencesBySolicitudIds(
  portalAdmin: SupabaseClient,
  solicitudIds: string[]
): Promise<Map<string, SolicitudRotuloEvidencia[]>> {
  const grouped = new Map<string, SolicitudRotuloEvidencia[]>();
  if (solicitudIds.length === 0) return grouped;

  const { data, error } = await portalAdmin
    .from('solicitudes_rotulo_evidencias')
    .select('id, solicitud_id, tipo, mime_type, nombre_archivo, tamano_bytes, subido_por_id, subido_por_email, subido_por_nombre, creado_en')
    .in('solicitud_id', solicitudIds)
    .order('creado_en', { ascending: true });

  if (error || !data) return grouped;

  for (const row of data as SolicitudRotuloEvidencia[]) {
    const list = grouped.get(row.solicitud_id) || [];
    list.push({
      ...row,
      view_url: buildSignedEvidenceViewPath(row.id),
    });
    grouped.set(row.solicitud_id, list);
  }

  return grouped;
}

export function sortSolicitudesByUrgencia(rows: SolicitudRotuloAgencia[]): SolicitudRotuloAgencia[] {
  const priority: Record<RotuloEstado, number> = {
    PENDIENTE: 0,
    EN_PREPARACION: 1,
    DESPACHADO: 2,
    ANULADO: 3,
  };
  return [...rows].sort((a, b) => {
    const pDiff = (priority[a.estado] ?? 9) - (priority[b.estado] ?? 9);
    if (pDiff !== 0) return pDiff;
    return new Date(a.creado_en).getTime() - new Date(b.creado_en).getTime();
  });
}

export async function logRotuloAuditEvent(
  portalAdmin: SupabaseClient,
  params: {
    usuarioEmail: string;
    nombreCliente: string;
    tipoEvento: string;
    detalles: Record<string, unknown>;
  }
): Promise<void> {
  try {
    await portalAdmin.from('portal_eventos_uso').insert({
      usuario_email: params.usuarioEmail,
      nombre_cliente: params.nombreCliente,
      tipo_evento: params.tipoEvento,
      detalles: params.detalles,
    });
  } catch {
    // Auditoría no debe interrumpir el flujo operativo principal
  }
}
