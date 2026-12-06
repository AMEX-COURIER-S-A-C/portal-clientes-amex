/**
 * Validaciones de negocio, máquina de estados y mapeos del módulo Rótulos y Boletas.
 * Módulo autocontenido (sin imports relativos sin extensión) para pruebas directas con `node --test`.
 */

import type {
  AgenciaCarrier,
  ModalidadEnvio,
  RotuloBridgeSlotItem,
  RotuloEstado,
  SolicitudRotuloAgencia,
} from './types.ts';
import type { PortalRole, RotulosPermissions } from '../portal/rotulosPermissions.ts';

export const VALID_AGENCIA_CARRIERS = new Set<AgenciaCarrier>([
  'SHALOM',
  'OLVA',
  'MARVISUR',
  'FLORES',
  'CRUZ_DEL_SUR',
  'OTRA',
]);

export const VALID_ROTULO_ESTADOS = new Set<RotuloEstado>([
  'PENDIENTE',
  'OBSERVADO',
  'EN_PREPARACION',
  'EMBALADO',
  'DESPACHADO',
  'ANULADO',
]);

export const OPEN_ROTULO_ESTADOS: readonly RotuloEstado[] = [
  'PENDIENTE',
  'OBSERVADO',
  'EN_PREPARACION',
  'EMBALADO',
];

export interface SolicitudCreateInput {
  agencia_carrier: AgenciaCarrier;
  agencia_otra?: string | null;
  shalom_ter_id?: number | null;
  shalom_agencia_nombre?: string | null;
  modalidad_envio: ModalidadEnvio;
  departamento?: string | null;
  provincia?: string | null;
  distrito?: string | null;
  direccion_agencia?: string | null;
  destinatario_nombre: string;
  destinatario_dni: string;
  destinatario_celular: string;
  siglas?: string | null;
  cajas_estimadas?: number | string | null;
  referencia_cliente?: string | null;
  observaciones_cliente?: string | null;
}

export interface NormalizedSolicitudFields {
  agencia_carrier: AgenciaCarrier;
  agencia_otra: string | null;
  shalom_ter_id: number | null;
  shalom_agencia_nombre: string | null;
  modalidad_envio: ModalidadEnvio;
  departamento: string;
  provincia: string;
  distrito: string;
  direccion_agencia: string;
  destinatario_nombre: string;
  destinatario_dni: string;
  destinatario_celular: string;
  siglas: string | null;
  cajas_estimadas: number;
  referencia_cliente: string | null;
  observaciones_cliente: string | null;
}

export function cleanUpper(raw: unknown, maxLen = 200): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase()
    .slice(0, maxLen);
}

