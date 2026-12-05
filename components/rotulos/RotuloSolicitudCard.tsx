'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Box,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  Lock,
  MessageCircle,
  PackageCheck,
  RotateCcw,
  Trash2,
  Truck,
} from 'lucide-react';
import { formatLimaDateTimeParts } from '@/lib/portal/limaTime';
import type { PortalRole, RotulosPermissions } from '@/lib/portal/roles';
import type {
  RotuloEstado,
  SolicitudRotuloAgencia,
  SolicitudRotuloEvidencia,
} from '@/lib/rotulos/types';

interface RotuloSolicitudCardProps {
  item: SolicitudRotuloAgencia;
  isOperacionView: boolean;
  role: PortalRole;
  currentUserId: string;
  perms: RotulosPermissions;
  onEdit: (item: SolicitudRotuloAgencia) => void;
  onDuplicate: (item: SolicitudRotuloAgencia) => void;
  onCancel: (item: SolicitudRotuloAgencia) => void;
  onPassToPrep: (item: SolicitudRotuloAgencia) => void;
  onOpenObserve: (item: SolicitudRotuloAgencia) => void;
  onOpenPack: (item: SolicitudRotuloAgencia) => void;
  onOpenDispatch: (item: SolicitudRotuloAgencia) => void;
  onRevertEstado: (item: SolicitudRotuloAgencia, target: RotuloEstado) => void;
  onPreviewImage: (ev: SolicitudRotuloEvidencia) => void;
}

function getEstadoBadgeConfig(estado: RotuloEstado): { label: string; classes: string } {
  switch (estado) {
    case 'PENDIENTE':
      return {
        label: 'Pendiente (Editable)',
        classes: 'bg-slate-100 text-slate-800 border-slate-300',
      };
    case 'OBSERVADO':
      return {
        label: 'Requiere corrección',
        classes: 'bg-amber-100 text-amber-900 border-amber-300',
      };
    case 'EN_PREPARACION':
      return {
        label: 'En Preparación',
        classes: 'bg-sky-100 text-sky-900 border-sky-300',
      };
    case 'EMBALADO':
      return {
        label: 'Embalado en AMEX',
        classes: 'bg-indigo-100 text-indigo-900 border-indigo-300',
      };
    case 'DESPACHADO':
      return {
        label: 'Despachado en agencia',
        classes: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      };
    case 'ANULADO':
      return {
        label: 'Anulado',
        classes: 'bg-red-50 text-red-700 border-red-200',
      };
  }
}

function getAgencyLabel(item: SolicitudRotuloAgencia): string {
  if (item.agencia_carrier === 'OTRA') {
    return item.agencia_otra || 'OTRA AGENCIA';
  }
  if (item.agencia_carrier === 'CRUZ_DEL_SUR') return 'CRUZ DEL SUR';
  if (item.agencia_carrier === 'SHALOM') {
    return item.shalom_modalidad === 'AEREO' ? 'SHALOM ✈ AÉREO' : 'SHALOM 🚚 TERRESTRE';
  }
  return item.agencia_carrier;
}

function getAgeNotice(item: SolicitudRotuloAgencia): { text: string; urgent: boolean } | null {
  if (item.estado === 'DESPACHADO' || item.estado === 'ANULADO') return null;
  const ageHours = (Date.now() - new Date(item.creado_en).getTime()) / 3_600_000;
  if (ageHours < 24) return null;
  const days = Math.floor(ageHours / 24);
  return {
    text: days >= 2 ? `Hace ${days} días abierto` : 'Más de 24h abierto',
    urgent: days >= 2,
  };
}

