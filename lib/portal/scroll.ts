/**
 * Detecta si el viewport actual corresponde a un celular (< 768px).
 */
export function isMobileViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(max-width: 767px)').matches;
}

/**
 * Cierra el teclado virtual en dispositivos móviles desenfocando el elemento activo.
 */
export function dismissMobileKeyboard(): void {
  if (typeof document === 'undefined') return;
  const active = document.activeElement;
  if (active instanceof HTMLElement) {
    active.blur();
  }
}

/**
 * Desplaza suavemente el viewport hacia el inicio de un elemento (respetando prefers-reduced-motion).
 */
export function scrollElementToStart(element: HTMLElement | null): void {
  if (!element || typeof window === 'undefined') return;
  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  element.scrollIntoView({
    behavior: prefersReduced ? 'auto' : 'smooth',
    block: 'start',
  });
}
