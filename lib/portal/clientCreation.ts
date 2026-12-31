export interface ClientCreationDraft {
  nombre_completo: string;
  email: string;
  alias_palabras_clave: string[];
  palabras_clave_grupo: string[];
  acceso_rotulos: boolean;
  notif_email_recibido: boolean;
  notif_email_enviado: boolean;
  notif_email_entregado: boolean;
}

export type ClientCreationStageId = 'account' | 'email' | 'packages';
export type ClientCreationStageStatus = 'pending' | 'active' | 'done' | 'warning' | 'error';

export interface ClientCreationUserSummary {
  id: string;
  email: string;
  nombre_completo: string;
}

export type ClientCreationStreamEvent =
  | {
      type: 'stage';
      stage: ClientCreationStageId;
      status: Exclude<ClientCreationStageStatus, 'pending'>;
      detail?: string;
      user?: ClientCreationUserSummary;
      paquetes_vinculados?: number;
    }
  | {
      type: 'done';
      success: true;
      user: ClientCreationUserSummary;
      email_enviado: boolean;
      email_error: string | null;
      paquetes_vinculados: number;
      mensaje: string;
    }
  | {
      type: 'error';
      error: string;
      status?: number;
      stage?: ClientCreationStageId;
    };

export interface ClientCreationStageState {
  status: ClientCreationStageStatus;
  detail: string;
}

export interface ClientCreationJobState {
  id: string;
  draft: ClientCreationDraft;
  status: 'running' | 'completed' | 'completed_with_warning' | 'error';
  stages: Record<ClientCreationStageId, ClientCreationStageState>;
  startedAt: number;
  completedAt?: number;
  createdUser?: ClientCreationUserSummary;
  emailSent?: boolean;
  emailError?: string | null;
  paquetesVinculados?: number;
  summaryMessage?: string;
  errorMessage?: string;
}

