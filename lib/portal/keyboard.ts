/**
 * Utilidad compartida para validar composición IME antes de interceptar Enter en inputs.
 * Combina `isComposing` con `keyCode === 229` para cubrir el bug de orden de eventos en Safari (WebKit 165004).
 */
export function isImeComposingEvent(event: {
  keyCode?: number;
  isComposing?: boolean;
  nativeEvent?: { isComposing?: boolean; keyCode?: number };
}): boolean {
  const native = event.nativeEvent;
  const composing = Boolean(event.isComposing || native?.isComposing);
  const keyCode = native?.keyCode ?? event.keyCode;
  return composing || keyCode === 229;
}
