/**
 * Utilidades puras y de DOM para detección silenciosa de nuevas versiones desplegadas
 * y limpieza de estado temporal por pestaña.
 */

export const AUTO_RELOAD_STORAGE_KEY = 'amex_last_auto_reload_v1';
export const WAREHOUSE_TAB_STATE_KEY = 'amex_warehouse_state_v1';
export const DEFAULT_RELOAD_COOLDOWN_MS = 30_000;

export interface AutoReloadAttempt {
  buildId: string;
  ts: number;
}

export function getClientBuildId(): string {
  return (process.env.NEXT_PUBLIC_APP_BUILD_ID || 'dev-local').trim() || 'dev-local';
}

export function shouldTriggerVersionReload(params: {
  localBuildId: string | null | undefined;
  serverBuildId: string | null | undefined;
  isOnline?: boolean;
  lastAttempt?: AutoReloadAttempt | null;
  nowMs?: number;
  cooldownMs?: number;
}): boolean {
  const {
    localBuildId,
    serverBuildId,
    isOnline = true,
    lastAttempt = null,
    nowMs = Date.now(),
    cooldownMs = DEFAULT_RELOAD_COOLDOWN_MS,
  } = params;

  if (!isOnline) return false;

  const localClean = String(localBuildId || '').trim();
  const serverClean = String(serverBuildId || '').trim();

  if (!localClean || !serverClean) return false;
  if (localClean === 'dev-local' || serverClean === 'dev-local') return false;
  if (localClean === serverClean) return false;

  // Protección antiloop: nunca recargar dos veces por el mismo buildId ni dentro del cooldown
  if (lastAttempt) {
    if (lastAttempt.buildId === serverClean) return false;
    if (Number.isFinite(lastAttempt.ts) && nowMs - lastAttempt.ts < cooldownMs) {
      return false;
    }
  }

  return true;
}

export function readLastReloadAttempt(): AutoReloadAttempt | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(AUTO_RELOAD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.buildId === 'string' && typeof parsed.ts === 'number') {
      return { buildId: parsed.buildId, ts: parsed.ts };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeLastReloadAttempt(buildId: string, nowMs = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: AutoReloadAttempt = { buildId, ts: nowMs };
    window.sessionStorage.setItem(AUTO_RELOAD_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignorar si sessionStorage no está disponible
  }
}

export function clearPortalTabSessionState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(WAREHOUSE_TAB_STATE_KEY);
  } catch {
    // Ignorar si sessionStorage no está disponible
  }
}

/**
 * Determina si el usuario está actualmente interactuando con un modal, formulario
 * o pantalla de edición para postergar la recarga automática sin perder cambios.
 */
export function isUserBusyEditingInDom(doc: Document | null, pathname?: string | null): boolean {
  if (!doc) return false;

  if (
    pathname &&
    (pathname.startsWith('/configurar/') || pathname.startsWith('/establecer-password'))
  ) {
    return true;
  }

  // 1. Cualquier modal nativo <dialog open> o diálogo ARIA abierto (alta cliente, rótulos, lightbox, etc.)
  if (doc.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) {
    return true;
  }

  // 2. Usuario enfocado en un campo editable dentro de un <form> (ej. formulario inline de Equipo Interno)
  const active = doc.activeElement;
  if (active instanceof HTMLElement) {
    const tag = active.tagName;
    const isEditable =
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      active.isContentEditable;
    if (isEditable && active.closest('form')) {
      return true;
    }
  }

  // 3. Cualquier formulario visible de creación/edición con campos completados o archivos adjuntos
  const forms = Array.from(doc.querySelectorAll('form'));
  for (const form of forms) {
    const controls = form.querySelectorAll('input, textarea, select');
    for (const control of Array.from(controls)) {
      if (control instanceof HTMLInputElement) {
        if (control.type === 'file' && control.files && control.files.length > 0) {
          return true;
        }
        if (
          control.type !== 'hidden' &&
          control.type !== 'submit' &&
          control.type !== 'button' &&
          control.type !== 'search' &&
          control.type !== 'checkbox' &&
          control.type !== 'radio' &&
          control.value.trim().length > 0 &&
          control.value !== control.defaultValue
        ) {
          return true;
        }
      } else if (control instanceof HTMLTextAreaElement) {
        if (control.value.trim().length > 0 && control.value !== control.defaultValue) {
          return true;
        }
      }
    }
  }

  return false;
}