export interface ClientDraftValidationResult {
  valid: boolean;
  nombreError: string | null;
  emailError: string | null;
  isDuplicateEmail: boolean;
  normalizedNombre: string;
  normalizedEmail: string;
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizeSearchLite(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateClientCreationDraft(
  draft: Pick<ClientCreationDraft, 'nombre_completo' | 'email'>,
  existingEmails: Iterable<string> = []
): ClientDraftValidationResult {
  const normalizedNombre = String(draft.nombre_completo || '').trim().replace(/\s+/g, ' ');
  const normalizedEmail = String(draft.email || '').trim().toLowerCase();

  let nombreError: string | null = null;
  if (!normalizedNombre) {
    nombreError = 'Ingresa el nombre completo o empresa del consignatario.';
  } else if (normalizedNombre.length < 2) {
    nombreError = 'El nombre debe tener al menos 2 caracteres.';
  }

  const existingSet = new Set<string>();
  for (const email of existingEmails) {
    const clean = String(email || '').trim().toLowerCase();
    if (clean) existingSet.add(clean);
  }

  let emailError: string | null = null;
  let isDuplicateEmail = false;
  if (!normalizedEmail) {
    emailError = 'Ingresa el correo electrónico del cliente.';
  } else if (!SIMPLE_EMAIL_REGEX.test(normalizedEmail)) {
    emailError = 'Ingresa un correo electrónico con formato válido (ej. cliente@gmail.com).';
  } else if (existingSet.has(normalizedEmail)) {
    isDuplicateEmail = true;
    emailError = `El correo ${normalizedEmail} ya está registrado en el portal.`;
  }

  return {
    valid: !nombreError && !emailError,
    nombreError,
    emailError,
    isDuplicateEmail,
    normalizedNombre,
    normalizedEmail,
  };
}

export function createInitialCreationJob(
  draft: ClientCreationDraft,
  nowMs = Date.now()
): ClientCreationJobState {
  return {
    id: `create-client-${nowMs}`,
    draft: {
      ...draft,
      nombre_completo: draft.nombre_completo.trim().toUpperCase(),
      email: draft.email.trim().toLowerCase(),
      alias_palabras_clave: [...draft.alias_palabras_clave],
      palabras_clave_grupo: [...draft.palabras_clave_grupo],
    },
    status: 'running',
    startedAt: nowMs,
    stages: {
      account: {
        status: 'active',
        detail: 'Creando cuenta en Supabase Auth y perfil en portal...',
      },
      email: {
        status: 'pending',
        detail: 'En espera para enviar enlace de activación',
      },
      packages: {
        status: 'pending',
        detail: 'En espera para sincronizar y vincular paquetes TIB',
      },
    },
  };
}

export function applyCreationStreamEvent(
  job: ClientCreationJobState,
  event: ClientCreationStreamEvent,
  nowMs = Date.now()
): ClientCreationJobState {
  if (event.type === 'stage') {
    const nextStages: ClientCreationJobState['stages'] = {
      ...job.stages,
      [event.stage]: {
        status: event.status,
        detail: event.detail || job.stages[event.stage].detail,
      },
    };

    return {
      ...job,
      stages: nextStages,
      createdUser: event.user ?? job.createdUser,
      paquetesVinculados:
        typeof event.paquetes_vinculados === 'number'
          ? event.paquetes_vinculados
          : job.paquetesVinculados,
    };
  }

  if (event.type === 'done') {
    const hasEmailWarning = !event.email_enviado && Boolean(event.email_error);
    const pkgLabel =
      event.paquetes_vinculados === 1
        ? '1 paquete vinculado'
        : `${event.paquetes_vinculados.toLocaleString('es-PE')} paquetes vinculados`;

    const nextStages: ClientCreationJobState['stages'] = {
      account: {
        status: 'done',
        detail: job.stages.account.status === 'done' ? job.stages.account.detail : 'Cuenta y perfil creados',
      },
      email: {
        status: hasEmailWarning ? 'warning' : 'done',
        detail: hasEmailWarning
          ? event.email_error || 'No se pudo enviar el correo de activación'
          : event.email_enviado
            ? `Enlace enviado a ${event.user.email}`
            : 'Acceso administrativo directo',
      },
      packages: {
        status: 'done',
        detail: pkgLabel,
      },
    };

    return {
      ...job,
      status: hasEmailWarning ? 'completed_with_warning' : 'completed',
      completedAt: nowMs,
      createdUser: event.user,
      emailSent: event.email_enviado,
      emailError: event.email_error,
      paquetesVinculados: event.paquetes_vinculados,
      summaryMessage: event.mensaje,
      stages: nextStages,
    };
  }

  // event.type === 'error'
  const failedStage: ClientCreationStageId =
    event.stage ||
    (job.stages.packages.status === 'active'
      ? 'packages'
      : job.stages.email.status === 'active'
        ? 'email'
        : 'account');

  return {
    ...job,
    status: 'error',
    completedAt: nowMs,
    errorMessage: event.error || 'No se pudo completar el registro del cliente.',
    stages: {
      ...job.stages,
      [failedStage]: {
        status: 'error',
        detail: event.error || 'Error en esta etapa',
      },
    },
  };
}

export function parseNdjsonLines(buffer: string): {
  events: ClientCreationStreamEvent[];
  remaining: string;
} {
  const events: ClientCreationStreamEvent[] = [];
  const lines = buffer.split(/\r?\n/);
  const remaining = lines.pop() ?? '';

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as ClientCreationStreamEvent;
      if (parsed && typeof parsed === 'object' && 'type' in parsed) {
        events.push(parsed);
      }
    } catch {
      // Ignorar líneas malformadas sin abortar la lectura del stream
    }
  }

  return { events, remaining };
}

export function doesSearchQueryHideClient(
  searchQuery: string,
  client: {
    nombre_completo: string;
    email: string;
    alias_palabras_clave?: string[];
    palabras_clave_grupo?: string[];
  }
): boolean {
  const normalizedQuery = normalizeSearchLite(searchQuery);
  if (!normalizedQuery) return false;
  const terms = normalizedQuery.split(' ').filter(Boolean);
  if (terms.length === 0) return false;

  const searchable = normalizeSearchLite(
    [
      client.nombre_completo,
      client.email,
      ...(Array.isArray(client.alias_palabras_clave) ? client.alias_palabras_clave : []),
      ...(Array.isArray(client.palabras_clave_grupo) ? client.palabras_clave_grupo : []),
    ].join(' ')
  );

  return !terms.every((term) => searchable.includes(term));
}
