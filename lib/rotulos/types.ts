export type RotuloEstado =
  | 'PENDIENTE'
  | 'OBSERVADO'
  | 'EN_PREPARACION'
  | 'EMBALADO'
  | 'DESPACHADO'
  | 'ANULADO';

export type AgenciaCarrier =
  | 'SHALOM'
  | 'OLVA'
  | 'MARVISUR'
  | 'FLORES'
  | 'CRUZ_DEL_SUR'
  | 'OTRA';

export type ModalidadEnvio = 'TERRESTRE' | 'AEREO';
/** Alias retrocompatible para modalidad de envío (Terrestre / Aéreo). */
export type ShalomModalidad = ModalidadEnvio;
export type RotuloEvidenciaTipo = 'EMBALAJE' | 'BOLETA';
export type RotuloVistaMode = 'bandeja' | 'historial';
export type RotuloFechaTipo = 'creado_en' | 'despachado_en';
export type RotuloSortMode = 'recientes' | 'antiguos' | 'urgencia';

export interface SolicitudRotuloEvidencia {
  id: string;
  solicitud_id: string;
  tipo: RotuloEvidenciaTipo;
  r2_key?: string;
  mime_type: string;
  nombre_archivo: string;
  tamano_bytes: number;
  subido_por_id?: string | null;
  subido_por_email: string;
  subido_por_nombre: string;
  creado_en: string;
  view_url?: string;
}

export interface SolicitudRotuloAgencia {
  id: string;
  codigo_solicitud: string;
  cliente_id: string;
  cliente_nombre: string;
  creado_por_email: string;
  estado: RotuloEstado;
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
  observado_por_id: string | null;
  observado_por_nombre: string | null;
  observado_en: string | null;
  motivo_observacion: string | null;
  preparado_por_id: string | null;
  preparado_por_nombre: string | null;
  preparado_en: string | null;
  embalado_por_id: string | null;
  embalado_por_nombre: string | null;
  embalado_en: string | null;
  bultos_reales: number | null;
  notas_embalaje: string | null;
  despachado_por_id: string | null;
  despachado_por_nombre: string | null;
  despachado_en: string | null;
  numero_orden: string | null;
  codigo_orden: string | null;
  codigo_recojo: string | null;
  notas_despacho: string | null;
  importado_erp_en: string | null;
  importado_erp_por: string | null;
  erp_lote_id: string | null;
  anulado_en: string | null;
  anulado_por_email: string | null;
  creado_en: string;
  actualizado_en: string;
  evidencias?: SolicitudRotuloEvidencia[];
}

export interface RotulosStats {
  pendientes: number;
  observados: number;
  enPreparacion: number;
  embalados: number;
  despachadosHoy: number;
  rezagados24h: number;
}

export interface RotuloBridgeSlotItem {
  solicitudId: string;
  codigoSolicitud: string;
  clienteId: string;
  clienteNombre: string;
  referenciaCliente: string | null;
  preparadoPorNombre: string | null;
  preparadoEn: string | null;
  importadoErpEn: string | null;
  importadoErpPor: string | null;
  erpLoteId: string | null;
  slotData: {
    nombre: string;
    dni: string;
    celular: string;
    agencia: string;
    agenciaOtra?: string;
    destino: string;
    siglas: string;
    modalidad: ModalidadEnvio;
    totalCajas: string;
    totalRotulos: number;
  };
}
