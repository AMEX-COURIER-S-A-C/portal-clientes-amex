'use client';

import React, { useState } from 'react';
import { Plane, Truck } from 'lucide-react';
import peruUbigeoRaw from '@/lib/data/peruUbigeo.json';
import type { AgenciaCarrier, ModalidadEnvio } from '@/lib/rotulos/types';
import { ShalomAgencySelector, type SelectedShalomAgency } from './ShalomAgencySelector';

const PERU_UBIGEO = peruUbigeoRaw as Record<string, Record<string, string[]>>;
const PERU_DEPARTMENTS = Object.keys(PERU_UBIGEO);

export interface NationalAgencySelection {
  carrier: AgenciaCarrier | null;
  customCarrierName?: string;
  shalomAgency?: SelectedShalomAgency | null;
  serviceMode?: ModalidadEnvio | null;
  department?: string;
  province?: string;
  district?: string;
  branchDestination?: string;
}

export const INITIAL_NATIONAL_AGENCY_SELECTION: NationalAgencySelection = {
  carrier: null,
  customCarrierName: '',
  shalomAgency: null,
  serviceMode: null,
  department: '',
  province: '',
  district: '',
  branchDestination: '',
};

const CARRIER_OPTIONS: ReadonlyArray<{
  id: AgenciaCarrier;
  label: string;
}> = [
  { id: 'SHALOM', label: 'Shalom' },
  { id: 'OLVA', label: 'Olva Courier' },
  { id: 'MARVISUR', label: 'Marvisur' },
  { id: 'FLORES', label: 'Flores' },
  { id: 'CRUZ_DEL_SUR', label: 'Cruz del Sur' },
  { id: 'OTRA', label: 'Otra agencia' },
];

export function getNationalCarrierDisplayName(sel: NationalAgencySelection): string {
  switch (sel.carrier) {
    case 'SHALOM':
      return 'Shalom';
    case 'OLVA':
      return 'Olva Courier';
    case 'MARVISUR':
      return 'Marvisur';
    case 'FLORES':
      return 'Flores';
    case 'CRUZ_DEL_SUR':
      return 'Cruz del Sur';
    case 'OTRA':
      return sel.customCarrierName?.trim() || 'Otra agencia';
    case null:
      return '';
  }
}

interface NationalAgencySelectorProps {
  value: NationalAgencySelection;
  onChange: (next: NationalAgencySelection) => void;
}

