'use client';

import React, { useMemo } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, Search, X } from 'lucide-react';
import {
  canShiftLimaDateRangeForward,
  formatLimaDateForInput,
  getMatchingLimaMonthValue,
  getRecentLimaMonthOptions,
  normalizeLimaDateRange,
  shiftLimaDateRange,
} from '@/lib/portal/limaTime';
import type {
  RotuloFechaTipo,
  RotuloSortMode,
  RotuloVistaMode,
} from '@/lib/rotulos/types';
import type { ClienteOption } from './RotuloSolicitudFormModal';

const DATE_PRESETS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'today', label: 'Hoy' },
  { id: 'yesterday', label: 'Ayer' },
  { id: 'thisWeek', label: 'Esta semana' },
  { id: '7days', label: 'Últimos 7 días' },
  { id: 'thisMonth', label: 'Este mes' },
  { id: 'lastMonth', label: 'Mes anterior' },
  { id: 'thisYear', label: 'Este año' },
  { id: 'all', label: 'Todo el historial' },
];

interface RotuloFiltersBarProps {
  vista: RotuloVistaMode;
  setVista: (v: RotuloVistaMode) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  estado: string;
  setEstado: (e: string) => void;
  agencia: string;
  setAgencia: (a: string) => void;
  modalidad: string;
  setModalidad: (m: string) => void;
  rezagadosOnly: boolean;
  setRezagadosOnly: (v: boolean) => void;
  sortBy: RotuloSortMode;
  setSortBy: (s: RotuloSortMode) => void;
  fechaTipo: RotuloFechaTipo;
  setFechaTipo: (t: RotuloFechaTipo) => void;
  datePreset: string;
  setDatePreset: (p: string) => void;
  fechaDesde: string;
  setFechaDesde: (d: string) => void;
  fechaHasta: string;
  setFechaHasta: (d: string) => void;
  applyDatePreset: (preset: string) => void;
  isOperacionView: boolean;
  clientes: ClienteOption[];
  selectedClienteId: string;
  setSelectedClienteId: (id: string) => void;
  rezagadosCount: number;
  onResetPage: () => void;
}

