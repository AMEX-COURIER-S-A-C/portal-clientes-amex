'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Box,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Lock,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Plane,
  RotateCcw,
  Trash2,
  Truck,
  User,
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
  expanded: boolean;
  onToggleExpand: () => void;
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

function getEstadoConfig(estado: RotuloEstado): {
  label: string;
  shortLabel: string;
  pillClasses: string;
  dotClass: string;
  accentBorder: string;
  stepIndex: number;
} {
  switch (estado) {
    case 'PENDIENTE':
      return {
        label: 'Pendiente de revisión',
        shortLabel: 'Pendiente',
        pillClasses: 'bg-slate-100 text-slate-700 border-slate-200',
        dotClass: 'bg-slate-400',
        accentBorder: 'border-l-slate-300',
        stepIndex: 0,
      };
    case 'OBSERVADO':
      return {
        label: 'Requiere corrección',
        shortLabel: 'Observado',
        pillClasses: 'bg-amber-50 text-amber-800 border-amber-200',
        dotClass: 'bg-amber-500',
        accentBorder: 'border-l-amber-500',
        stepIndex: 0,
      };
    case 'EN_PREPARACION':
      return {
        label: 'En Preparación',
        shortLabel: 'En Preparación',
        pillClasses: 'bg-sky-50 text-sky-800 border-sky-200',
        dotClass: 'bg-sky-500',
        accentBorder: 'border-l-sky-500',
        stepIndex: 1,
      };
    case 'EMBALADO':
      return {
        label: 'Embalado en AMEX',
        shortLabel: 'Embalado',
        pillClasses: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        dotClass: 'bg-indigo-500',
        accentBorder: 'border-l-indigo-500',
        stepIndex: 2,
      };
    case 'DESPACHADO':
      return {
        label: 'Despachado en agencia',
        shortLabel: 'Despachado',
        pillClasses: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dotClass: 'bg-emerald-500',
        accentBorder: 'border-l-emerald-500',
        stepIndex: 3,
      };
    case 'ANULADO':
      return {
        label: 'Anulado',
        shortLabel: 'Anulado',
        pillClasses: 'bg-red-50 text-red-700 border-red-200',
        dotClass: 'bg-red-500',
        accentBorder: 'border-l-red-400',
        stepIndex: -1,
      };
  }
}

function getAgencyName(item: SolicitudRotuloAgencia): string {
  if (item.agencia_carrier === 'OTRA') return item.agencia_otra || 'OTRA AGENCIA';
  if (item.agencia_carrier === 'CRUZ_DEL_SUR') return 'CRUZ DEL SUR';
  if (item.agencia_carrier === 'OLVA') return 'OLVA COURIER';
  return item.agencia_carrier;
}

function getAgeNotice(item: SolicitudRotuloAgencia): { text: string; urgent: boolean } | null {
  if (item.estado === 'DESPACHADO' || item.estado === 'ANULADO') return null;
  const ageHours = (Date.now() - new Date(item.creado_en).getTime()) / 3_600_000;
  if (ageHours < 24) return null;
  const days = Math.floor(ageHours / 24);
  return {
    text: days >= 2 ? `+${days}d abierto` : '+24h abierto',
    urgent: days >= 2,
  };
}

function formatShortLimaStamp(iso?: string | null): string | null {
  if (!iso) return null;
  const parts = formatLimaDateTimeParts(iso);
  if (!parts.date) return null;
  const shortDate = parts.date.slice(0, 5); // dd/MM
  const shortTime = parts.time ? parts.time.slice(0, 5) : '';
  return shortTime ? `${shortDate} · ${shortTime}` : shortDate;
}

