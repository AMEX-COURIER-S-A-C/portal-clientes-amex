'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Scale,
  X,
} from 'lucide-react';
import {
  canShiftLimaDateRangeForward,
  formatLimaDateForInput,
  formatLimaDateRangeSummary,
  getMatchingLimaMonthValue,
  getRecentLimaMonthOptions,
  normalizeLimaDateRange,
  shiftLimaDateRange,
} from '@/lib/portal/limaTime';
import {
  DEFAULT_PACKAGE_SORT,
  findMatchingWeightPresetId,
  normalizeWeightRange,
  PACKAGE_SORT_OPTIONS,
  type PackageSortBy,
  WEIGHT_RANGE_PRESETS,
} from '@/lib/portal/packageQueryOptions';

const DATE_PRESETS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'all', label: 'Todo el historial' },
  { id: 'today', label: 'Hoy' },
  { id: 'yesterday', label: 'Ayer' },
  { id: 'thisWeek', label: 'Esta semana' },
  { id: '7days', label: 'Últimos 7 días' },
  { id: '14days', label: 'Últimos 14 días' },
  { id: '30days', label: 'Últimos 30 días' },
  { id: '90days', label: 'Últimos 90 días' },
  { id: 'thisMonth', label: 'Este mes' },
  { id: 'lastMonth', label: 'Mes anterior' },
  { id: 'thisYear', label: 'Este año' },
];

export interface WarehouseAdvancedFiltersPanelProps {
  filterFechaTipo: 'creado_en' | 'actualizado_en';
  setFilterFechaTipo: React.Dispatch<React.SetStateAction<'creado_en' | 'actualizado_en'>>;
  filterFechaDesde: string;
  setFilterFechaDesde: React.Dispatch<React.SetStateAction<string>>;
  filterFechaHasta: string;
  setFilterFechaHasta: React.Dispatch<React.SetStateAction<string>>;
  filterPesoMin: string;
  setFilterPesoMin: React.Dispatch<React.SetStateAction<string>>;
  filterPesoMax: string;
  setFilterPesoMax: React.Dispatch<React.SetStateAction<string>>;
  filterSortBy: PackageSortBy;
  setFilterSortBy: React.Dispatch<React.SetStateAction<PackageSortBy>>;
  datePreset: string;
  setDatePreset: React.Dispatch<React.SetStateAction<string>>;
  advancedFiltersCount: number;
  applyDatePreset: (preset: string) => void;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
}

