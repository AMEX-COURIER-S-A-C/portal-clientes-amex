import { TIB_MEDIA_BASE_URL } from '@/lib/tib/apiClient';

export const PHOTO_WR_REGEX = /^[A-Z0-9-]{3,30}$/;
export const MAX_PHOTO_INDEX = 20;

/**
 * Parsea la columna tib_imagen_url (posiblemente separada por comas y con rutas relativas)
 * filtrando marcadores vacíos o de ausencia de foto.
 */
export function parseTibImageUrls(rawUrl?: string | null): string[] {
  if (!rawUrl) return [];
  return String(rawUrl)
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !part.includes('sin_imagen') && part !== 'null' && part !== 'undefined')
    .map((part) => {
      if (part.startsWith('http://') || part.startsWith('https://')) {
        return part;
      }
      return `${TIB_MEDIA_BASE_URL}${part.replace(/^\/+/, '')}`;
    });
}

/**
 * Valida que el WR y el índice (0-based) tengan formato y rango permitidos para el proxy de fotos.
 */
export function isValidPhotoTarget(wr: string, index: number): boolean {
  return PHOTO_WR_REGEX.test(wr) && Number.isInteger(index) && index >= 0 && index <= MAX_PHOTO_INDEX;
}

/**
 * Comprueba que la URL resuelta pertenezca a un host autorizado de TIB (evita SSRF).
 * Soporta tanto fotos históricas de tibcourier.com como fotos nuevas (.webp) de tibgrupo.com.
 */
const ALLOWED_TIB_PHOTO_HOSTS = new Set(['www.tibcourier.com', 'www.tibgrupo.com']);

export function isAuthorizedTibPhotoUrl(url?: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && ALLOWED_TIB_PHOTO_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Selecciona la foto inicial recomendada al abrir el visor:
 * En capturas multicámara de Cargo System (www.tibgrupo.com, >= 4 fotos),
 * la foto 1 suele ser un fotograma oscuro vacío (~1 KB) y la foto 2 es la toma principal en báscula.
 */
export function getPreferredInitialPhotoIndex(photos: readonly string[]): number {
  if (photos.length >= 4) {
    try {
      const firstHost = new URL(photos[0]).hostname.toLowerCase();
      const secondHost = new URL(photos[1]).hostname.toLowerCase();
      if (firstHost === 'www.tibgrupo.com' && secondHost === 'www.tibgrupo.com') {
        return 1;
      }
    } catch {
      return 0;
    }
  }
  return 0;
}