function CopyCodeCell({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignorar si clipboard no está disponible
    }
  };

  return (
    <div className="group flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-slate-50/90 hover:bg-emerald-50/50 border border-slate-200/90 transition-colors">
      <div className="min-w-0">
        <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500">
          {label}
        </div>
        <div className="text-sm sm:text-[15px] font-mono font-extrabold tabular-nums tracking-tight text-slate-900 truncate mt-0.5">
          {value}
        </div>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        title={`Copiar ${label}`}
        aria-label={`Copiar ${label}`}
        className={`p-1.5 rounded-md border shrink-0 cursor-pointer transition-colors ${
          copied
            ? 'bg-emerald-600 text-white border-emerald-600'
            : 'bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border-slate-200'
        }`}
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
  expanded,
  onToggleExpand,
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
  const [copiedAll, setCopiedAll] = useState(false);

  const estadoCfg = getEstadoConfig(item.estado);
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

  const agencyName = getAgencyName(item);
  const isShalom = item.agencia_carrier === 'SHALOM';
  const modalidadLabel = item.modalidad_envio === 'AEREO' ? 'Aéreo' : 'Terrestre';
  const isAir = item.modalidad_envio === 'AEREO';

  const destinoShort = isShalom
    ? [item.departamento, item.shalom_agencia_nombre].filter(Boolean).join(' · ')
    : [item.departamento, item.distrito || item.provincia].filter(Boolean).join(' · ');

  const destinoFull = isShalom
    ? [item.departamento, item.shalom_agencia_nombre, item.direccion_agencia]
        .filter(Boolean)
        .join(' · ')
    : [item.departamento, item.provincia, item.distrito, item.direccion_agencia]
        .filter(Boolean)
        .join(' · ');

  const handleCopyAllPickup = async () => {
    const lines = [
      `AMEX Courier — Datos de Recojo (${item.codigo_solicitud})`,
      `Agencia: ${agencyName} (${modalidadLabel.toUpperCase()})`,
      `Destino: ${destinoShort || destinoFull}`,
      `Destinatario: ${item.destinatario_nombre} (Doc: ${item.destinatario_dni})`,
      item.numero_orden
        ? `${isShalom ? 'Número de orden' : 'N° Guía / Orden'}: ${item.numero_orden}`
        : null,
      item.codigo_orden ? `Código de orden: ${item.codigo_orden}` : null,
      item.codigo_recojo ? `Código de recojo: ${item.codigo_recojo}` : null,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2200);
    } catch {
      // Ignorar si clipboard no está disponible
    }
  };

  const milestones = [
    {
      key: 'creado',
      label: 'Registrado',
      Icon: ClipboardList,
      timestamp: formatShortLimaStamp(item.creado_en),
      actor: isOperacionView ? item.cliente_nombre : null,
      reached: estadoCfg.stepIndex >= 0,
      current: estadoCfg.stepIndex === 0 && item.estado !== 'OBSERVADO',
    },
    {
      key: 'preparacion',
      label: 'En Preparación',
      Icon: PackageCheck,
      timestamp: formatShortLimaStamp(item.preparado_en),
      actor: isOperacionView ? item.preparado_por_nombre : null,
      reached: estadoCfg.stepIndex >= 1,
      current: estadoCfg.stepIndex === 1,
    },
    {
      key: 'embalado',
      label: 'Embalado',
      Icon: Box,
      timestamp: formatShortLimaStamp(item.embalado_en),
      actor: isOperacionView ? item.embalado_por_nombre : null,
      reached: estadoCfg.stepIndex >= 2,
      current: estadoCfg.stepIndex === 2,
    },
    {
      key: 'despachado',
      label: 'Despachado',
      Icon: isAir ? Plane : Truck,
      timestamp: formatShortLimaStamp(item.despachado_en),
      actor: isOperacionView ? item.despachado_por_nombre : null,
      reached: estadoCfg.stepIndex >= 3,
      current: estadoCfg.stepIndex === 3,
    },
  ];

  const bultosDisplay = item.bultos_reales
    ? `${item.bultos_reales} ${item.bultos_reales === 1 ? 'bulto' : 'bultos'}`
    : `${item.cajas_estimadas} est.`;

  return (
    <article
      className={`border-l-[3px] ${estadoCfg.accentBorder} transition-colors ${
        expanded ? 'bg-white' : 'bg-white hover:bg-slate-50/75'
      }`}
    >
      {/* Fila compacta del acordeón (1 sola línea limpia en escritorio, apilada ordenada en móvil) */}
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        className="w-full text-left px-4 py-3 cursor-pointer focus:outline-none focus-visible:bg-slate-100/80"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 lg:gap-3 items-center">
          {/* Col 1: Código + Fecha corta */}
          <div className="lg:col-span-2 flex items-center justify-between lg:block min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-xs font-extrabold tabular-nums tracking-tight text-slate-900">
                {item.codigo_solicitud}
              </span>
              {ageNotice && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-0.5 ${
                    ageNotice.urgent
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  <Clock className="w-2.5 h-2.5" />
                  <span>{ageNotice.text}</span>
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5 flex items-center gap-1.5">
              <span>
                {createdParts.date.slice(0, 5)} · {createdParts.time.slice(0, 5)}
              </span>
              {isOperacionView && item.importado_erp_en && (
                <span
                  className="text-[10px] font-sans font-bold text-violet-700 bg-violet-50 border border-violet-200 px-1.5 py-0 rounded"
                  title={`Importado en Módulo 8 por ${item.importado_erp_por || 'AMEX'}`}
                >
                  Mód. 8
                </span>
              )}
            </div>
          </div>

          {/* Col 2: Destinatario + Siglas + Cliente (en Operación) */}
          <div className="lg:col-span-3 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs sm:text-[13px] font-bold text-slate-900 truncate">
                {item.destinatario_nombre}
              </span>
              {item.siglas && (
                <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-mono text-[10px] font-bold shrink-0">
                  {item.siglas}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 truncate mt-0.5 flex items-center gap-2">
              {isOperacionView ? (
                <span className="inline-flex items-center gap-1 font-semibold text-slate-600 truncate">
                  <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="truncate">{item.cliente_nombre}</span>
                </span>
              ) : (
                <span className="font-mono tabular-nums">Doc: {item.destinatario_dni}</span>
              )}
              {item.referencia_cliente && (
                <span className="text-slate-400 truncate hidden sm:inline">
                  · {item.referencia_cliente}
                </span>
              )}
            </div>
          </div>

          {/* Col 3: Agencia + Modalidad + Destino */}
          <div className="lg:col-span-3 min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              {isAir ? (
                <Plane className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              ) : (
                <Truck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              )}
              <span className="truncate">{agencyName}</span>
              <span
                className={`px-1.5 py-0 rounded text-[10px] font-bold border shrink-0 ${
                  isAir
                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {modalidadLabel}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 truncate mt-0.5">
              {destinoShort || 'Sin destino'}
            </div>
          </div>

          {/* Col 4: Bultos + Evidencias */}
          <div className="lg:col-span-1 flex lg:flex-col items-center lg:items-start gap-3 lg:gap-0.5 text-[11px]">
            <span className="font-mono font-bold tabular-nums text-slate-700">{bultosDisplay}</span>
            <div className="flex items-center gap-2 text-slate-400">
              <span
                className={`inline-flex items-center gap-0.5 ${
                  embalajeFiles.length > 0 ? 'text-indigo-600 font-semibold' : ''
                }`}
                title={`${embalajeFiles.length} foto(s) de embalaje`}
              >
                <ImageIcon className="w-3 h-3" />
                <span className="font-mono tabular-nums">{embalajeFiles.length}</span>
              </span>
              <span
                className={`inline-flex items-center gap-0.5 ${
                  boletaFiles.length > 0 ? 'text-emerald-600 font-semibold' : ''
                }`}
                title={`${boletaFiles.length} boleta(s) de agencia`}
              >
                <FileText className="w-3 h-3" />
                <span className="font-mono tabular-nums">{boletaFiles.length}</span>
              </span>
            </div>
          </div>

          {/* Col 5: Estado */}
          <div className="lg:col-span-2 flex items-center justify-between lg:justify-start gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${estadoCfg.pillClasses}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${estadoCfg.dotClass}`} />
              <span>{estadoCfg.shortLabel}</span>
            </span>

            {/* Chevron en móvil */}
            <span className="lg:hidden inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
              <span>{expanded ? 'Ocultar' : 'Ver detalle'}</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                  expanded ? 'rotate-180 text-slate-700' : ''
                }`}
              />
            </span>
          </div>

          {/* Col 6: Indicador expandir en escritorio */}
          <div className="hidden lg:flex lg:col-span-1 items-center justify-end gap-1.5 text-[11px] font-semibold text-slate-500">
            <span className="text-slate-400">{expanded ? 'Cerrar' : 'Detalle'}</span>
            <span
              className={`w-6 h-6 rounded-md border flex items-center justify-center transition-colors ${
                expanded
                  ? 'bg-[#1e2229] border-[#1e2229] text-white'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  expanded ? 'rotate-180' : ''
                }`}
              />
            </span>
          </div>
        </div>
      </button>

      {/* Panel Expandido: Dossier Corporativo de Seguimiento */}
      {expanded && (
        <div className="border-t border-slate-200/80 bg-[#FAFBFD]">
          <div className="p-4 sm:p-5 space-y-4">
            {/* 1. Stepper Corporativo en 2 niveles: círculos conectados arriba, textos debajo sin cruce */}
            {item.estado !== 'ANULADO' ? (
              <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-4">
                <ol className="grid grid-cols-2 gap-y-4 gap-x-3 sm:grid-cols-4 sm:gap-0 list-none m-0 p-0">
                  {milestones.map((step, idx) => {
                    const isCompleted = step.reached && (!step.current || item.estado === 'DESPACHADO');
                    const isActive = step.current && item.estado !== 'DESPACHADO';
                    const StepIcon = step.Icon;
                    const leftDone = idx > 0 && step.reached;
                    const rightDone = idx < milestones.length - 1 && milestones[idx + 1].reached;

                    return (
                      <li key={step.key} className="flex flex-col items-center text-center min-w-0">
                        {/* Nivel superior: línea conectora centrada + círculo con ícono de etapa */}
                        <div className="w-full flex items-center justify-center relative mb-2">
                          {idx > 0 && (
                            <div
                              aria-hidden="true"
                              className={`hidden sm:block absolute left-0 right-1/2 top-1/2 -translate-y-1/2 h-[2px] ${
                                leftDone ? 'bg-emerald-500' : 'bg-slate-200'
                              }`}
                            />
                          )}
                          {idx < milestones.length - 1 && (
                            <div
                              aria-hidden="true"
                              className={`hidden sm:block absolute left-1/2 right-0 top-1/2 -translate-y-1/2 h-[2px] ${
                                rightDone ? 'bg-emerald-500' : 'bg-slate-200'
                              }`}
                            />
                          )}

                          <div
                            className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center border-2 transition-colors ${
                              isCompleted
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-[0_1px_4px_rgba(5,150,105,0.25)]'
                                : isActive
                                  ? 'bg-[#1e2229] border-[#1e2229] text-white ring-4 ring-slate-200/80'
                                  : 'bg-white border-slate-200 text-slate-400'
                            }`}
                          >
                            <StepIcon className="w-3.5 h-3.5" />
                            {isCompleted && (
                              <span
                                aria-hidden="true"
                                className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-white text-emerald-600 border border-emerald-600 flex items-center justify-center"
                              >
                                <Check className="w-2 h-2 stroke-[3]" />
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Nivel inferior: título, fecha/hora y responsable (solo en Operación AMEX) */}
                        <div className="px-1.5 min-w-0 w-full">
                          <div
                            className={`text-xs font-bold leading-tight ${
                              step.reached ? 'text-slate-900' : 'text-slate-400'
                            }`}
                          >
                            {step.label}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                            {step.timestamp || 'Pendiente'}
                          </div>
                          {isOperacionView && step.actor && step.reached && (
                            <div
                              className="text-[10.5px] font-medium text-slate-400 truncate mt-0.5"
                              title={step.actor}
                            >
                              {step.actor}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-red-50/80 border border-red-200 text-xs text-red-900 flex items-center justify-between gap-2">
                <span className="font-bold">Este aviso fue anulado y no será despachado.</span>
                {item.anulado_en && (
                  <span className="font-mono text-[11px] text-red-700">
                    {formatShortLimaStamp(item.anulado_en)}
                  </span>
                )}
              </div>
            )}

            {/* Alerta destacada si está OBSERVADO */}
            {item.estado === 'OBSERVADO' && item.motivo_observacion && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <strong className="block text-amber-900">
                    Observado por {item.observado_por_nombre || 'AMEX Courier'} — requiere tu corrección:
                  </strong>
                  <p className="m-0 mt-0.5 text-amber-900/90 leading-relaxed">{item.motivo_observacion}</p>
                </div>
              </div>
            )}

            {/* 2. Bloque Principal en 2 Columnas: Izquierda (Datos + Ticket Recojo) / Derecha (Evidencias) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Columna Izquierda (7/12) */}
              <div className="lg:col-span-7 space-y-3.5 min-w-0">
                {/* Ficha de Envío y Destinatario */}
                <div className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-500">
                      Detalle del destinatario y destino
                    </span>
                    {item.referencia_cliente && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
                        Pedido: {item.referencia_cliente}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="min-w-0">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
                        <User className="w-3 h-3" />
                        Destinatario
                      </span>
                      <div className="font-bold text-slate-900 mt-0.5 break-words">
                        {item.destinatario_nombre}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                        Doc: {item.destinatario_dni}
                      </div>
                    </div>

                    <div>
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
                        <Phone className="w-3 h-3" />
                        Celular
                      </span>
                      <div className="font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                        {item.destinatario_celular}
                      </div>
                      {item.siglas && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Siglas: <strong className="font-mono text-slate-800">{item.siglas}</strong>
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
                        <Box className="w-3 h-3" />
                        Bultos / Cajas
                      </span>
                      <div className="font-bold text-slate-900 mt-0.5">
                        {item.bultos_reales ? (
                          <span>
                            {item.bultos_reales} embalado(s){' '}
                            <span className="text-[11px] font-normal text-slate-400">
                              (est. {item.cajas_estimadas})
                            </span>
                          </span>
                        ) : (
                          <span>{item.cajas_estimadas} estimado(s)</span>
                        )}
                      </div>
                      {isOperacionView && (
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                          Cliente: <strong className="text-slate-700">{item.cliente_nombre}</strong>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex items-start gap-2 text-xs text-slate-700">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0 leading-relaxed">
                      <span className="font-bold text-slate-900">{agencyName}</span>
                      <span className="text-slate-500"> ({modalidadLabel.toUpperCase()})</span>
                      <span className="text-slate-400"> · </span>
                      <span>{destinoFull}</span>
                    </div>
                  </div>

                  {item.observaciones_cliente && (
                    <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                      <span className="font-bold text-slate-800">Indicaciones del cliente: </span>
                      {item.observaciones_cliente}
                    </div>
                  )}
                </div>

                {/* Ticket Oficial de Recojo (solo cuando está DESPACHADO) */}
                {item.estado === 'DESPACHADO' && (
                  <div className="bg-white rounded-xl border border-emerald-200/90 overflow-hidden shadow-[0_1px_3px_rgba(5,150,105,0.06)]">
                    <div className="h-1 bg-emerald-600" />
                    <div className="p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="text-xs font-extrabold text-slate-900">
                            Datos oficiales para recojo en agencia
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleCopyAllPickup}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                              copiedAll
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {copiedAll ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedAll ? 'Copiado' : 'Copiar todo'}</span>
                          </button>

                          {isShalom && (
                            <a
                              href="https://rastrea.shalom.pe/"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-md text-[11px] font-bold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1 transition-colors"
                            >
                              <span>Rastrear en Shalom</span>
                              <ExternalLink className="w-3 h-3 text-slate-400" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div
                        className={`grid grid-cols-1 ${
                          isShalom || item.codigo_orden ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                        } gap-2.5`}
                      >
                        {item.numero_orden && (
                          <CopyCodeCell
                            label={isShalom ? 'Número de orden' : 'N° Guía / Orden'}
                            value={item.numero_orden}
                          />
                        )}
                        {item.codigo_orden && (
                          <CopyCodeCell label="Código de orden" value={item.codigo_orden} />
                        )}
                        {item.codigo_recojo && (
                          <CopyCodeCell label="Código de recojo" value={item.codigo_recojo} />
                        )}
                      </div>

                      {item.notas_despacho && (
                        <div className="text-xs text-slate-600 pt-1">
                          <strong className="text-slate-800">Nota de despacho:</strong> {item.notas_despacho}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Columna Derecha (5/12): Evidencias Unificadas sin espacios vacíos */}
              <div className="lg:col-span-5 min-w-0">
                <div className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-500">
                      Evidencias y comprobantes
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      {embalajeFiles.length + boletaFiles.length} archivo(s)
                    </span>
                  </div>

                  {embalajeFiles.length === 0 && boletaFiles.length === 0 ? (
                    <div className="py-5 px-3 rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-center">
                      <p className="text-xs font-semibold text-slate-600 m-0">
                        Sin archivos cargados aún
                      </p>
                      <p className="text-[11px] text-slate-400 m-0 mt-1">
                        Aquí aparecerán las fotos del embalaje y la boleta oficial cuando AMEX procese este envío.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {/* Fotos de Embalaje */}
                      {embalajeFiles.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                              <Box className="w-3.5 h-3.5 text-indigo-600" />
                              Fotos de embalaje ({embalajeFiles.length})
                            </span>
                            {item.bultos_reales && (
                              <span className="text-[11px] font-mono font-semibold text-indigo-700">
                                {item.bultos_reales} bulto(s)
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {embalajeFiles.map((ev) => (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => onPreviewImage(ev)}
                                className="group relative w-20 h-20 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 hover:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer transition-all"
                                title={`Ver ${ev.nombre_archivo}`}
                              >
                                {ev.view_url && (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={ev.view_url}
                                    alt={ev.nombre_archivo}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                  />
                                )}
                              </button>
                            ))}
                          </div>

                          {item.notas_embalaje && (
                            <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200/70 rounded-md px-2.5 py-1.5 m-0">
                              <strong className="text-slate-700">Nota de embalaje:</strong>{' '}
                              {item.notas_embalaje}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Boleta de Agencia */}
                      {boletaFiles.length > 0 && (
                        <div
                          className={`space-y-2 ${
                            embalajeFiles.length > 0 ? 'pt-3 border-t border-slate-100' : ''
                          }`}
                        >
                          <div className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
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
                                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 transition-colors"
                                >
                                  <FileText className="w-4 h-4 text-red-600 shrink-0" />
                                  <span className="max-w-[180px] truncate">{ev.nombre_archivo}</span>
                                  <ExternalLink className="w-3 h-3 text-emerald-700 shrink-0" />
                                </a>
                              ) : (
                                <button
                                  key={ev.id}
                                  type="button"
                                  onClick={() => onPreviewImage(ev)}
                                  className="group relative w-20 h-20 rounded-lg overflow-hidden border border-emerald-200 bg-emerald-50/40 hover:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer transition-all"
                                  title={`Ver ${ev.nombre_archivo}`}
                                >
                                  {ev.view_url && (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      src={ev.view_url}
                                      alt={ev.nombre_archivo}
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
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
                </div>
              </div>
            </div>
          </div>

          {/* 3. Barra de Acciones inferior */}
          <div className="px-4 sm:px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            {!isOperacionView ? (
              <>
                <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  {!canClientEdit && item.estado !== 'ANULADO' && (
                    <>
                      <span className="inline-flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          <strong className="text-slate-700">
                            Solo lectura (AMEX ya tomó este pedido).
                          </strong>{' '}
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
                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => onDuplicate(item)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Duplicar</span>
                  </button>

                  {canClientEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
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
                        className="px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-bold text-red-700 inline-flex items-center gap-1.5 cursor-pointer"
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
                  {item.estado === 'EN_PREPARACION' &&
                    !canPack &&
                    'Disponible en Módulo 8 · esperando embalaje'}
                  {item.estado === 'EMBALADO' && !canDispatch && 'Embalado · esperando carga de boleta'}
                  {item.estado === 'DESPACHADO' &&
                    item.importado_erp_por &&
                    `Módulo 8: importado por ${item.importado_erp_por}`}
                </div>

                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  {item.estado === 'PENDIENTE' && canPrep && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenObserve(item)}
                        className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-xs font-bold text-amber-800 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Observar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPassToPrep(item)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#1e2229] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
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
                      className="px-3.5 py-1.5 rounded-lg bg-[#1e2229] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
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
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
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
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reabrir (Superadmin)</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