function CopyCodePill({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignorar si clipboard no está disponible
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-emerald-200">
      <div className="min-w-0">
        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">{label}</div>
        <div className="text-xs sm:text-sm font-mono font-extrabold text-slate-900 truncate">{value}</div>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        title={`Copiar ${label}`}
        className="p-1.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0 cursor-pointer"
      >
        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}

export default function RotuloSolicitudCard({
  item,
  isOperacionView,
  role,
  currentUserId,
  perms,
  onEdit,
  onDuplicate,
  onCancel,
  onPassToPrep,
  onOpenObserve,
  onOpenPack,
  onOpenDispatch,
  onRevertEstado,
  onPreviewImage,
}: RotuloSolicitudCardProps) {
  const badge = getEstadoBadgeConfig(item.estado);
  const ageNotice = getAgeNotice(item);
  const createdParts = formatLimaDateTimeParts(item.creado_en);
  const isSuper = role === 'superadmin';
  const isSupervisor = isSuper || (perms.puedePreparar && perms.puedeEmbalar && perms.puedeDespachar);

  const embalajeFiles = (item.evidencias || []).filter((e) => e.tipo === 'EMBALAJE');
  const boletaFiles = (item.evidencias || []).filter((e) => e.tipo === 'BOLETA');

  const canClientEdit = item.estado === 'PENDIENTE' || item.estado === 'OBSERVADO';
  const canPrep = isSuper || perms.puedePreparar;
  const canPack = isSuper || perms.puedeEmbalar;
  const canDispatch = isSuper || perms.puedeDespachar;

  const isSamePreparer = Boolean(item.preparado_por_id && item.preparado_por_id === currentUserId);
  const isSamePacker = Boolean(item.embalado_por_id && item.embalado_por_id === currentUserId);

  const destinoDisplay =
    item.agencia_carrier === 'SHALOM'
      ? [item.departamento, item.shalom_agencia_nombre, item.direccion_agencia ? `(${item.direccion_agencia})` : '']
          .filter(Boolean)
          .join(' · ')
      : [item.departamento, item.provincia, item.distrito, item.direccion_agencia].filter(Boolean).join(' · ');

  return (
    <article className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Cabecera de la ficha */}
      <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded bg-[#1e2229] text-white font-mono text-xs font-extrabold">
            {item.codigo_solicitud}
          </span>
          <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${badge.classes}`}>
            {badge.label}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-300 text-[11px] font-extrabold text-slate-800">
            {getAgencyLabel(item)}
          </span>
          {isOperacionView && (
            <span className="px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-[11px] font-extrabold text-[#e64a19]">
              {item.cliente_nombre}
            </span>
          )}
          {ageNotice && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border inline-flex items-center gap-1 ${
                ageNotice.urgent
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <Clock className="w-3 h-3" />
              <span>{ageNotice.text}</span>
            </span>
          )}
          {isOperacionView && item.importado_erp_en && (
            <span
              className="px-2 py-0.5 rounded-full bg-violet-50 text-violet-800 border border-violet-200 text-[10.5px] font-bold"
              title={`Importado por ${item.importado_erp_por || 'Módulo 8'}`}
            >
              ✓ Importado Módulo 8
            </span>
          )}
        </div>

        <div className="text-[11px] text-slate-500 font-medium">
          Creado: <strong className="text-slate-700">{createdParts.date} {createdParts.time}</strong>
        </div>
      </div>

      {/* Cuerpo principal */}
      <div className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900 m-0">
                {item.destinatario_nombre}
              </h4>
              {item.siglas && (
                <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold">
                  {item.siglas}
                </span>
              )}
              {item.referencia_cliente && (
                <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-900 text-[11px] font-semibold">
                  Ref: {item.referencia_cliente}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span>
                Doc: <strong className="font-mono text-slate-900">{item.destinatario_dni}</strong>
              </span>
              <span>
                Cel: <strong className="font-mono text-slate-900">{item.destinatario_celular}</strong>
              </span>
              <span>
                Cajas estimadas: <strong className="text-slate-900">{item.cajas_estimadas}</strong>
              </span>
              {item.bultos_reales && (
                <span className="text-indigo-800 font-bold">
                  Bultos reales embalados: {item.bultos_reales}
                </span>
              )}
            </div>

            <div className="text-xs text-slate-700">
              <strong className="text-slate-900">Destino:</strong> {destinoDisplay}
            </div>

            {item.observaciones_cliente && (
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                <strong>Nota del cliente:</strong> {item.observaciones_cliente}
              </div>
            )}
          </div>
        </div>

        {/* Motivo si está OBSERVADO */}
        {item.estado === 'OBSERVADO' && item.motivo_observacion && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong className="block">
                Observado por {item.observado_por_nombre || 'AMEX Courier'}:
              </strong>
              <span>{item.motivo_observacion}</span>
            </div>
          </div>
        )}

        {/* Bloque destacado de códigos de recojo cuando está DESPACHADO */}
        {item.estado === 'DESPACHADO' && (
          <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Datos oficiales para recojo en agencia
              </span>
              {item.despachado_en && (
                <span className="text-[11px] text-emerald-800 font-medium">
                  Despachado: {formatLimaDateTimeParts(item.despachado_en).date}{' '}
                  {formatLimaDateTimeParts(item.despachado_en).time}
                </span>
              )}
            </div>

            <div
              className={`grid grid-cols-1 ${
                item.agencia_carrier === 'SHALOM' || item.codigo_orden ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
              } gap-2`}
            >
              {item.numero_orden && (
                <CopyCodePill
                  label={item.agencia_carrier === 'SHALOM' ? 'Número de orden' : 'N° de Guía / Orden'}
                  value={item.numero_orden}
                />
              )}
              {item.codigo_orden && <CopyCodePill label="Código de orden" value={item.codigo_orden} />}
              {item.codigo_recojo && <CopyCodePill label="Código de recojo" value={item.codigo_recojo} />}
            </div>

            {item.notas_despacho && (
              <div className="text-xs text-emerald-900">
                <strong>Nota de despacho:</strong> {item.notas_despacho}
              </div>
            )}
          </div>
        )}

        {/* Evidencias: Fotos del embalaje y Boleta (Foto/PDF) */}
        {(embalajeFiles.length > 0 || boletaFiles.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {embalajeFiles.length > 0 && (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span className="flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-indigo-600" />
                    Fotos del embalaje ({embalajeFiles.length})
                  </span>
                  {item.bultos_reales && (
                    <span className="text-[11px] text-indigo-700">{item.bultos_reales} bulto(s)</span>
                  )}
                </div>
                {item.notas_embalaje && (
                  <p className="text-[11px] text-slate-600 m-0">{item.notas_embalaje}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  {embalajeFiles.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onPreviewImage(ev)}
                      className="w-16 h-16 rounded-lg overflow-hidden border border-slate-300 bg-white hover:ring-2 hover:ring-[#ff5722] cursor-pointer"
                      title={`Ver ${ev.nombre_archivo}`}
                    >
                      {ev.view_url && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={ev.view_url}
                          alt={ev.nombre_archivo}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {boletaFiles.length > 0 && (
              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-emerald-600" />
                  Boleta de agencia ({boletaFiles.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {boletaFiles.map((ev) =>
                    ev.mime_type === 'application/pdf' ? (
                      <a
                        key={ev.id}
                        href={ev.view_url || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-emerald-300 text-xs font-bold text-emerald-900 hover:bg-emerald-50"
                      >
                        <FileText className="w-4 h-4 text-red-600" />
                        <span className="max-w-[160px] truncate">{ev.nombre_archivo}</span>
                        <ExternalLink className="w-3 h-3 opacity-70" />
                      </a>
                    ) : (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onPreviewImage(ev)}
                        className="w-16 h-16 rounded-lg overflow-hidden border border-emerald-300 bg-white hover:ring-2 hover:ring-emerald-600 cursor-pointer"
                        title={`Ver ${ev.nombre_archivo}`}
                      >
                        {ev.view_url && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={ev.view_url}
                            alt={ev.nombre_archivo}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Cadena de custodia */}
        {(item.preparado_por_nombre || item.embalado_por_nombre || item.despachado_por_nombre) && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
            {item.preparado_por_nombre && (
              <span>
                Validado: <strong className="text-slate-700">{item.preparado_por_nombre}</strong>
              </span>
            )}
            {item.embalado_por_nombre && (
              <span>
                Embalado: <strong className="text-slate-700">{item.embalado_por_nombre}</strong>
              </span>
            )}
            {item.despachado_por_nombre && (
              <span>
                Boleta: <strong className="text-slate-700">{item.despachado_por_nombre}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Barra de acciones según vista (Cliente vs Operación AMEX) */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
        {!isOperacionView ? (
          <>
            <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1.5">
              {!canClientEdit && item.estado !== 'ANULADO' && (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      <strong className="text-slate-700">Solo lectura (AMEX ya tomó este pedido).</strong>{' '}
                      Si quieres editar o eliminar este pedido, comunícate por WhatsApp con AMEX:
                    </span>
                  </span>
                  <a
                    href={`https://wa.me/51942804464?text=${encodeURIComponent(
                      `Hola AMEX Courier, por favor necesito editar o eliminar mi pedido ${item.codigo_solicitud} (${item.destinatario_nombre}).`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Escribir por WhatsApp a AMEX (+51 942 804 464)"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-bold transition-colors"
                  >
                    <MessageCircle className="w-3 h-3 shrink-0" />
                    <span>WhatsApp AMEX (+51 942 804 464)</span>
                  </a>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onDuplicate(item)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicar</span>
              </button>

              {canClientEdit && (
                <>
                  <button
                    type="button"
                    onClick={() => onEdit(item)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      item.estado === 'OBSERVADO'
                        ? 'bg-amber-600 hover:bg-amber-700 text-white'
                        : 'bg-[#1e2229] hover:bg-slate-800 text-white'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{item.estado === 'OBSERVADO' ? 'Corregir ahora' : 'Editar'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onCancel(item)}
                    className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Anular</span>
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="text-[11px] text-slate-500">
              {item.estado === 'PENDIENTE' && !canPrep && 'Esperando validación de ATC / Cobranza'}
              {item.estado === 'EN_PREPARACION' && !canPack && 'Listo en Módulo 8 · esperando embalaje'}
              {item.estado === 'EMBALADO' && !canDispatch && 'Embalado · esperando subida de boleta'}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {item.estado === 'PENDIENTE' && canPrep && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenObserve(item)}
                    className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-bold text-amber-900 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Observar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPassToPrep(item)}
                    className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    <span>Pasar a En Preparación</span>
                  </button>
                </>
              )}

              {item.estado === 'OBSERVADO' && canPrep && (
                <button
                  type="button"
                  onClick={() => onPassToPrep(item)}
                  className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>Pasar a En Preparación</span>
                </button>
              )}

              {item.estado === 'EN_PREPARACION' && (
                <>
                  {(isSupervisor || (perms.puedePreparar && isSamePreparer)) && (
                    <button
                      type="button"
                      onClick={() => onOpenObserve(item)}
                      className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-xs font-bold text-amber-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Devolver a Observado</span>
                    </button>
                  )}
                  {canPack && (
                    <button
                      type="button"
                      onClick={() => onOpenPack(item)}
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>Embalar y Subir Fotos</span>
                    </button>
                  )}
                </>
              )}

              {item.estado === 'EMBALADO' && (
                <>
                  {(isSupervisor || (perms.puedeEmbalar && isSamePacker)) && (
                    <button
                      type="button"
                      onClick={() => onOpenPack(item)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar fotos embalaje</span>
                    </button>
                  )}
                  {canDispatch && (
                    <button
                      type="button"
                      onClick={() => onOpenDispatch(item)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#ff5722] hover:bg-[#e64a19] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Subir Boleta y Despachar</span>
                    </button>
                  )}
                </>
              )}

              {item.estado === 'DESPACHADO' && isSuper && (
                <button
                  type="button"
                  onClick={() => onRevertEstado(item, 'EMBALADO')}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reabrir (Superadmin)</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </article>
  );
}