export function NationalAgencySelector({ value, onChange }: NationalAgencySelectorProps) {
  const [shalomCount, setShalomCount] = useState<number>(0);

  const selectedDep = value.department || '';
  const selectedProv = value.province || '';
  const selectedDist = value.district || '';

  const availableProvinces =
    selectedDep && PERU_UBIGEO[selectedDep] ? Object.keys(PERU_UBIGEO[selectedDep]) : [];
  const availableDistricts =
    selectedDep && selectedProv && PERU_UBIGEO[selectedDep]?.[selectedProv]
      ? PERU_UBIGEO[selectedDep][selectedProv]
      : [];

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <span className="block text-xs font-bold text-slate-900">
          Elige la empresa de envío o agencia *
        </span>
        <div className="flex flex-wrap gap-1.5">
          {CARRIER_OPTIONS.map((opt) => {
            const active = value.carrier === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (opt.id === value.carrier) {
                    onChange({ ...INITIAL_NATIONAL_AGENCY_SELECTION });
                    return;
                  }
                  const switchingBetweenShalomAndOther =
                    opt.id === 'SHALOM' || value.carrier === 'SHALOM';
                  onChange({
                    ...value,
                    carrier: opt.id,
                    ...(switchingBetweenShalomAndOther
                      ? {
                          shalomAgency: null,
                          serviceMode: null,
                          department: '',
                          province: '',
                          district: '',
                          branchDestination: '',
                        }
                      : {}),
                  });
                }}
                className={`min-h-[34px] px-3 py-1.5 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1e2229] text-white border-[#1e2229]'
                    : 'bg-white text-slate-600 border-slate-300 hover:border-slate-500 hover:text-slate-900'
                }`}
              >
                <span>{opt.label}</span>
                {opt.id === 'SHALOM' && shalomCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full font-mono text-[9px] leading-none ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {shalomCount} agencias
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {!value.carrier ? (
        <div className="p-3.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 text-xs text-slate-600">
          Selecciona una empresa de envío (Shalom, Olva Courier, Marvisur, Flores, Cruz del Sur u Otra agencia) para elegir la agencia o destino.
        </div>
      ) : value.carrier === 'SHALOM' ? (
        <ShalomAgencySelector
          selected={value.shalomAgency ?? null}
          onCatalogCountLoaded={setShalomCount}
          onSelect={(ag) =>
            onChange({
              ...value,
              shalomAgency: ag,
              serviceMode: ag?.serviceMode ?? null,
              department: ag?.department || '',
              province: ag?.province || '',
              district: ag?.district || '',
              branchDestination: ag?.address || '',
            })
          }
        />
      ) : (
        <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3">
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
            Despacho desde Lima por <strong className="text-slate-900">{getNationalCarrierDisplayName(value)}</strong>{' '}
            (flete nacional pago en destino, sujeto a cobertura de la agencia).
          </div>

          {value.carrier === 'OTRA' && (
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Nombre de la empresa de transporte / agencia
              </label>
              <input
                type="text"
                value={value.customCarrierName || ''}
                onChange={(e) =>
                  onChange({
                    ...value,
                    customCarrierName: e.target.value.toUpperCase(),
                  })
                }
                placeholder="Ej. MOVIL BUS CARGO, CIVA, EMTRAFESA..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white text-xs text-slate-900"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">Departamento</label>
              <select
                required
                aria-label="Departamento de agencia de destino"
                value={selectedDep}
                onChange={(e) =>
                  onChange({
                    ...value,
                    department: e.target.value,
                    province: '',
                    district: '',
                  })
                }
                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 cursor-pointer"
              >
                <option value="">Selecciona...</option>
                {PERU_DEPARTMENTS.map((dep) => (
                  <option key={dep} value={dep}>
                    {dep}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                className={`block text-xs font-semibold mb-1 ${
                  selectedDep ? 'text-slate-800' : 'text-slate-400'
                }`}
              >
                Provincia
              </label>
              <select
                required
                disabled={!selectedDep}
                aria-label="Provincia de agencia de destino"
                value={selectedProv}
                onChange={(e) =>
                  onChange({
                    ...value,
                    province: e.target.value,
                    district: '',
                  })
                }
                className={`w-full px-2.5 py-2 rounded-lg text-xs border ${
                  !selectedDep
                    ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-slate-50 border-slate-300 text-slate-900 cursor-pointer'
                }`}
              >
                <option value="">{selectedDep ? 'Selecciona...' : 'Elige departamento'}</option>
                {availableProvinces.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                className={`block text-xs font-semibold mb-1 ${
                  selectedDep && selectedProv ? 'text-slate-800' : 'text-slate-400'
                }`}
              >
                Distrito
              </label>
              <select
                required
                disabled={!selectedDep || !selectedProv}
                aria-label="Distrito de agencia de destino"
                value={selectedDist}
                onChange={(e) =>
                  onChange({
                    ...value,
                    district: e.target.value,
                  })
                }
                className={`w-full px-2.5 py-2 rounded-lg text-xs border ${
                  !selectedDep || !selectedProv
                    ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-slate-50 border-slate-300 text-slate-900 cursor-pointer'
                }`}
              >
                <option value="">{selectedDep && selectedProv ? 'Selecciona...' : 'Elige provincia'}</option>
                {availableDistricts.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-800">
                Sede o dirección de la agencia de destino
              </label>
              <span className="text-[11px] font-mono text-slate-400">
                {(value.branchDestination || '').length}/220
              </span>
            </div>
            <input
              type="text"
              required
              maxLength={220}
              value={value.branchDestination || ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  branchDestination: e.target.value.toUpperCase(),
                })
              }
              placeholder={
                value.carrier === 'OLVA'
                  ? 'EJ. OFICINA AV. EJÉRCITO 420 / TERMINAL TERRESTRE'
                  : 'EJ. TERMINAL TERRESTRE / AGENCIA AV. AMÉRICA SUR'
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white text-xs text-slate-900"
            />
          </div>

          {/* Modalidad de envío obligatoria (Terrestre o Aéreo) */}
          <div className="pt-2 border-t border-slate-200/80 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                Modalidad de envío *
              </span>
              {value.serviceMode ? (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                    value.serviceMode === 'AEREO'
                      ? 'bg-sky-50 text-sky-800 border-sky-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}
                >
                  ✓ Elegido: {value.serviceMode === 'AEREO' ? 'Aéreo' : 'Terrestre'}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  Obligatorio — elige una opción
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                aria-pressed={value.serviceMode === 'TERRESTRE'}
                onClick={() => onChange({ ...value, serviceMode: 'TERRESTRE' })}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  value.serviceMode === 'TERRESTRE'
                    ? 'bg-[#1e2229] text-white border-[#1e2229] shadow-xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-900 border-slate-300'
                }`}
              >
                <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 shrink-0" />
                  <span>Terrestre</span>
                </span>
                <span
                  className={`text-[10px] block mt-0.5 ${
                    value.serviceMode === 'TERRESTRE' ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  Estándar · Tarifa más económica
                </span>
              </button>

              <button
                type="button"
                aria-pressed={value.serviceMode === 'AEREO'}
                onClick={() => onChange({ ...value, serviceMode: 'AEREO' })}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  value.serviceMode === 'AEREO'
                    ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                    : 'bg-slate-50 hover:bg-sky-50 text-slate-900 border-slate-300'
                }`}
              >
                <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                  <Plane className="w-3.5 h-3.5 shrink-0" />
                  <span>Aéreo</span>
                </span>
                <span
                  className={`text-[10px] block mt-0.5 ${
                    value.serviceMode === 'AEREO' ? 'text-sky-100' : 'text-slate-500'
                  }`}
                >
                  Más rápido · Vía aérea
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