export function sanitizeSearchForPostgrest(raw: unknown): string {
  return String(raw || '')
    .trim()
    .replace(/[,().%*'\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export function validateAndNormalizeSolicitud(
  raw: Record<string, unknown>
): { ok: true; data: NormalizedSolicitudFields } | { ok: false; error: string } {
  const carrierRaw = String(raw.agencia_carrier || '').trim().toUpperCase() as AgenciaCarrier;
  if (!VALID_AGENCIA_CARRIERS.has(carrierRaw)) {
    return { ok: false, error: 'Selecciona una agencia de envío nacional válida.' };
  }

  const destinatarioNombre = cleanUpper(raw.destinatario_nombre, 120);
  if (destinatarioNombre.length < 3) {
    return { ok: false, error: 'Ingresa el nombre completo del destinatario (mínimo 3 caracteres).' };
  }

  const rawDoc = String(raw.destinatario_dni || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const isNumericDoc = /^\d+$/.test(rawDoc);
  if (!rawDoc) {
    return { ok: false, error: 'Ingresa el DNI (8 dígitos), RUC (11 dígitos) o CE del destinatario.' };
  }
  if (isNumericDoc && rawDoc.length !== 8 && rawDoc.length !== 11 && (rawDoc.length < 9 || rawDoc.length > 12)) {
    return { ok: false, error: 'El documento debe tener 8 dígitos (DNI), 11 (RUC) o 9-12 caracteres (CE).' };
  }
  if (!isNumericDoc && (rawDoc.length < 6 || rawDoc.length > 15)) {
    return { ok: false, error: 'El documento de identidad (CE/Pasaporte) no tiene un formato válido.' };
  }

  const cleanPhone = String(raw.destinatario_celular || '').replace(/\D/g, '');
  if (!/^9\d{8}$/.test(cleanPhone)) {
    return { ok: false, error: 'Ingresa un celular peruano válido de 9 dígitos que inicie en 9.' };
  }

  const cajasNum = Number(raw.cajas_estimadas ?? 1);
  if (!Number.isInteger(cajasNum) || cajasNum < 1 || cajasNum > 500) {
    return { ok: false, error: 'La cantidad estimada de cajas debe ser un entero entre 1 y 500.' };
  }

  const departamento = cleanUpper(raw.departamento, 80);
  const provincia = cleanUpper(raw.provincia, 80);
  const distrito = cleanUpper(raw.distrito, 80);
  const direccionAgencia = cleanUpper(raw.direccion_agencia, 220);

  const modRaw = String(raw.modalidad_envio ?? raw.shalom_modalidad ?? '')
    .trim()
    .toUpperCase();
  if (modRaw !== 'TERRESTRE' && modRaw !== 'AEREO') {
    return { ok: false, error: 'Selecciona la modalidad de envío obligatoria (Terrestre o Aéreo).' };
  }
  const modalidadEnvio: ModalidadEnvio = modRaw;

  let agenciaOtra: string | null = null;
  let shalomTerId: number | null = null;
  let shalomAgenciaNombre: string | null = null;

  if (carrierRaw === 'SHALOM') {
    const agName = cleanUpper(raw.shalom_agencia_nombre, 120);
    if (!agName) {
      return { ok: false, error: 'Selecciona tu agencia Shalom de destino en el buscador.' };
    }
    const parsedTerId = Number(raw.shalom_ter_id);
    shalomTerId = Number.isInteger(parsedTerId) && parsedTerId > 0 ? parsedTerId : null;
    shalomAgenciaNombre = agName;
  } else {
    if (carrierRaw === 'OTRA') {
      const otra = cleanUpper(raw.agencia_otra, 80);
      if (otra.length < 2) {
        return { ok: false, error: 'Ingresa el nombre de la empresa de transporte o agencia.' };
      }
      agenciaOtra = otra;
    }
    if (!departamento || !provincia || !distrito) {
      return {
        ok: false,
        error: 'Selecciona Departamento, Provincia y Distrito de la agencia de destino.',
      };
    }
    if (direccionAgencia.length < 3) {
      return {
        ok: false,
        error: 'Ingresa la sede o dirección de la agencia de destino (máximo 220 caracteres).',
      };
    }
  }

  const siglasRaw = cleanUpper(raw.siglas, 24);
  const refRaw = String(raw.referencia_cliente || '').trim().slice(0, 80);
  const obsRaw = String(raw.observaciones_cliente || '').trim().slice(0, 300);

  return {
    ok: true,
    data: {
      agencia_carrier: carrierRaw,
      agencia_otra: agenciaOtra,
      shalom_ter_id: shalomTerId,
      shalom_agencia_nombre: shalomAgenciaNombre,
      modalidad_envio: modalidadEnvio,
      departamento,
      provincia,
      distrito,
      direccion_agencia: direccionAgencia,
      destinatario_nombre: destinatarioNombre,
      destinatario_dni: rawDoc,
      destinatario_celular: cleanPhone,
      siglas: siglasRaw || null,
      cajas_estimadas: cajasNum,
      referencia_cliente: refRaw || null,
      observaciones_cliente: obsRaw || null,
    },
  };
}

export function canClientMutateEstado(estado: RotuloEstado): boolean {
  return estado === 'PENDIENTE' || estado === 'OBSERVADO';
}

export interface TransitionValidationInput {
  solicitud: Pick<
    SolicitudRotuloAgencia,
    | 'estado'
    | 'agencia_carrier'
    | 'preparado_por_id'
    | 'embalado_por_id'
    | 'bultos_reales'
    | 'numero_orden'
    | 'codigo_orden'
    | 'codigo_recojo'
  >;
  targetEstado: RotuloEstado;
  actorRole: PortalRole;
  actorUserId: string;
  perms: RotulosPermissions;
  motivoObservacion?: string;
  bultosReales?: number;
  numeroOrden?: string;
  codigoOrden?: string;
  codigoRecojo?: string;
  embalajeEvidenceCount: number;
  boletaEvidenceCount: number;
}

export function validateStaffTransition(
  input: TransitionValidationInput
): { ok: true; isReversion: boolean } | { ok: false; status: number; error: string } {
  const {
    solicitud,
    targetEstado,
    actorRole,
    actorUserId,
    perms,
    motivoObservacion,
    bultosReales,
    numeroOrden,
    codigoOrden,
    codigoRecojo,
    embalajeEvidenceCount,
    boletaEvidenceCount,
  } = input;

  if (actorRole !== 'superadmin' && actorRole !== 'interno') {
    return { ok: false, status: 403, error: 'Solo personal autorizado de AMEX puede cambiar estados.' };
  }

  const isSuper = actorRole === 'superadmin';
  const isSupervisor = isSuper || (perms.puedePreparar && perms.puedeEmbalar && perms.puedeDespachar);
  const current = solicitud.estado;

  if (current === 'ANULADO') {
    return { ok: false, status: 409, error: 'Esta solicitud está anulada y no puede modificarse.' };
  }
  if (current === targetEstado) {
    return { ok: false, status: 409, error: `La solicitud ya se encuentra en estado ${targetEstado}.` };
  }

  // 1. PENDIENTE -> EN_PREPARACION | OBSERVADO | ANULADO
  if (current === 'PENDIENTE' && (targetEstado === 'EN_PREPARACION' || targetEstado === 'OBSERVADO')) {
    if (!isSuper && !perms.puedePreparar) {
      return {
        ok: false,
        status: 403,
        error: 'No tienes permiso para revisar o pasar pedidos a En Preparación.',
      };
    }
    if (targetEstado === 'OBSERVADO' && !String(motivoObservacion || '').trim()) {
      return { ok: false, status: 400, error: 'Indica el motivo de observación para el cliente.' };
    }
    return { ok: true, isReversion: false };
  }

  if ((current === 'PENDIENTE' || current === 'OBSERVADO') && targetEstado === 'ANULADO') {
    if (!isSuper) {
      return { ok: false, status: 403, error: 'Solo el cliente o Gerencia pueden anular la solicitud.' };
    }
    return { ok: true, isReversion: false };
  }

  // 2. OBSERVADO -> EN_PREPARACION (si Superadmin o ATC aprueba sin esperar al cliente)
  if (current === 'OBSERVADO' && targetEstado === 'EN_PREPARACION') {
    if (!isSuper && !perms.puedePreparar) {
      return { ok: false, status: 403, error: 'No tienes permiso para pasar a En Preparación.' };
    }
    return { ok: true, isReversion: false };
  }

  // 3. EN_PREPARACION -> EMBALADO
  if (current === 'EN_PREPARACION' && targetEstado === 'EMBALADO') {
    if (!isSuper && !perms.puedeEmbalar) {
      return {
        ok: false,
        status: 403,
        error: 'No tienes permiso para embalar pedidos ni subir fotos de embalaje.',
      };
    }
    const bultos = Number(bultosReales ?? solicitud.bultos_reales ?? 0);
    if (!Number.isInteger(bultos) || bultos < 1 || bultos > 500) {
      return { ok: false, status: 400, error: 'Ingresa la cantidad real de bultos/cajas (mínimo 1).' };
    }
    if (embalajeEvidenceCount < 1) {
      return {
        ok: false,
        status: 400,
        error: 'Debes subir al menos 1 foto del embalaje antes de marcar como Embalado.',
      };
    }
    return { ok: true, isReversion: false };
  }

  // 4. EN_PREPARACION -> PENDIENTE | OBSERVADO (reversión antes de embalar)
  if (current === 'EN_PREPARACION' && (targetEstado === 'PENDIENTE' || targetEstado === 'OBSERVADO')) {
    const isSamePreparer = Boolean(solicitud.preparado_por_id && solicitud.preparado_por_id === actorUserId);
    if (!isSupervisor && !(perms.puedePreparar && isSamePreparer)) {
      return {
        ok: false,
        status: 403,
        error: 'Solo quien tomó el pedido, un Supervisor o Gerencia puede devolverlo antes de embalar.',
      };
    }
    if (targetEstado === 'OBSERVADO' && !String(motivoObservacion || '').trim()) {
      return { ok: false, status: 400, error: 'Indica el motivo de observación para que el cliente corrija.' };
    }
    return { ok: true, isReversion: true };
  }

  // 5. EMBALADO -> DESPACHADO (requiere boleta + códigos obligatorios)
  if (current === 'EMBALADO' && targetEstado === 'DESPACHADO') {
    if (!isSuper && !perms.puedeDespachar) {
      return {
        ok: false,
        status: 403,
        error: 'No tienes permiso para subir boletas de agencia ni cerrar despachos.',
      };
    }
    if (boletaEvidenceCount < 1) {
      return {
        ok: false,
        status: 400,
        error: 'Debes subir al menos 1 foto o PDF de la boleta de agencia antes de marcar Despachado.',
      };
    }

    const ord = String(numeroOrden ?? solicitud.numero_orden ?? '').trim();
    const codOrd = String(codigoOrden ?? solicitud.codigo_orden ?? '').trim();
    const codRec = String(codigoRecojo ?? solicitud.codigo_recojo ?? '').trim();

    if (solicitud.agencia_carrier === 'SHALOM') {
      if (!ord || !codOrd || !codRec) {
        return {
          ok: false,
          status: 400,
          error:
            'Para Shalom son obligatorios los 3 campos: Número de orden, Código de orden y Código de recojo.',
        };
      }
    } else if (!ord || !codRec) {
      return {
        ok: false,
        status: 400,
        error: 'Debes ingresar el Número de guía/orden y el Código de recojo para el cliente.',
      };
    }

    return { ok: true, isReversion: false };
  }

  // 6. EMBALADO -> EN_PREPARACION (reversión antes de despachar)
  if (current === 'EMBALADO' && targetEstado === 'EN_PREPARACION') {
    const isSamePacker = Boolean(solicitud.embalado_por_id && solicitud.embalado_por_id === actorUserId);
    if (!isSupervisor && !(perms.puedeEmbalar && isSamePacker)) {
      return {
        ok: false,
        status: 403,
        error: 'Solo quien embaló este pedido, un Supervisor o Gerencia puede revertirlo.',
      };
    }
    return { ok: true, isReversion: true };
  }

  // 7. DESPACHADO -> EMBALADO (exclusivo Superadmin)
  if (current === 'DESPACHADO' && targetEstado === 'EMBALADO') {
    if (!isSuper) {
      return {
        ok: false,
        status: 403,
        error: 'Un envío ya despachado solo puede ser reabierto por Gerencia (Superadmin).',
      };
    }
    return { ok: true, isReversion: true };
  }

  return {
    ok: false,
    status: 400,
    error: `Transición no permitida: de ${current} a ${targetEstado}.`,
  };
}

function cleanDestinoSpaces(raw: string | null | undefined): string {
  return String(raw || '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildUbigeoForRotulo(
  departamento?: string | null,
  provincia?: string | null,
  distrito?: string | null
): string {
  return [departamento, provincia, distrito]
    .map(cleanDestinoSpaces)
    .filter(Boolean)
    .join(' / ');
}

function trimToWordBoundary(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  let cut = text.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > maxLen * 0.6) {
    cut = cut.slice(0, lastSpace);
  }
  return cut.replace(/[,;\-\u2013\u2014\s]+$/, '').trim();
}

export function formatDestinoForModulo8(s: Pick<
  SolicitudRotuloAgencia,
  | 'agencia_carrier'
  | 'shalom_agencia_nombre'
  | 'modalidad_envio'
  | 'departamento'
  | 'provincia'
  | 'distrito'
  | 'direccion_agencia'
>): string {
  const MAX_LEN = 220;
  const ubigeo = buildUbigeoForRotulo(s.departamento, s.provincia, s.distrito);
  const dir = cleanDestinoSpaces(s.direccion_agencia);

  if (s.agencia_carrier === 'SHALOM') {
    const sede = cleanDestinoSpaces(s.shalom_agencia_nombre);
    const lastGeo = ubigeo.split(' / ').pop() || '';
    const head =
      sede && sede.toUpperCase() !== lastGeo.toUpperCase()
        ? ubigeo
          ? `${ubigeo} - ${sede}`
          : sede
        : ubigeo;

    if (!dir) return trimToWordBoundary(head, MAX_LEN);
    const full = `${head} (${dir})`;
    if (full.length <= MAX_LEN) return full;

    const dirBudget = MAX_LEN - head.length - 3; // ' (' + ')'
    if (dirBudget < 12) return trimToWordBoundary(head, MAX_LEN);

    const trimmedDir = trimToWordBoundary(dir, dirBudget);
    return trimmedDir ? `${head} (${trimmedDir})` : trimToWordBoundary(head, MAX_LEN);
  }

  const full = [ubigeo, dir].filter(Boolean).join(' - ');
  return trimToWordBoundary(full, MAX_LEN);
}

export function mapSolicitudToModulo8Slot(s: SolicitudRotuloAgencia): RotuloBridgeSlotItem {
  const isOtra = s.agencia_carrier === 'OTRA';
  const agenciaMapped =
    s.agencia_carrier === 'CRUZ_DEL_SUR'
      ? 'CRUZ DEL SUR'
      : isOtra
        ? 'OTRA'
        : s.agencia_carrier;
  const modalidadMapped: ModalidadEnvio = s.modalidad_envio === 'AEREO' ? 'AEREO' : 'TERRESTRE';

  return {
    solicitudId: s.id,
    codigoSolicitud: s.codigo_solicitud,
    clienteId: s.cliente_id,
    clienteNombre: s.cliente_nombre,
    referenciaCliente: s.referencia_cliente,
    preparadoPorNombre: s.preparado_por_nombre,
    preparadoEn: s.preparado_en,
    importadoErpEn: s.importado_erp_en,
    importadoErpPor: s.importado_erp_por,
    erpLoteId: s.erp_lote_id,
    slotData: {
      nombre: s.destinatario_nombre,
      dni: s.destinatario_dni,
      celular: s.destinatario_celular,
      agencia: agenciaMapped,
      agenciaOtra: isOtra ? s.agencia_otra || undefined : undefined,
      destino: formatDestinoForModulo8(s),
      siglas: s.siglas || '',
      modalidad: modalidadMapped,
      totalCajas: String(s.cajas_estimadas || 1),
      totalRotulos: 1,
    },
  };
}
