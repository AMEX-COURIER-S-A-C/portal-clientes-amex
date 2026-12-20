import type { RotulosPerfil } from '@/lib/portal/roles';
import { formatLimaDateForInput, formatLimaDateTimeParts } from '@/lib/portal/limaTime';

export interface PaqueteTIB {
  id: string;
  numero_recibo_bodega: string;
  tracking: string;
  nombre_consignatario: string | null;
  tipo_empaque: string | null;
  peso_kg: number | null;
  estado_tib: string | null;
  estado_amex: string | null;
  tib_imagen_url: string | null;
  tib_ticket_pdf_url: string | null;
  creado_en: string;
  actualizado_en: string | null;
}

export interface SelectedWarehousePhoto {
  url: string;
  wr: string;
  consignatario: string | null;
  pesoKg: number | null;
  tipoBulto: string | null;
  tracking: string | null;
}

export interface ClientePortalItem {
  id: string;
  nombre_completo: string;
  email: string;
  alias_palabras_clave: string[] | null;
  palabras_clave_grupo?: string[] | null;
  paquetes_estimados?: number | null;
  activo: boolean;
  acceso_rotulos?: boolean;
  notif_email_recibido?: boolean;
  notif_email_enviado?: boolean;
  notif_email_entregado?: boolean;
  password_establecido?: boolean;
  ultimo_acceso?: string | null;
  invitado_en?: string | null;
  creado_en: string;
}

export interface MatchingConflictItem {
  consignatario: string;
  clientes: Array<{
    id: string;
    nombre_completo: string;
    email: string;
  }>;
}

export interface MatchingPreviewMatchItem {
  nombre: string;
  total_paquetes: number;
  recibidos: number;
  enviados: number;
  matched_by: Array<{ tipo: 'exacto' | 'grupo'; regla: string }>;
  compartido_con: Array<{ id: string; nombre_completo: string; email: string }>;
}

export interface MatchingPreviewResponse {
  total_consignatarios: number;
  total_paquetes: number;
  muestra_consignatarios: MatchingPreviewMatchItem[];
  conflictos: MatchingConflictItem[];
  advertencias: string[];
}

export interface TibCatalogClient {
  id: string | number;
  nombre: string;
  iclient?: string | null;
  total_paquetes: number;
  recibidos: number;
  enviados: number;
  entregados: number;
  ultimo_wr?: string | null;
  email?: string | null;
}

export interface UsuarioInternoItem {
  id: string;
  username: string;
  auth_email: string;
  nombre_completo: string;
  cargo: string | null;
  puede_exportar_excel: boolean;
  rotulos_perfil?: RotulosPerfil;
  puede_preparar_rotulos?: boolean;
  puede_embalar_rotulos?: boolean;
  puede_despachar_rotulos?: boolean;
  activo: boolean;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
  ultimo_acceso?: string | null;
}

export interface ToastNotice {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
  actionHref?: string;
  actionLabel?: string;
}

export interface KeywordsPopoverStyle {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

export const TIPOS_EMPAQUE = ['CAJA', 'BOLSA', 'SOBRE', 'OTRO'] as const;
export const ESTADOS_DISPONIBLES = ['RECIBIDO', 'ENVIADO', 'ENTREGADO'] as const;

export function formatDateForInput(d: Date): string {
  return formatLimaDateForInput(d);
}

export function formatDateTimeTIB(isoString?: string | null): { date: string; time: string } {
  return formatLimaDateTimeParts(isoString);
}

export function getEstadoTexto(pkg: PaqueteTIB): string {
  return (pkg.estado_tib || 'RECIBIDO').toUpperCase();
}