export default function WarehouseAdvancedFiltersPanel({
  filterFechaTipo,
  setFilterFechaTipo,
  filterFechaDesde,
  setFilterFechaDesde,
  filterFechaHasta,
  setFilterFechaHasta,
  filterPesoMin,
  setFilterPesoMin,
  filterPesoMax,
  setFilterPesoMax,
  filterSortBy,
  setFilterSortBy,
  datePreset,
  setDatePreset,
  advancedFiltersCount,
  applyDatePreset,
  setCurrentPage,
}: WarehouseAdvancedFiltersPanelProps) {
  const [adjustmentNotice, setAdjustmentNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showAdjustmentNotice = (message: string) => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    setAdjustmentNotice(message);
    noticeTimerRef.current = setTimeout(() => {
      setAdjustmentNotice(null);
      noticeTimerRef.current = null;
    }, 4500);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const todayLima = formatLimaDateForInput(new Date());
  const monthOptions = useMemo(() => getRecentLimaMonthOptions(24), []);
  const activeMonthValue = useMemo(
    () => getMatchingLimaMonthValue(filterFechaDesde, filterFechaHasta),
    [filterFechaDesde, filterFechaHasta]
  );
  const hasDateRange = Boolean(filterFechaDesde.trim() || filterFechaHasta.trim());
  const dateSummary = useMemo(
    () => formatLimaDateRangeSummary(filterFechaDesde, filterFechaHasta),
    [filterFechaDesde, filterFechaHasta]
  );
  const canShiftForward = useMemo(
    () => (hasDateRange ? canShiftLimaDateRangeForward(filterFechaDesde, filterFechaHasta) : false),
    [hasDateRange, filterFechaDesde, filterFechaHasta]
  );
  const activeWeightPresetId = useMemo(
    () => findMatchingWeightPresetId(filterPesoMin, filterPesoMax),
    [filterPesoMin, filterPesoMax]
  );

  const applyManualDateUpdate = (nextDesdeRaw: string, nextHastaRaw: string) => {
    const normalized = normalizeLimaDateRange(nextDesdeRaw, nextHastaRaw);
    setFilterFechaDesde(normalized.desde);
    setFilterFechaHasta(normalized.hasta);
    setDatePreset(normalized.desde || normalized.hasta ? 'custom' : 'all');
    setCurrentPage(1);

    if (normalized.swapped && normalized.clampedFuture) {
      showAdjustmentNotice(
        'Se ajustó el rango automáticamente (se limitó a hoy en hora Lima y se invirtió Desde ↔ Hasta).'
      );
    } else if (normalized.swapped) {
      showAdjustmentNotice('Se invirtió automáticamente el orden de fechas (Desde ↔ Hasta) para mantener un rango válido.');
    } else if (normalized.clampedFuture) {
      showAdjustmentNotice('La fecha futura se ajustó automáticamente hasta hoy (hora Lima).');
    } else {
      setAdjustmentNotice(null);
    }
  };

  const handleSelectMonth = (monthValue: string) => {
    setAdjustmentNotice(null);
    if (!monthValue) {
      applyDatePreset('all');
      setCurrentPage(1);
      return;
    }
    applyDatePreset(`month:${monthValue}`);
    setCurrentPage(1);
  };

  const handleShiftPeriod = (direction: -1 | 1) => {
    const shifted = shiftLimaDateRange(filterFechaDesde, filterFechaHasta, direction);
    if (!shifted) return;
    setAdjustmentNotice(null);
    setFilterFechaDesde(shifted.desde);
    setFilterFechaHasta(shifted.hasta);
    setDatePreset(shifted.preset);
    setCurrentPage(1);
  };

  const handleToggleWeightPreset = (presetId: string, min: string, max: string) => {
    setAdjustmentNotice(null);
    if (activeWeightPresetId === presetId) {
      setFilterPesoMin('');
      setFilterPesoMax('');
    } else {
      setFilterPesoMin(min);
      setFilterPesoMax(max);
    }
    setCurrentPage(1);
  };

  const handleWeightBlur = () => {
    const normalized = normalizeWeightRange(filterPesoMin, filterPesoMax);
    if (normalized.swapped) {
      setFilterPesoMin(normalized.minStr);
      setFilterPesoMax(normalized.maxStr);
      setCurrentPage(1);
      showAdjustmentNotice(
        `Rango de peso invertido: se ajustó automáticamente a ${normalized.minStr} – ${normalized.maxStr} kg.`
      );
    }
  };

  const handleResetAdvanced = () => {
    setAdjustmentNotice(null);
    applyDatePreset('all');
    setFilterFechaTipo('creado_en');
    setFilterPesoMin('');
    setFilterPesoMax('');
    setFilterSortBy(DEFAULT_PACKAGE_SORT);
    setCurrentPage(1);
  };

  return (
    <div
      style={{
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '8px',
        padding: '16px',
        marginTop: '6px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.03)',
      }}
    >
      {/* Cabecera */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          borderBottom: '1px solid #e2e8f0',
          paddingBottom: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Calendar style={{ width: '16px', height: '16px', color: '#ff5722', flexShrink: 0 }} aria-hidden="true" />
          <span
            style={{
              fontSize: '13px',
              fontWeight: 800,
              color: '#111827',
              letterSpacing: '0.3px',
              textTransform: 'uppercase',
            }}
          >
            Filtro Avanzado por Fechas, Peso y Orden
          </span>
        </div>

        {advancedFiltersCount > 0 && (
          <button
            type="button"
            onClick={handleResetAdvanced}
            className="amex-focus-ring"
            style={{
              background: 'none',
              border: 'none',
              color: '#dc2626',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              padding: '2px 6px',
              borderRadius: '4px',
            }}
          >
            Restablecer avanzado
          </button>
        )}
      </div>

      {/* Períodos Rápidos */}
      <div>
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            color: '#64748b',
            marginBottom: '8px',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
          }}
        >
          Períodos Rápidos (Hora Lima):
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {DATE_PRESETS.map((p) => {
            const isActive = datePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={isActive}
                className="amex-focus-ring"
                onClick={() => {
                  setAdjustmentNotice(null);
                  applyDatePreset(p.id);
                  setCurrentPage(1);
                }}
                style={{
                  backgroundColor: isActive ? '#1e2229' : '#ffffff',
                  color: isActive ? '#ffffff' : '#374151',
                  border: isActive ? '1px solid #1e2229' : '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '5px 11px',
                  fontSize: '12px',
                  fontWeight: isActive ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Controles de Fecha y Mes/Año */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
        <div style={{ minWidth: 0 }}>
          <label
            htmlFor="wh-fecha-tipo"
            style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569', marginBottom: '4px' }}
          >
            CRITERIO DE FECHA
          </label>
          <select
            id="wh-fecha-tipo"
            className="amex-input"
            value={filterFechaTipo}
            onChange={(e) => {
              setFilterFechaTipo(e.target.value as 'creado_en' | 'actualizado_en');
              setCurrentPage(1);
            }}
            style={fieldControlStyle}
          >
            <option value="creado_en">Fecha Registro (Miami)</option>
            <option value="actualizado_en">Fecha Modificado</option>
          </select>
        </div>

        <div style={{ minWidth: 0 }}>
          <label
            htmlFor="wh-mes-rapido"
            style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569', marginBottom: '4px' }}
          >
            MES / AÑO RÁPIDO
          </label>
          <select
            id="wh-mes-rapido"
            className="amex-input"
            value={activeMonthValue}
            onChange={(e) => handleSelectMonth(e.target.value)}
            style={{
              ...fieldControlStyle,
              border: activeMonthValue ? '1px solid #ff5722' : '1px solid #cbd5e1',
              backgroundColor: activeMonthValue ? '#fff7ed' : '#ffffff',
              fontWeight: activeMonthValue ? 700 : 400,
              color: activeMonthValue ? '#9a3412' : '#111827',
            }}
          >
            <option value="">Seleccionar mes (24 meses)...</option>
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
            <label htmlFor="wh-fecha-desde" style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>
              FECHA DESDE
            </label>
            {filterFechaDesde && (
              <button
                type="button"
                onClick={() => applyManualDateUpdate('', filterFechaHasta)}
                aria-label="Limpiar fecha desde"
                className="amex-focus-ring"
                style={clearFieldLinkStyle}
              >
                Limpiar
              </button>
            )}
          </div>
          <input
            id="wh-fecha-desde"
            type="date"
            className="amex-input"
            max={todayLima}
            value={filterFechaDesde}
            onChange={(e) => applyManualDateUpdate(e.target.value, filterFechaHasta)}
            style={fieldControlStyle}
          />
        </div>

        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
            <label htmlFor="wh-fecha-hasta" style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>
              FECHA HASTA
            </label>
            {filterFechaHasta && (
              <button
                type="button"
                onClick={() => applyManualDateUpdate(filterFechaDesde, '')}
                aria-label="Limpiar fecha hasta"
                className="amex-focus-ring"
                style={clearFieldLinkStyle}
              >
                Limpiar
              </button>
            )}
          </div>
          <input
            id="wh-fecha-hasta"
            type="date"
            className="amex-input"
            max={todayLima}
            value={filterFechaHasta}
            onChange={(e) => applyManualDateUpdate(filterFechaDesde, e.target.value)}
            style={fieldControlStyle}
          />
        </div>
      </div>

      {/* Banda Resumen Legible en Español + Navegación Anterior / Siguiente */}
      {hasDateRange && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            backgroundColor: '#fff7ed',
            border: '1px solid #fed7aa',
            borderRadius: '7px',
            padding: '8px 12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', minWidth: 0 }}>
            <Calendar style={{ width: '14px', height: '14px', color: '#ea580c', flexShrink: 0 }} aria-hidden="true" />
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#9a3412' }}>
              {dateSummary.detailLabel}
            </span>
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 700,
                color: '#c2410c',
                backgroundColor: '#ffedd5',
                padding: '2px 7px',
                borderRadius: '999px',
                whiteSpace: 'nowrap',
              }}
            >
              Hora Lima (UTC-5)
            </span>
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={() => handleShiftPeriod(-1)}
              title="Ir al período anterior"
              className="amex-focus-ring"
              style={shiftBtnStyle(false)}
            >
              <ChevronLeft style={{ width: '14px', height: '14px' }} aria-hidden="true" />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              onClick={() => handleShiftPeriod(1)}
              disabled={!canShiftForward}
              title={canShiftForward ? 'Ir al período siguiente' : 'Ya estás en el período más reciente (Hoy)'}
              className="amex-focus-ring"
              style={shiftBtnStyle(!canShiftForward)}
            >
              <span>Siguiente</span>
              <ChevronRight style={{ width: '14px', height: '14px' }} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Región viva persistente para anuncios de corrección automática */}
      <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {adjustmentNotice ?? ''}
      </div>

      {/* Aviso discreto de corrección automática */}
      {adjustmentNotice && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            borderRadius: '6px',
            padding: '7px 10px',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
            <AlertCircle style={{ width: '14px', height: '14px', color: '#d97706', flexShrink: 0 }} aria-hidden="true" />
            <span>{adjustmentNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setAdjustmentNotice(null)}
            aria-label="Cerrar aviso"
            className="amex-focus-ring"
            style={{
              background: 'none',
              border: 'none',
              color: 'inherit',
              cursor: 'pointer',
              padding: '2px',
              minWidth: '24px',
              minHeight: '24px',
              borderRadius: '4px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              margin: '-3px -4px -3px 0',
            }}
          >
            <X style={{ width: '13px', height: '13px' }} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Rango de Peso + Ordenamiento Profesional */}
      <div
        className="grid grid-cols-1 lg:grid-cols-2 gap-4"
        style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}
      >
        {/* Rango de Peso con Presets */}
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: 700, color: '#475569' }}>
              <Scale style={{ width: '13px', height: '13px', color: '#64748b' }} aria-hidden="true" />
              <span>RANGO DE PESO (KG)</span>
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
              {WEIGHT_RANGE_PRESETS.map((preset) => {
                const isActive = activeWeightPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isActive}
                    className="amex-focus-ring"
                    onClick={() => handleToggleWeightPreset(preset.id, preset.min, preset.max)}
                    style={{
                      backgroundColor: isActive ? '#1e2229' : '#ffffff',
                      color: isActive ? '#ffffff' : '#475569',
                      border: isActive ? '1px solid #1e2229' : '1px solid #cbd5e1',
                      borderRadius: '999px',
                      padding: '2px 9px',
                      fontSize: '11px',
                      fontWeight: isActive ? 700 : 600,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <label htmlFor="wh-peso-min" className="visually-hidden">
              Peso mínimo en kilogramos
            </label>
            <input
              id="wh-peso-min"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder="Peso mín (kg)"
              className="amex-input"
              value={filterPesoMin}
              onChange={(e) => {
                setFilterPesoMin(e.target.value);
                setCurrentPage(1);
              }}
              onBlur={handleWeightBlur}
              style={{ ...fieldControlStyle, width: '50%', cursor: 'text' }}
            />
            <span style={{ color: '#94a3b8', fontSize: '12px' }} aria-hidden="true">–</span>
            <label htmlFor="wh-peso-max" className="visually-hidden">
              Peso máximo en kilogramos
            </label>
            <input
              id="wh-peso-max"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder="Peso máx (kg)"
              className="amex-input"
              value={filterPesoMax}
              onChange={(e) => {
                setFilterPesoMax(e.target.value);
                setCurrentPage(1);
              }}
              onBlur={handleWeightBlur}
              style={{ ...fieldControlStyle, width: '50%', cursor: 'text' }}
            />
          </div>
        </div>

        {/* Ordenamiento (Tabla y Excel) */}
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label
            htmlFor="wh-sort-by"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: 700, color: '#475569' }}
          >
            <ArrowUpDown style={{ width: '13px', height: '13px', color: '#64748b' }} aria-hidden="true" />
            <span>ORDENAR RESULTADOS (TABLA Y EXCEL)</span>
          </label>
          <select
            id="wh-sort-by"
            className="amex-input"
            value={filterSortBy}
            onChange={(e) => {
              setFilterSortBy(e.target.value as PackageSortBy);
              setCurrentPage(1);
            }}
            style={{
              ...fieldControlStyle,
              border: filterSortBy !== DEFAULT_PACKAGE_SORT ? '1px solid #ff5722' : '1px solid #cbd5e1',
              backgroundColor: filterSortBy !== DEFAULT_PACKAGE_SORT ? '#fff7ed' : '#ffffff',
              fontWeight: filterSortBy !== DEFAULT_PACKAGE_SORT ? 700 : 400,
              color: filterSortBy !== DEFAULT_PACKAGE_SORT ? '#9a3412' : '#111827',
            }}
          >
            {PACKAGE_SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}

const fieldControlStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  height: '40px',
  padding: '7px 10px',
  lineHeight: '24px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  fontSize: '12.5px',
  color: '#111827',
  backgroundColor: '#ffffff',
  cursor: 'pointer',
};

const clearFieldLinkStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  padding: 0,
  fontSize: '10.5px',
  fontWeight: 700,
  color: '#dc2626',
  cursor: 'pointer',
};

const shiftBtnStyle = (disabled: boolean): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '3px',
  height: '28px',
  padding: '0 9px',
  borderRadius: '6px',
  border: '1px solid #fdba74',
  backgroundColor: disabled ? '#fff7ed' : '#ffffff',
  color: disabled ? '#9a3412' : '#c2410c',
  fontSize: '11.5px',
  fontWeight: 700,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.45 : 1,
  whiteSpace: 'nowrap',
});
