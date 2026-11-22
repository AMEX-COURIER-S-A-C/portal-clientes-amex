import { isSuperadminEmail } from '@/lib/portal/superadmin';
import { authFetch } from '@/lib/portal/authFetch';
/**
 * Motor de Telemetría Invisible AMEX Courier
 * Envía eventos de uso y actividad en segundo plano sin bloquear la experiencia del usuario.
 */

export type PortalEventType =
  | 'LOGIN_EXITOSO'
  | 'BUSQUEDA_INVENTARIO'
  | 'FILTRO_ESTADO'
  | 'VER_FOTO_ALMACEN'
  | 'VER_TICKET_PDF'
  | 'EXPORTAR_EXCEL'
  | 'CONSULTA_DETALLE';

export interface TrackEventOptions {
  tipo_evento: PortalEventType;
  usuario_email?: string | null;
  nombre_cliente?: string | null;
  detalles?: Record<string, any>;
}

type PriorityRequestInit = RequestInit & {
  priority?: 'low' | 'high' | 'auto';
};

export function trackPortalEvent(options: TrackEventOptions): void {
  if (typeof window === 'undefined') return;
  if (!options.usuario_email) return;
  if (isSuperadminEmail(options.usuario_email)) return;

  const payload = JSON.stringify({
    usuario_email: options.usuario_email,
    nombre_cliente: options.nombre_cliente || '',
    tipo_evento: options.tipo_evento,
    detalles: options.detalles || {},
  });

  // Envío asíncrono autenticado con keepalive, prioridad baja y captura silenciosa de errores
  try {
    const requestInit: PriorityRequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
      priority: 'low',
    };

    authFetch('/api/telemetria/evento', requestInit).catch(() => {
      // Silenciar completamente para jamás afectar la interacción del usuario
    });
  } catch (_) {
    // Silencio operativo
  }
}
