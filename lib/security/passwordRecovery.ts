/**
 * Reglas de validación y mensajes anti-enumeración para recuperación autoservicio de contraseña.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const GENERIC_RECOVERY_MESSAGE =
  'Si el correo está registrado y activo en nuestro portal, recibirás un enlace de restablecimiento en los próximos minutos. Revisa tu bandeja de entrada y correo no deseado.';

export function normalizeRecoveryEmail(raw: unknown): string {
  return String(raw ?? '').trim().toLowerCase();
}

export function isValidRecoveryEmail(email: string): boolean {
  if (!email || email.length > 254) return false;
  return EMAIL_PATTERN.test(email);
}

export function isInternalAuthEmail(email: string): boolean {
  return email.endsWith('@interno.amex.local');
}
