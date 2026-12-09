'use client';

import React, { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import NativeModalDialog from '@/components/ui/NativeModalDialog';
import { authFetch } from '@/lib/portal/authFetch';
import type { SolicitudRotuloAgencia } from '@/lib/rotulos/types';
import {
  INITIAL_NATIONAL_AGENCY_SELECTION,
  NationalAgencySelector,
  type NationalAgencySelection,
} from './NationalAgencySelector';

export interface ClienteOption {
  id: string;
  nombre_completo: string;
  email: string;
}

interface RotuloSolicitudFormModalProps {
  open: boolean;
  mode: 'create' | 'edit' | 'duplicate';
  initialItem?: SolicitudRotuloAgencia | null;
  canSelectCliente?: boolean;
  clientes?: ClienteOption[];
  onClose: () => void;
  onSaved: (item: SolicitudRotuloAgencia, message: string) => void;
}

function buildAgencySelectionFromItem(item?: SolicitudRotuloAgencia | null): NationalAgencySelection {
  if (!item) return INITIAL_NATIONAL_AGENCY_SELECTION;
  if (item.agencia_carrier === 'SHALOM') {
    return {
      carrier: 'SHALOM',
      customCarrierName: '',
      serviceMode: item.modalidad_envio || 'TERRESTRE',
      department: item.departamento || '',
      province: item.provincia || '',
      district: item.distrito || '',
      branchDestination: item.direccion_agencia || '',
      shalomAgency: item.shalom_agencia_nombre
        ? {
            terId: item.shalom_ter_id || 0,
            name: item.shalom_agencia_nombre,
            department: item.departamento || '',
            province: item.provincia || '',
            district: item.distrito || '',
            address: item.direccion_agencia || '',
            groundService: true,
            airService: item.modalidad_envio === 'AEREO',
            serviceMode: item.modalidad_envio || 'TERRESTRE',
          }
        : null,
    };
  }
  return {
    carrier: item.agencia_carrier,
    customCarrierName: item.agencia_otra || '',
    shalomAgency: null,
    serviceMode: item.modalidad_envio || null,
    department: item.departamento || '',
    province: item.provincia || '',
    district: item.distrito || '',
    branchDestination: item.direccion_agencia || '',
  };
}

export default function RotuloSolicitudFormModal({
  open,
  mode,
  initialItem,
  canSelectCliente = false,
  clientes = [],
  onClose,
  onSaved,
}: RotuloSolicitudFormModalProps) {
  const [clienteId, setClienteId] = useState('');
  const [agency, setAgency] = useState<NationalAgencySelection>(INITIAL_NATIONAL_AGENCY_SELECTION);
  const [nombre, setNombre] = useState('');
  const [dni, setDni] = useState('');
  const [celular, setCelular] = useState('');
  const [siglas, setSiglas] = useState('');
  const [cajasEstimadas, setCajasEstimadas] = useState('1');
  const [referencia, setReferencia] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialItem && (mode === 'edit' || mode === 'duplicate')) {
      setClienteId(initialItem.cliente_id || '');
      setAgency(buildAgencySelectionFromItem(initialItem));
      setNombre(initialItem.destinatario_nombre || '');
      setDni(initialItem.destinatario_dni || '');
      setCelular(initialItem.destinatario_celular || '');
      setSiglas(initialItem.siglas || '');
      setCajasEstimadas(String(initialItem.cajas_estimadas || 1));
      setReferencia(mode === 'duplicate' ? '' : initialItem.referencia_cliente || '');
      setObservaciones(initialItem.observaciones_cliente || '');
    } else {
      setClienteId(clientes[0]?.id || '');
      setAgency(INITIAL_NATIONAL_AGENCY_SELECTION);
      setNombre('');
      setDni('');
      setCelular('');
      setSiglas('');
      setCajasEstimadas('1');
      setReferencia('');
      setObservaciones('');
    }
  }, [open, mode, initialItem, clientes]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    if (!agency.carrier) {
      setError('Elige una empresa de envío o agencia de destino antes de guardar.');
      return;
    }
    if (agency.carrier === 'SHALOM' && !agency.shalomAgency) {
      setError('Selecciona la agencia Shalom de destino para completar el aviso.');
      return;
    }

    const effectiveModalidad =
      agency.carrier === 'SHALOM'
        ? agency.shalomAgency?.serviceMode || agency.serviceMode || null
        : agency.serviceMode || null;

    if (effectiveModalidad !== 'TERRESTRE' && effectiveModalidad !== 'AEREO') {
      setError('Selecciona la modalidad de envío obligatoria (Terrestre o Aéreo).');
      return;
    }

    const payload: Record<string, unknown> = {
      agencia_carrier: agency.carrier,
      agencia_otra: agency.carrier === 'OTRA' ? agency.customCarrierName || '' : null,
      shalom_ter_id: agency.carrier === 'SHALOM' ? agency.shalomAgency?.terId || null : null,
      shalom_agencia_nombre: agency.carrier === 'SHALOM' ? agency.shalomAgency?.name || '' : null,
      modalidad_envio: effectiveModalidad,
      departamento: agency.department || '',
      provincia: agency.province || '',
      distrito: agency.district || '',
      direccion_agencia: agency.branchDestination || '',
      destinatario_nombre: nombre,
      destinatario_dni: dni,
      destinatario_celular: celular,
      siglas: siglas || null,
      cajas_estimadas: Number(cajasEstimadas) || 1,
      referencia_cliente: referencia || null,
      observaciones_cliente: observaciones || null,
    };

    if (canSelectCliente && mode !== 'edit') {
      payload.cliente_id = clienteId;
    }

    setSaving(true);
    try {
      const isEdit = mode === 'edit' && initialItem?.id;
      const res = await authFetch(
        isEdit ? `/api/rotulos-boletas/${initialItem.id}` : '/api/rotulos-boletas',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok || !json?.item) {
        throw new Error(json?.error || 'No se pudo guardar el aviso de agencia.');
      }
      onSaved(json.item, json.mensaje || 'Aviso guardado correctamente.');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar aviso.');
    } finally {
      setSaving(false);
    }
  };

  const docLen = dni.trim().length;
  const isDocValid = docLen === 8 || docLen === 11 || (docLen >= 9 && docLen <= 12);
  const celClean = celular.replace(/\D/g, '');
  const isCelValid = /^9\d{8}$/.test(celClean);

  const modalTitle =
    mode === 'edit'
      ? `Editar aviso ${initialItem?.codigo_solicitud || ''}`
      : mode === 'duplicate'
        ? `Nuevo aviso (copia de ${initialItem?.codigo_solicitud || ''})`
        : 'Nuevo aviso de despacho a agencia';

  return (
    <NativeModalDialog
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      ariaLabelledBy="rotulo-form-modal-title"
      preventClose={saving}
      maxWidth="1080px"
      borderRadius="14px"
      panelStyle={{ display: 'flex', flexDirection: 'column', maxHeight: '92dvh' }}
    >
      <div className="bg-[#1e2229] text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
        <div>
          <h3 id="rotulo-form-modal-title" className="text-sm sm:text-base font-extrabold m-0">
            {modalTitle}
          </h3>
          <p className="text-[11px] text-slate-300 m-0 mt-0.5">
            El aviso queda en estado <strong>Pendiente</strong> (editable mientras AMEX no lo pase a preparación).
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="Cerrar formulario"
          className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {mode === 'edit' && initialItem?.estado === 'PENDIENTE' && initialItem.motivo_observacion && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block">Nota de AMEX Courier (corrige y guarda los cambios):</strong>
                <span>{initialItem.motivo_observacion}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* Columna izquierda: Cliente (si aplica) + Datos del Destinatario y Envío */}
            <div className="space-y-3 min-w-0">
              {canSelectCliente && mode !== 'edit' && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">Cliente del Portal</label>
                  <select
                    required
                    value={clienteId}
                    onChange={(e) => setClienteId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs text-slate-900"
                  >
                    <option value="">Selecciona un cliente...</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre_completo} ({c.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                <span className="block text-xs font-bold text-slate-900">Datos del Destinatario y Envío</span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Nombres y apellidos completos del destinatario *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value.toUpperCase())}
                      placeholder="EJ. MARÍA FERNANDA TORRES QUISPE"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 font-semibold"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-800">DNI / RUC / CE *</label>
                      <span
                        className={`text-[10.5px] font-bold ${
                          docLen === 0 ? 'text-slate-400' : isDocValid ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {docLen === 8
                          ? '✓ DNI (8)'
                          : docLen === 11
                            ? '✓ RUC (11)'
                            : docLen > 0
                              ? `${docLen} caracteres`
                              : '8 u 11 dígitos'}
                      </span>
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={15}
                      value={dni}
                      onChange={(e) => setDni(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="74829104"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-800">Celular (Perú) *</label>
                      <span
                        className={`text-[10.5px] font-bold ${
                          celClean.length === 0
                            ? 'text-slate-400'
                            : isCelValid
                              ? 'text-emerald-600'
                              : 'text-amber-600'
                        }`}
                      >
                        {isCelValid ? '✓ 9 dígitos' : `${celClean.length}/9 dígitos`}
                      </span>
                    </div>
                    <input
                      type="tel"
                      required
                      maxLength={9}
                      value={celular}
                      onChange={(e) => setCelular(e.target.value.replace(/\D/g, '').slice(0, 9))}
                      placeholder="987654321"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Siglas para el rótulo (opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={24}
                      value={siglas}
                      onChange={(e) => setSiglas(e.target.value.toUpperCase())}
                      placeholder="EJ. CE150, YA-12"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Cantidad estimada de cajas/bultos *
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={500}
                      value={cajasEstimadas}
                      onChange={(e) => setCajasEstimadas(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Nombre o número de tu pedido (opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={referencia}
                      onChange={(e) => setReferencia(e.target.value)}
                      placeholder="Ej. Pedido #458 - Zapatillas Nike / Venta Rosa"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                    />
                    <p className="text-[10.5px] text-slate-500 m-0 mt-1">
                      Solo para que ubiques e identifiques rápido este envío si mandas varios en el mismo día.
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Indicaciones para almacén y embalaje (opcional)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={300}
                      value={observaciones}
                      onChange={(e) => setObservaciones(e.target.value)}
                      placeholder="Ej. Frágil (perfumes), consolidar 3 cajas en 1 bulto grande, poner film negro..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                    />
                    <p className="text-[10.5px] text-slate-500 m-0 mt-1">
                      Instrucciones físicas de cómo quieres que AMEX embale, junte o proteja tu mercadería.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Columna derecha: Empresa de envío y agencia de destino */}
            <div className="min-w-0 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <NationalAgencySelector value={agency} onChange={setAgency} />
            </div>
          </div>
        </div>

        {/* Pie fijo siempre visible */}
        <div className="shrink-0 px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-[200px]">
            {error && (
              <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 ml-auto">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#ff5722] hover:bg-[#e64a19] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {saving
                ? 'Guardando...'
                : mode === 'edit'
                  ? initialItem?.estado === 'PENDIENTE' && initialItem.motivo_observacion
                    ? 'Corregir y guardar'
                    : 'Guardar cambios'
                  : 'Crear aviso pendiente'}
            </button>
          </div>
        </div>
      </form>
    </NativeModalDialog>
  );
}
