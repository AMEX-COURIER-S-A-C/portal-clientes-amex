import crypto from 'node:crypto';
import { formatLimaDateForInput } from '@/lib/portal/limaTime';

export function sanitizeR2Segment(raw: string, fallback = 'ITEM'): string {
  const clean = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || fallback;
}

export function getExtensionFromMime(mimeType: string, originalFilename?: string): string {
  const mime = String(mimeType || '').toLowerCase().trim();
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'jpg';

  const ext = String(originalFilename || '').split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (ext && ['pdf', 'webp', 'png', 'jpg', 'jpeg'].includes(ext)) {
    return ext === 'jpeg' ? 'jpg' : ext;
  }
  return 'bin';
}

/**
 * Construye una ruta particionada por Año/Mes/Día (hora Lima), código de solicitud y cliente:
 * rotulos-embalaje/YYYY/MM/DD/ROT-2026-0001_YANIRA_AMEX/<uuid>.webp
 * rotulos-boletas/YYYY/MM/DD/ROT-2026-0001_YANIRA_AMEX/<uuid>.pdf
 */
export function buildRotuloEvidenceSubPath(params: {
  tipo: 'EMBALAJE' | 'BOLETA';
  codigoSolicitud: string;
  clienteNombre: string;
  mimeType: string;
  originalFilename?: string;
  date?: Date;
}): string {
  const limaYmd = formatLimaDateForInput(params.date ?? new Date()); // YYYY-MM-DD
  const [year = '2026', month = '01', day = '01'] = limaYmd.split('-');
  const folder = params.tipo === 'BOLETA' ? 'rotulos-boletas' : 'rotulos-embalaje';
  const cleanCodigo = sanitizeR2Segment(params.codigoSolicitud, 'ROT');
  const cleanCliente = sanitizeR2Segment(params.clienteNombre, 'CLIENTE').slice(0, 48);
  const ext = getExtensionFromMime(params.mimeType, params.originalFilename);
  const fileUuid = crypto.randomUUID();

  return `${folder}/${year}/${month}/${day}/${cleanCodigo}_${cleanCliente}/${fileUuid}.${ext}`;
}
