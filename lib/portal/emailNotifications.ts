/**
 * Reglas de dominio, defaults y helpers de horario Perú (UTC-5) para el
 * control granular de correos por cliente y el resumen nocturno de Enviado/Entregado.
 */

export interface ClientEmailNotifPrefs {
  notif_email_recibido: boolean;
  notif_email_enviado: boolean;
  notif_email_entregado: boolean;
}

export interface NightlyDigestConfig {
  hora_resumen_nocturno_pe: number;
  minuto_resumen_nocturno_pe: 0 | 30;
  ultimo_resumen_fecha_pe: string | null;
}

export const DEFAULT_CLIENT_EMAIL_NOTIF_PREFS: Readonly<ClientEmailNotifPrefs> = {
  notif_email_recibido: true,
  notif_email_enviado: false,
  notif_email_entregado: false,
};

export const DEFAULT_NIGHTLY_DIGEST_CONFIG: Readonly<NightlyDigestConfig> = {
  hora_resumen_nocturno_pe: 22,
  minuto_resumen_nocturno_pe: 0,
  ultimo_resumen_fecha_pe: null,
};

export interface DigestTimeOption {
  value: string;
  hora: number;
  minuto: 0 | 30;
  label: string;
}

/**
 * Normaliza preferencias de correo de un cliente aplicando estrictamente el default oficial:
 * solo Recibido = true; Enviado y Entregado = false.
 */
export function normalizeClientEmailNotifPrefs(
  raw?: Partial<Record<keyof ClientEmailNotifPrefs, unknown>> | null
): ClientEmailNotifPrefs {
  return {
    notif_email_recibido:
      typeof raw?.notif_email_recibido === 'boolean'
        ? raw.notif_email_recibido
        : DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_recibido,
    notif_email_enviado:
      typeof raw?.notif_email_enviado === 'boolean'
        ? raw.notif_email_enviado
        : DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_enviado,
    notif_email_entregado:
      typeof raw?.notif_email_entregado === 'boolean'
        ? raw.notif_email_entregado
        : DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_entregado,
  };
}

/**
 * Valida hora (0..23) y minuto (0 o 30) para la programación nocturna en hora Perú.
 */
export function validateDigestSchedule(
  horaRaw: unknown,
  minutoRaw: unknown = 0
): { ok: true; hora: number; minuto: 0 | 30 } | { ok: false; error: string } {
  const hora = Number(horaRaw);
  const minuto = Number(minutoRaw);

  if (!Number.isInteger(hora) || hora < 0 || hora > 23) {
    return { ok: false, error: 'La hora del resumen debe ser un entero entre 0 y 23.' };
  }
  if (minuto !== 0 && minuto !== 30) {
    return { ok: false, error: 'Los minutos permitidos para el resumen son 00 o 30.' };
  }

  return { ok: true, hora, minuto };
}

export function formatDigestScheduleValue(hora: number, minuto: number): string {
  return `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`;
}

export function parseDigestScheduleValue(
  raw: string
): { ok: true; hora: number; minuto: 0 | 30 } | { ok: false; error: string } {
  const match = String(raw || '').trim().match(/^(\d{2}):(\d{2})$/);
  if (!match) {
    return { ok: false, error: 'Formato de hora inválido. Usa HH:00 o HH:30.' };
  }
  return validateDigestSchedule(Number(match[1]), Number(match[2]));
}

export function formatPeruTimeLabel(hora: number, minuto: number): string {
  const hh24 = String(hora).padStart(2, '0');
  const mm = String(minuto).padStart(2, '0');
  const period = hora >= 12 ? 'p. m.' : 'a. m.';
  const hh12 = hora % 12 === 0 ? 12 : hora % 12;
  return `${hh24}:${mm} (${hh12}:${mm} ${period})`;
}

/**
 * Opciones cada 30 min (00:00 a 23:30) para el selector global de horario nocturno en /configuracion.
 */
export const NIGHTLY_DIGEST_TIME_OPTIONS: readonly DigestTimeOption[] = Array.from(
  { length: 48 },
  (_, index) => {
    const hora = Math.floor(index / 2);
    const minuto: 0 | 30 = index % 2 === 0 ? 0 : 30;
    return {
      value: formatDigestScheduleValue(hora, minuto),
      hora,
      minuto,
      label: formatPeruTimeLabel(hora, minuto),
    };
  }
);

/**
 * Obtiene fecha YYYY-MM-DD, hora y minuto actuales en America/Lima (UTC-5 fijo todo el año).
 */
export function getPeruDateTimeParts(nowMs = Date.now()): {
  dateKey: string;
  hour: number;
  minute: number;
  minutesSinceMidnight: number;
} {
  const peru = new Date(nowMs - 5 * 3600 * 1000);
  const year = peru.getUTCFullYear();
  const month = String(peru.getUTCMonth() + 1).padStart(2, '0');
  const day = String(peru.getUTCDate()).padStart(2, '0');
  const hour = peru.getUTCHours();
  const minute = peru.getUTCMinutes();
  return {
    dateKey: `${year}-${month}-${day}`,
    hour,
    minute,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

/**
 * Determina si corresponde ejecutar el corte nocturno en este instante (hora Perú):
 * - Solo si la hora actual en Lima >= hora:minuto configurados.
 * - Solo si todavía no se ejecutó hoy (ultimo_resumen_fecha_pe !== hoyLima).
 */
export function shouldRunNightlyDigest(
  config: NightlyDigestConfig,
  nowMs = Date.now()
): { shouldRun: boolean; todayPeru: string } {
  const { dateKey, minutesSinceMidnight } = getPeruDateTimeParts(nowMs);
  const targetMinutes =
    Number(config.hora_resumen_nocturno_pe ?? 22) * 60 +
    Number(config.minuto_resumen_nocturno_pe ?? 0);

  if (config.ultimo_resumen_fecha_pe === dateKey) {
    return { shouldRun: false, todayPeru: dateKey };
  }

  return {
    shouldRun: minutesSinceMidnight >= targetMinutes,
    todayPeru: dateKey,
  };
}