export default function RotuloFiltersBar({
  vista,
  setVista,
  searchQuery,
  setSearchQuery,
  estado,
  setEstado,
  agencia,
  setAgencia,
  modalidad,
  setModalidad,
  rezagadosOnly,
  setRezagadosOnly,
  sortBy,
  setSortBy,
  fechaTipo,
  setFechaTipo,
  datePreset,
  setDatePreset,
  fechaDesde,
  setFechaDesde,
  fechaHasta,
  setFechaHasta,
  applyDatePreset,
  isOperacionView,
  clientes,
  selectedClienteId,
  setSelectedClienteId,
  rezagadosCount,
  onResetPage,
}: RotuloFiltersBarProps) {
  const todayLima = formatLimaDateForInput(new Date());
  const monthOptions = useMemo(() => getRecentLimaMonthOptions(24), []);
  const activeMonthValue = useMemo(
    () => getMatchingLimaMonthValue(fechaDesde, fechaHasta),
    [fechaDesde, fechaHasta]
  );
  const canShiftForward = useMemo(
    () => (fechaDesde || fechaHasta ? canShiftLimaDateRangeForward(fechaDesde, fechaHasta) : false),
    [fechaDesde, fechaHasta]
  );

  const handleManualDate = (nextDesde: string, nextHasta: string) => {
    const norm = normalizeLimaDateRange(nextDesde, nextHasta);
    setFechaDesde(norm.desde);
    setFechaHasta(norm.hasta);
    setDatePreset(norm.desde || norm.hasta ? 'custom' : 'all');
    onResetPage();
  };

  const handleShift = (dir: -1 | 1) => {
    const shifted = shiftLimaDateRange(fechaDesde, fechaHasta, dir);
    if (!shifted) return;
    setFechaDesde(shifted.desde);
    setFechaHasta(shifted.hasta);
    setDatePreset(shifted.preset);
    onResetPage();
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 p-3.5 sm:p-4 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {/* Fila 1: Selector Bandeja Activos+Hoy vs Historial + Búsqueda + Rezagados */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200/90">
          <button
            type="button"
            onClick={() => {
              setVista('bandeja');
              onResetPage();
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
              vista === 'bandeja'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Activos + Hoy
          </button>
          <button
            type="button"
            onClick={() => {
              setVista('historial');
              if (!fechaDesde && !fechaHasta) {
                applyDatePreset('thisMonth');
              }
              onResetPage();
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
              vista === 'historial'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Historial (Día / Mes / Año)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px] justify-end">
          <button
            type="button"
            onClick={() => {
              setRezagadosOnly(!rezagadosOnly);
              onResetPage();
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              rezagadosOnly
                ? 'bg-amber-600 text-white border-amber-600'
                : rezagadosCount > 0
                  ? 'bg-amber-50/80 text-amber-900 border-amber-200 hover:bg-amber-100/80'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
            }`}
            title="Filtrar avisos abiertos de días anteriores (+24 horas sin despachar)"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Rezagados (+24h)</span>
            {rezagadosCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold leading-none ${
                  rezagadosOnly ? 'bg-white/25 text-white' : 'bg-amber-200/80 text-amber-950'
                }`}
              >
                {rezagadosCount}
              </span>
            )}
          </button>

          <div className="relative flex-1 max-w-md min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                onResetPage();
              }}
              placeholder="Buscar código ROT, destinatario, DNI, orden o código de recojo..."
              className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 focus:outline-none text-xs text-slate-900 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  onResetPage();
                }}
                aria-label="Limpiar búsqueda"
                className="text-slate-400 hover:text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Fila 2: Filtros por faceta */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${isOperacionView ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-2.5`}>
        {isOperacionView && (
          <div>
            <label className="block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-500 mb-1">
              Cliente
            </label>
            <select
              value={selectedClienteId}
              onChange={(e) => {
                setSelectedClienteId(e.target.value);
                onResetPage();
              }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-slate-400 focus:outline-none text-xs text-slate-900"
            >
              <option value="">Todos los clientes</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre_completo}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-500 mb-1">
            Estado
          </label>
          <select
            value={estado}
            onChange={(e) => {
              setEstado(e.target.value);
              onResetPage();
            }}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-slate-400 focus:outline-none text-xs text-slate-900"
          >
            <option value="TODOS">Todos</option>
            <option value="ABIERTOS">Solo abiertos (sin despachar)</option>
            <option value="PENDIENTE">Pendiente de revisión</option>
            <option value="OBSERVADO">Observado (corrección)</option>
            <option value="EN_PREPARACION">En Preparación</option>
            <option value="EMBALADO">Embalado en AMEX</option>
            <option value="DESPACHADO">Despachado (con boleta)</option>
            <option value="ANULADO">Anulados</option>
          </select>
        </div>

        <div>
          <label className="block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-500 mb-1">
            Agencia
          </label>
          <select
            value={agencia}
            onChange={(e) => {
              setAgencia(e.target.value);
              onResetPage();
            }}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-slate-400 focus:outline-none text-xs text-slate-900"
          >
            <option value="TODAS">Todas las agencias</option>
            <option value="SHALOM">Shalom</option>
            <option value="OLVA">Olva Courier</option>
            <option value="MARVISUR">Marvisur</option>
            <option value="FLORES">Flores</option>
            <option value="CRUZ_DEL_SUR">Cruz del Sur</option>
            <option value="OTRA">Otras</option>
          </select>
        </div>

        <div>
          <label className="block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-500 mb-1">
            Modalidad de envío
          </label>
          <select
            value={modalidad}
            onChange={(e) => {
              setModalidad(e.target.value);
              onResetPage();
            }}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-slate-400 focus:outline-none text-xs text-slate-900"
          >
            <option value="TODAS">Todas</option>
            <option value="TERRESTRE">Terrestre</option>
            <option value="AEREO">Aéreo</option>
          </select>
        </div>

        <div>
          <label className="block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-500 mb-1">
            Orden
          </label>
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as RotuloSortMode);
              onResetPage();
            }}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-slate-400 focus:outline-none text-xs text-slate-900"
          >
            <option value="recientes">Más recientes primero</option>
            <option value="antiguos">Más antiguos primero (FIFO)</option>
            <option value="urgencia">Por urgencia / estado</option>
          </select>
        </div>
      </div>

      {/* Fila 3 (solo en Historial): Controles completos de Día / Mes / Año en hora Lima */}
      {vista === 'historial' && (
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {DATE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  applyDatePreset(p.id);
                  onResetPage();
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                  datePreset === p.id
                    ? 'bg-[#1e2229] text-white border-[#1e2229]'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
            <div>
              <label className="block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-500 mb-1">
                Consultar por fecha de
              </label>
              <select
                value={fechaTipo}
                onChange={(e) => {
                  setFechaTipo(e.target.value as RotuloFechaTipo);
                  onResetPage();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-slate-400 focus:outline-none text-xs text-slate-900"
              >
                <option value="creado_en">Creación del aviso</option>
                <option value="despachado_en">Despacho / Boleta subida</option>
              </select>
            </div>

            <div>
              <label className="block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-500 mb-1">
                Mes / Año (Hora Lima)
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleShift(-1)}
                  disabled={!fechaDesde && !fechaHasta}
                  title="Periodo anterior"
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <select
                  value={activeMonthValue}
                  onChange={(e) => {
                    applyDatePreset(e.target.value ? `month:${e.target.value}` : 'all');
                    onResetPage();
                  }}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-slate-400 focus:outline-none text-xs text-slate-900"
                >
                  <option value="">Elegir mes...</option>
                  {monthOptions.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleShift(1)}
                  disabled={!canShiftForward}
                  title="Periodo siguiente"
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-500 mb-1">
                Desde
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  max={todayLima}
                  value={fechaDesde}
                  onChange={(e) => handleManualDate(e.target.value, fechaHasta)}
                  className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-slate-400 focus:outline-none text-xs text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-500 mb-1">
                Hasta
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  max={todayLima}
                  value={fechaHasta}
                  onChange={(e) => handleManualDate(fechaDesde, e.target.value)}
                  className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-slate-400 focus:outline-none text-xs text-slate-900"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
