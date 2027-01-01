'use client';

import React from 'react';
import {
  Search,
  RotateCw,
  Camera,
  X,
  ChevronDown,
  Package,
  FilterX,
  Users,
  RefreshCw,
  AlertCircle,
  ArrowRightLeft,
  SlidersHorizontal,
  Check,
} from 'lucide-react';
import ExcelExportDropdown from '@/components/ExcelExportDropdown';
import WarehouseAdvancedFiltersPanel from '@/components/warehouse/WarehouseAdvancedFiltersPanel';
import { trackPortalEvent } from '@/lib/analytics/tracker';
import { isImeComposingEvent } from '@/lib/portal/keyboard';
import { resolveConsignatarioEnterMatch } from '@/lib/portal/keywords';
import { formatLimaDateRangeSummary } from '@/lib/portal/limaTime';
import { parseTibImageUrls } from '@/lib/portal/photo-urls';
import {
  DEFAULT_PACKAGE_SORT,
  formatWeightRangeSummary,
  getPackageSortOption,
  type PackageSortBy,
} from '@/lib/portal/packageQueryOptions';
import {
  dismissMobileKeyboard,
  isMobileViewport,
  scrollElementToStart,
} from '@/lib/portal/scroll';
import { WarehouseTableSkeletonRows } from '@/components/ui/PortalSkeletons';
import TablePaginationBar from '@/components/ui/TablePaginationBar';
import { formatCount } from '@/lib/portal/pagination';
import {
  ESTADOS_DISPONIBLES,
  formatDateTimeTIB,
  getEstadoTexto,
  PaqueteTIB,
  SelectedWarehousePhoto,
  TIPOS_EMPAQUE,
} from '@/lib/portal/types';

export interface WarehouseViewProps {
  userEmail?: string | null;
  isSuperadmin: boolean;
  hasGlobalWarehouseAccess?: boolean;
  canExportExcel?: boolean;
  paquetes: PaqueteTIB[];
  totalSystemCount: number;
  totalFilteredCount: number;
  isLoading: boolean;
  isSearching: boolean;
  isRefreshing: boolean;
  fetchError: string | null;
  currentPage: number;
  totalPages: number;
  paginationPages: number[];
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  filterWr: string;
  setFilterWr: React.Dispatch<React.SetStateAction<string>>;
  appliedWr: string;
  filterTracking: string;
  setFilterTracking: React.Dispatch<React.SetStateAction<string>>;
  appliedTracking: string;
  handleClearWr: () => void;
  handleClearTracking: () => void;
  filterConsignatarios: string[];
  onToggleConsignatario: (nombre: string) => void;
  onAddConsignatario: (nombre: string) => void;
  onRemoveConsignatario: (nombre: string) => void;
  onClearConsignatarios: () => void;
  filterTipo: string;
  setFilterTipo: React.Dispatch<React.SetStateAction<string>>;
  filterEstado: string;
  setFilterEstado: React.Dispatch<React.SetStateAction<string>>;
  isConsignatarioFilterOpen: boolean;
  setIsConsignatarioFilterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  consignatarioSearchTerm: string;
  setConsignatarioSearchTerm: React.Dispatch<React.SetStateAction<string>>;
  consignatarioOptions: any[];
  consignatarioOptionsTotal: number;
  isLoadingConsignatarioOptions: boolean;
  consignatarioDropdownRef: React.RefObject<HTMLDivElement | null>;
  showAdvancedFilters: boolean;
  setShowAdvancedFilters: React.Dispatch<React.SetStateAction<boolean>>;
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
  activeFiltersCount: number;
  advancedFiltersCount: number;
  applyDatePreset: (preset: string) => void;
  handleManualRefresh: () => void;
  handleSearchClick: () => void;
  handleClearFilters: () => void;
  onRetryFetch: () => void;
  onSelectPhoto: (photo: SelectedWarehousePhoto) => void;
  onShowErrorToast: (msg: string) => void;
}

export default function WarehouseView({
  userEmail,
  isSuperadmin,
  hasGlobalWarehouseAccess = false,
  canExportExcel = true,
  paquetes,
  totalSystemCount,
  totalFilteredCount,
  isLoading,
  isSearching,
  isRefreshing,
  fetchError,
  currentPage,
  totalPages,
  paginationPages,
  setCurrentPage,
  filterWr,
  setFilterWr,
  appliedWr,
  filterTracking,
  setFilterTracking,
  appliedTracking,
  handleClearWr,
  handleClearTracking,
  filterConsignatarios,
  onToggleConsignatario,
  onAddConsignatario,
  onRemoveConsignatario,
  onClearConsignatarios,
  filterTipo,
  setFilterTipo,
  filterEstado,
  setFilterEstado,
  isConsignatarioFilterOpen,
  setIsConsignatarioFilterOpen,
  consignatarioSearchTerm,
  setConsignatarioSearchTerm,
  consignatarioOptions,
  consignatarioOptionsTotal,
  isLoadingConsignatarioOptions,
  consignatarioDropdownRef,
  showAdvancedFilters,
  setShowAdvancedFilters,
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
  activeFiltersCount,
  advancedFiltersCount,
  applyDatePreset,
  handleManualRefresh,
  handleSearchClick,
  handleClearFilters,
  onRetryFetch,
  onSelectPhoto,
  onShowErrorToast,
}: WarehouseViewProps) {
  const tableContainerRef = React.useRef<HTMLDivElement | null>(null);
  const tableScrollRef = React.useRef<HTMLDivElement | null>(null);
  const consignatarioInputRef = React.useRef<HTMLInputElement | null>(null);
  const selectedOptionsMetaRef = React.useRef<Map<string, any>>(new Map());
  const [isEditingConsignatario, setIsEditingConsignatario] = React.useState(false);
  const [mobileScrollNonce, setMobileScrollNonce] = React.useState(0);
  const [hasTableHorizontalOverflow, setHasTableHorizontalOverflow] = React.useState(false);

  React.useEffect(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    const measureOverflow = () => {
      setHasTableHorizontalOverflow(el.scrollWidth - el.clientWidth > 2);
    };
    measureOverflow();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measureOverflow);
    observer.observe(el);
    const tableEl = el.querySelector('table');
    if (tableEl) observer.observe(tableEl);
    return () => observer.disconnect();
  }, [paquetes.length]);

  React.useEffect(() => {
    if (!isConsignatarioFilterOpen) {
      setIsEditingConsignatario(false);
      setConsignatarioSearchTerm('');
    }
  }, [isConsignatarioFilterOpen, setConsignatarioSearchTerm]);

  React.useEffect(() => {
    if (mobileScrollNonce === 0) return;
    if (isSearching || isLoading) return;
    const timer = window.setTimeout(() => {
      scrollElementToStart(tableContainerRef.current);
      setMobileScrollNonce(0);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [mobileScrollNonce, isSearching, isLoading]);

  const triggerSearchFromUi = () => {
    if (isMobileViewport()) {
      dismissMobileKeyboard();
      setMobileScrollNonce((n) => n + 1);
    }
    handleSearchClick();
  };

  const selectedConsignatariosSet = React.useMemo(
    () => new Set(filterConsignatarios),
    [filterConsignatarios]
  );
  const selectedConsignatariosCount = filterConsignatarios.length;
  const consignatarioSummaryLabel =
    selectedConsignatariosCount === 0
      ? ''
      : selectedConsignatariosCount === 1
      ? filterConsignatarios[0]
      : `${selectedConsignatariosCount} consignatarios`;

  React.useEffect(() => {
    for (const item of consignatarioOptions) {
      if (item?.nombre && selectedConsignatariosSet.has(item.nombre)) {
        selectedOptionsMetaRef.current.set(item.nombre, item);
      }
    }
  }, [consignatarioOptions, selectedConsignatariosSet]);

  const displayedConsignatarioOptions = React.useMemo(() => {
    const hasSearch = Boolean(consignatarioSearchTerm.trim());
    if (hasSearch || filterConsignatarios.length === 0) {
      return consignatarioOptions;
    }

    const byName = new Map<string, any>();
    for (const item of consignatarioOptions) {
      if (item?.nombre) byName.set(item.nombre, item);
    }

    const pinnedSelected = filterConsignatarios.map((nombre) => {
      const fromLive = byName.get(nombre);
      if (fromLive) return fromLive;
      const fromCache = selectedOptionsMetaRef.current.get(nombre);
      if (fromCache) return fromCache;
      return { id: `selected:${nombre}`, nombre, _selectedFallback: true };
    });

    if (isLoadingConsignatarioOptions) {
      return pinnedSelected;
    }

    const unselected = consignatarioOptions.filter(
      (item) => item?.nombre && !selectedConsignatariosSet.has(item.nombre)
    );

    return [...pinnedSelected, ...unselected];
  }, [
    consignatarioOptions,
    consignatarioSearchTerm,
    filterConsignatarios,
    isLoadingConsignatarioOptions,
    selectedConsignatariosSet,
  ]);

  const closeConsignatarioDropdown = () => {
    setConsignatarioSearchTerm('');
    setIsEditingConsignatario(false);
    setIsConsignatarioFilterOpen(false);
    consignatarioInputRef.current?.blur();
    if (isMobileViewport()) {
      dismissMobileKeyboard();
    }
  };

  const toggleConsignatarioFromUi = (itemOrName: string | { nombre?: string }) => {
    const cleanName = (typeof itemOrName === 'string' ? itemOrName : itemOrName?.nombre || '').trim();
    if (!cleanName) return;
    if (typeof itemOrName === 'object' && itemOrName && !('_selectedFallback' in itemOrName)) {
      selectedOptionsMetaRef.current.set(cleanName, itemOrName);
    }
    onToggleConsignatario(cleanName);
    closeConsignatarioDropdown();
  };

  const addConsignatarioFromEnter = (nombre: string) => {
    const cleanName = nombre.trim();
    if (!cleanName) return;
    const matchedItem = consignatarioOptions.find((item) => item?.nombre === cleanName);
    if (matchedItem) {
      selectedOptionsMetaRef.current.set(cleanName, matchedItem);
    }
    onAddConsignatario(cleanName);
    closeConsignatarioDropdown();
  };

  const clearAllConsignatariosFromUi = () => {
    onClearConsignatarios();
    closeConsignatarioDropdown();
  };

  const displayedConsignatarioValue = isEditingConsignatario
    ? consignatarioSearchTerm
    : consignatarioSummaryLabel;
  const hasSelectedConsignatarioStyle =
    selectedConsignatariosCount > 0 && !isEditingConsignatario;
  const showConsignatarioClearButton = isEditingConsignatario
    ? Boolean(consignatarioSearchTerm)
    : selectedConsignatariosCount > 0;

  const goToPage = (nextPage: number, shouldScroll = false) => {
    if (nextPage === currentPage) return;
    setCurrentPage(nextPage);
    if (shouldScroll) {
      scrollElementToStart(tableContainerRef.current);
    }
  };

  const visibleCount = paquetes.length;
  const showVisibleCount = !isLoading || visibleCount > 0;
  const paginationSummary = (
    <>
      Pág. <strong style={{ color: '#111827' }}>{formatCount(currentPage)}</strong> de{' '}
      <strong style={{ color: '#111827' }}>{formatCount(totalPages)}</strong> (
      {formatCount(totalFilteredCount)} registros)
      {showVisibleCount && (
        <>
          {' · '}
          <span style={{ whiteSpace: 'nowrap' }}>
            Mostrando <strong style={{ color: '#111827' }}>{formatCount(visibleCount)}</strong>{' '}
            {visibleCount === 1 ? 'paquete' : 'paquetes'}
          </span>
        </>
      )}
    </>
  );

  return (
    <>
      {/* Título de la sección estilo TIB */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 800, color: '#ff5722', margin: 0, letterSpacing: '-0.3px' }}>
            Listado Warehouse
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#6b7280' }}>
            Control y seguimiento de paquetes recibidos en el almacén de Miami y despachos a Lima.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span style={{ fontSize: '12px', color: '#6b7280', backgroundColor: '#ffffff', padding: '6px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.04)' }}>
            Total: <strong style={{ color: '#111827', fontWeight: 800 }}>{formatCount(totalSystemCount || totalFilteredCount)}</strong>
          </span>

          {activeFiltersCount > 0 && (
            <span style={{ fontSize: '11.5px', color: '#ff5722', backgroundColor: '#fff3e0', border: '1px solid #ffccbc', padding: '6px 10px', borderRadius: '6px', fontWeight: 700 }}>
              {formatCount(totalFilteredCount)} coincidencia(s)
            </span>
          )}

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="amex-focus-ring"
            style={{
              backgroundColor: '#ffffff',
              color: '#374151',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
            }}
            title="Refrescar lista de paquetes"
          >
            <RotateCw style={{ width: '13px', height: '13px', color: '#ff5722', animation: isRefreshing ? 'spin 1s linear infinite' : 'none' }} aria-hidden="true" />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Tarjeta de Filtros Estilo TIB */}
      <search
        aria-label="Filtros de inventario Warehouse"
        className="p-3.5 sm:p-5"
        style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', gap: '14px' }}
      >
        {/* Fila 1: 3 inputs amplios e independientes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {/* Input # Warehouse */}
          <div
            className="amex-input-group"
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              height: '42px',
              borderRadius: '6px',
              backgroundColor: '#ffffff',
            }}
          >
            <label htmlFor="wh-filter-wr" className="visually-hidden">
              Número de Warehouse
            </label>
            <input
              id="wh-filter-wr"
              type="search"
              spellCheck={false}
              autoCorrect="off"
              enterKeyHint="search"
              className="amex-input-group-field [&::-webkit-search-cancel-button]:appearance-none"
              value={filterWr}
              onChange={(e) => setFilterWr(e.target.value)}
              onKeyDown={(e) => {
                if (isImeComposingEvent(e)) return;
                if (e.key === 'Enter') triggerSearchFromUi();
              }}
              placeholder="# Warehouse"
              style={{
                flex: 1,
                minWidth: 0,
                height: '100%',
                paddingLeft: '14px',
                paddingRight: '8px',
                border: 'none',
                borderRadius: '5px 0 0 5px',
                fontSize: '13px',
                color: '#111827',
                backgroundColor: 'transparent',
              }}
            />
            {filterWr && (
              <button
                type="button"
                onClick={handleClearWr}
                title="Limpiar # Warehouse"
                aria-label="Limpiar # Warehouse"
                className="amex-focus-ring"
                style={{
                  minWidth: '24px',
                  minHeight: '24px',
                  width: '24px',
                  height: '24px',
                  marginRight: '6px',
                  flexShrink: 0,
                  borderRadius: '50%',
                  border: 'none',
                  backgroundColor: '#f1f5f9',
                  color: '#64748b',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={triggerSearchFromUi}
              title="Buscar por # Warehouse"
              aria-label="Buscar por # Warehouse"
              className="amex-focus-ring"
              style={{
                width: '42px',
                height: '100%',
                flexShrink: 0,
                border: 'none',
                borderRadius: '0 5px 5px 0',
                borderLeft: filterWr.trim() ? '1px solid #fed7aa' : '1px solid #e2e8f0',
                backgroundColor: filterWr.trim() ? '#fff3e0' : '#f8fafc',
                color: filterWr.trim() ? '#ff5722' : '#64748b',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                padding: 0,
                transition: 'background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#ff5722';
                e.currentTarget.style.borderLeftColor = '#ff5722';
                e.currentTarget.style.color = '#ffffff';
              }}
              onMouseLeave={(e) => {
                const hasText = Boolean(filterWr.trim());
                e.currentTarget.style.backgroundColor = hasText ? '#fff3e0' : '#f8fafc';
                e.currentTarget.style.borderLeftColor = hasText ? '#fed7aa' : '#e2e8f0';
                e.currentTarget.style.color = hasText ? '#ff5722' : '#64748b';
              }}
            >
              <Search style={{ width: '16px', height: '16px' }} aria-hidden="true" />
            </button>
          </div>

          {/* Input # Tracking */}
          <div
            className="amex-input-group"
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              height: '42px',
              borderRadius: '6px',
              backgroundColor: '#ffffff',
            }}
          >
            <label htmlFor="wh-filter-tracking" className="visually-hidden">
              Número de Tracking
            </label>
            <input
              id="wh-filter-tracking"
              type="search"
              spellCheck={false}
              autoCorrect="off"
              enterKeyHint="search"
              className="amex-input-group-field [&::-webkit-search-cancel-button]:appearance-none"
              value={filterTracking}
              onChange={(e) => setFilterTracking(e.target.value)}
              onKeyDown={(e) => {
                if (isImeComposingEvent(e)) return;
                if (e.key === 'Enter') triggerSearchFromUi();
              }}
              placeholder="# Tracking"
              style={{
                flex: 1,
                minWidth: 0,
                height: '100%',
                paddingLeft: '14px',
                paddingRight: '8px',
                border: 'none',
                borderRadius: '5px 0 0 5px',
                fontSize: '13px',
                color: '#111827',
                backgroundColor: 'transparent',
              }}
            />
            {filterTracking && (
              <button
                type="button"
                onClick={handleClearTracking}
                title="Limpiar # Tracking"
                aria-label="Limpiar # Tracking"
                className="amex-focus-ring"
                style={{
                  minWidth: '24px',
                  minHeight: '24px',
                  width: '24px',
                  height: '24px',
                  marginRight: '6px',
                  flexShrink: 0,
                  borderRadius: '50%',
                  border: 'none',
                  backgroundColor: '#f1f5f9',
                  color: '#64748b',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={triggerSearchFromUi}
              title="Buscar por # Tracking"
              aria-label="Buscar por # Tracking"
              className="amex-focus-ring"
              style={{
                width: '42px',
                height: '100%',
                flexShrink: 0,
                border: 'none',
                borderRadius: '0 5px 5px 0',
                borderLeft: filterTracking.trim() ? '1px solid #fed7aa' : '1px solid #e2e8f0',
                backgroundColor: filterTracking.trim() ? '#fff3e0' : '#f8fafc',
                color: filterTracking.trim() ? '#ff5722' : '#64748b',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                padding: 0,
                transition: 'background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#ff5722';
                e.currentTarget.style.borderLeftColor = '#ff5722';
                e.currentTarget.style.color = '#ffffff';
              }}
              onMouseLeave={(e) => {
                const hasText = Boolean(filterTracking.trim());
                e.currentTarget.style.backgroundColor = hasText ? '#fff3e0' : '#f8fafc';
                e.currentTarget.style.borderLeftColor = hasText ? '#fed7aa' : '#e2e8f0';
                e.currentTarget.style.color = hasText ? '#ff5722' : '#64748b';
              }}
            >
              <Search style={{ width: '16px', height: '16px' }} aria-hidden="true" />
            </button>
          </div>

          {/* Buscador Integrado en Campo — Catálogo de Consignatarios */}
          <div ref={consignatarioDropdownRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <label htmlFor="wh-filter-consignatario" className="visually-hidden">
              Consignatario
            </label>
            <Users
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: '12px',
                width: '16px',
                height: '16px',
                color: hasSelectedConsignatarioStyle || isConsignatarioFilterOpen ? '#2563eb' : '#9ca3af',
                pointerEvents: 'none',
                zIndex: 1,
              }}
            />
            <input
              id="wh-filter-consignatario"
              ref={consignatarioInputRef}
              type="text"
              enterKeyHint="search"
              role="combobox"
              aria-expanded={isConsignatarioFilterOpen}
              aria-autocomplete="list"
              aria-controls={isConsignatarioFilterOpen ? 'wh-consignatario-listbox' : undefined}
              aria-label="Buscar consignatario"
              autoComplete="off"
              className="amex-input-blue"
              value={displayedConsignatarioValue}
              onFocus={() => {
                setIsConsignatarioFilterOpen(true);
                if (!isEditingConsignatario) {
                  setIsEditingConsignatario(true);
                  setConsignatarioSearchTerm('');
                }
              }}
              onClick={() => {
                if (!isConsignatarioFilterOpen) {
                  setIsConsignatarioFilterOpen(true);
                }
                if (!isEditingConsignatario) {
                  setIsEditingConsignatario(true);
                  setConsignatarioSearchTerm('');
                }
              }}
              onChange={(e) => {
                setIsEditingConsignatario(true);
                setConsignatarioSearchTerm(e.target.value);
                if (!isConsignatarioFilterOpen) {
                  setIsConsignatarioFilterOpen(true);
                }
              }}
              onKeyDown={(e) => {
                if (isImeComposingEvent(e)) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (!isLoadingConsignatarioOptions) {
                    const matchedName = resolveConsignatarioEnterMatch(
                      consignatarioSearchTerm,
                      consignatarioOptions
                    );
                    if (matchedName) {
                      addConsignatarioFromEnter(matchedName);
                      return;
                    }
                  }
                  if (isMobileViewport()) {
                    dismissMobileKeyboard();
                    e.currentTarget.blur();
                  }
                } else if (e.key === 'Escape') {
                  setIsConsignatarioFilterOpen(false);
                  e.currentTarget.blur();
                }
              }}
              placeholder={
                selectedConsignatariosCount > 0
                  ? 'Agregar otro consignatario...'
                  : 'Buscar consignatario...'
              }
              title={
                selectedConsignatariosCount > 0
                  ? filterConsignatarios.join(', ')
                  : 'Buscar consignatario en el catálogo'
              }
              style={{
                width: '100%',
                height: '42px',
                paddingLeft: '38px',
                paddingRight: showConsignatarioClearButton ? '64px' : '36px',
                borderRadius: '6px',
                border: isConsignatarioFilterOpen
                  ? '1px solid #2563eb'
                  : hasSelectedConsignatarioStyle
                  ? '1px solid #3b82f6'
                  : '1px solid #d1d5db',
                fontSize: '13px',
                fontWeight: hasSelectedConsignatarioStyle ? 700 : 400,
                color: hasSelectedConsignatarioStyle ? '#1e3a8a' : '#111827',
                backgroundColor: hasSelectedConsignatarioStyle && !isConsignatarioFilterOpen ? '#eff6ff' : '#ffffff',
                transition: 'border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease',
                boxShadow: isConsignatarioFilterOpen ? '0 0 0 3px rgba(37, 99, 235, 0.12)' : 'none',
                textOverflow: 'ellipsis',
              }}
            />

            {showConsignatarioClearButton && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isEditingConsignatario) {
                    setConsignatarioSearchTerm('');
                    consignatarioInputRef.current?.focus();
                  } else {
                    clearAllConsignatariosFromUi();
                  }
                }}
                title={
                  isEditingConsignatario
                    ? 'Limpiar texto de búsqueda'
                    : selectedConsignatariosCount > 1
                    ? 'Quitar todos los consignatarios seleccionados'
                    : 'Quitar filtro de consignatario'
                }
                aria-label={
                  isEditingConsignatario
                    ? 'Limpiar texto de búsqueda'
                    : selectedConsignatariosCount > 1
                    ? 'Quitar todos los consignatarios seleccionados'
                    : 'Quitar filtro de consignatario'
                }
                className="amex-focus-ring"
                style={{
                  position: 'absolute',
                  right: '32px',
                  minWidth: '24px',
                  minHeight: '24px',
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  border: 'none',
                  backgroundColor: hasSelectedConsignatarioStyle ? '#dbeafe' : '#f1f5f9',
                  color: hasSelectedConsignatarioStyle ? '#1d4ed8' : '#64748b',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (isConsignatarioFilterOpen) {
                  setIsConsignatarioFilterOpen(false);
                  consignatarioInputRef.current?.blur();
                } else {
                  setIsConsignatarioFilterOpen(true);
                  consignatarioInputRef.current?.focus();
                }
              }}
              aria-label={isConsignatarioFilterOpen ? 'Cerrar lista de consignatarios' : 'Abrir lista de consignatarios'}
              style={{
                position: 'absolute',
                right: '6px',
                width: '24px',
                height: '28px',
                border: 'none',
                background: 'transparent',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                padding: 0,
                color: hasSelectedConsignatarioStyle || isConsignatarioFilterOpen ? '#2563eb' : '#6b7280',
              }}
            >
              <ChevronDown
                aria-hidden="true"
                style={{
                  width: '16px',
                  height: '16px',
                  transform: isConsignatarioFilterOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 0.15s ease',
                }}
              />
            </button>

            {isConsignatarioFilterOpen && (
              <div
                id="wh-consignatario-listbox"
                role="listbox"
                aria-multiselectable="true"
                aria-label="Catálogo de Consignatarios"
                style={{
                  position: 'absolute',
                  top: '46px',
                  left: 0,
                  right: 0,
                  minWidth: 'min(310px, calc(100vw - 32px))',
                  maxWidth: 'calc(100vw - 32px)',
                  backgroundColor: '#ffffff',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  boxShadow: '0 14px 32px rgba(15, 23, 42, 0.18)',
                  zIndex: 30,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    padding: '9px 12px',
                    backgroundColor: '#f8fafc',
                    borderBottom: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      color: '#334155',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px',
                    }}
                  >
                    {isSuperadmin || hasGlobalWarehouseAccess
                      ? 'Catálogo de Consignatarios'
                      : 'Mis Consignatarios Asignados'}
                  </span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    {selectedConsignatariosCount > 0 && (
                      <span
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 800,
                          color: '#ffffff',
                          backgroundColor: '#2563eb',
                          padding: '2px 7px',
                          borderRadius: '999px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {selectedConsignatariosCount} selec.
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: '10.5px',
                        fontWeight: 700,
                        color: '#1d4ed8',
                        backgroundColor: '#dbeafe',
                        padding: '2px 7px',
                        borderRadius: '999px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatCount(consignatarioOptionsTotal)} disp.
                    </span>
                  </div>
                </div>

                <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                  <div
                    role="option"
                    aria-selected={selectedConsignatariosCount === 0}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={clearAllConsignatariosFromUi}
                    style={{
                      padding: '9px 12px',
                      borderBottom: '1px solid #f1f5f9',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: selectedConsignatariosCount === 0 ? '#eff6ff' : '#ffffff',
                      fontWeight: selectedConsignatariosCount === 0 ? 700 : 600,
                      fontSize: '12px',
                      color: selectedConsignatariosCount === 0 ? '#1d4ed8' : '#334155',
                    }}
                  >
                    <span>📋 Todos los consignatarios (Ver todo)</span>
                    {selectedConsignatariosCount === 0 ? (
                      <span style={{ fontSize: '11px', color: '#2563eb', fontWeight: 800 }}>✓ Activo</span>
                    ) : (
                      <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Limpiar</span>
                    )}
                  </div>

                  {isLoadingConsignatarioOptions &&
                  (Boolean(consignatarioSearchTerm.trim()) || displayedConsignatarioOptions.length === 0) ? (
                    <div style={{ padding: '18px 12px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
                      Cargando consignatarios...
                    </div>
                  ) : displayedConsignatarioOptions.length === 0 ? (
                    <div style={{ padding: '18px 12px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
                      No se encontraron consignatarios con ese nombre.
                    </div>
                  ) : (
                    <>
                      {displayedConsignatarioOptions.map((item) => {
                        const isSelected = selectedConsignatariosSet.has(item.nombre);
                        const isFallbackMeta = Boolean(item._selectedFallback);
                        return (
                          <div
                            key={item.id || item.nombre}
                            role="option"
                            aria-selected={isSelected}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => toggleConsignatarioFromUi(item)}
                            style={{
                              padding: '9px 12px',
                              borderBottom: '1px solid #f8fafc',
                              cursor: 'pointer',
                              backgroundColor: isSelected ? '#eff6ff' : '#ffffff',
                              transition: 'background-color 0.1s ease',
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: '10px',
                            }}
                            onMouseEnter={(e) => {
                              if (!isSelected) e.currentTarget.style.backgroundColor = '#f1f5f9';
                            }}
                            onMouseLeave={(e) => {
                              if (!isSelected) e.currentTarget.style.backgroundColor = '#ffffff';
                            }}
                          >
                            <span
                              aria-hidden="true"
                              style={{
                                width: '16px',
                                height: '16px',
                                minWidth: '16px',
                                marginTop: '1px',
                                borderRadius: '4px',
                                border: isSelected ? '1.5px solid #2563eb' : '1.5px solid #cbd5e1',
                                backgroundColor: isSelected ? '#2563eb' : '#ffffff',
                                color: '#ffffff',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transition: 'background-color 0.12s ease, border-color 0.12s ease',
                              }}
                            >
                              {isSelected && <Check style={{ width: '11px', height: '11px' }} strokeWidth={3} />}
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                <span
                                  style={{
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    color: isSelected ? '#1e3a8a' : '#0f172a',
                                    wordBreak: 'break-word',
                                  }}
                                >
                                  {item.nombre}
                                </span>
                                {isFallbackMeta ? (
                                  <span
                                    style={{
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      color: '#1d4ed8',
                                      backgroundColor: '#dbeafe',
                                      padding: '2px 7px',
                                      borderRadius: '999px',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    Seleccionado
                                  </span>
                                ) : (
                                  <span
                                    style={{
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      color: '#0369a1',
                                      backgroundColor: '#e0f2fe',
                                      padding: '2px 7px',
                                      borderRadius: '999px',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {formatCount(Number(item.total_paquetes || 0))} paq.
                                  </span>
                                )}
                              </div>
                              {!isFallbackMeta && (
                                <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '3px', display: 'flex', gap: '8px' }}>
                                  <span>Recibidos: {formatCount(item.recibidos || 0)}</span>
                                  <span>•</span>
                                  <span>Enviados: {formatCount(item.enviados || 0)}</span>
                                  <span>•</span>
                                  <span>Entregados: {formatCount(item.entregados || 0)}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {isLoadingConsignatarioOptions && (
                        <div style={{ padding: '12px', textAlign: 'center', fontSize: '11.5px', color: '#64748b' }}>
                          Cargando catálogo...
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Fila 2: Selects de Tipo y Estado */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div style={{ position: 'relative' }}>
            <label htmlFor="wh-filter-tipo" className="visually-hidden">
              Tipo de Paquete
            </label>
            <select
              id="wh-filter-tipo"
              className="amex-input"
              value={filterTipo}
              onChange={(e) => {
                setFilterTipo(e.target.value);
                setCurrentPage(1);
              }}
              style={{
                width: '100%',
                height: '42px',
                padding: '8px 12px',
                lineHeight: '24px',
                borderRadius: '6px',
                border: '1px solid #d1d5db',
                fontSize: '13px',
                color: '#374151',
                backgroundColor: '#ffffff',
                cursor: 'pointer',
              }}
            >
              <option value="">Tipo de Paquete (Todos)</option>
              {TIPOS_EMPAQUE.map((tipo) => (
                <option key={tipo} value={tipo}>{tipo}</option>
              ))}
            </select>
          </div>

          <div style={{ position: 'relative' }}>
            <label htmlFor="wh-filter-estado" className="visually-hidden">
              Estado
            </label>
            <select
              id="wh-filter-estado"
              className="amex-input"
              value={filterEstado}
              onChange={(e) => {
                const val = e.target.value;
                setFilterEstado(val);
                setCurrentPage(1);
                if (val) {
                  trackPortalEvent({
                    usuario_email: userEmail,
                    tipo_evento: 'FILTRO_ESTADO',
                    detalles: { estado: val },
                  });
                }
              }}
              style={{
                width: '100%',
                height: '42px',
                padding: '8px 12px',
                lineHeight: '24px',
                borderRadius: '6px',
                border: '1px solid #d1d5db',
                fontSize: '13px',
                color: '#374151',
                backgroundColor: '#ffffff',
                cursor: 'pointer',
              }}
            >
              <option value="">Estado (Todos)</option>
              {ESTADOS_DISPONIBLES.map((estado) => (
                <option key={estado} value={estado}>{estado}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Fila 3: Botones de Acción TIB */}
        <div className="flex items-center justify-center sm:justify-start gap-2.5 pt-1 flex-wrap">
          <button
            type="button"
            onClick={triggerSearchFromUi}
            disabled={isSearching}
            aria-label={isSearching ? 'Buscando paquetes' : 'Buscar paquetes'}
            title={isSearching ? 'Buscando...' : 'Buscar'}
            className="w-auto amex-focus-ring px-3 sm:px-6 py-[9px] min-w-[42px] min-h-[42px] inline-flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: isSearching ? '#374151' : '#1e2229',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 700,
              letterSpacing: '0.4px',
              cursor: isSearching ? 'not-allowed' : 'pointer',
              boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
              transition: 'all 0.15s ease',
              textAlign: 'center',
            }}
          >
            {isSearching ? (
              <>
                <RefreshCw style={{ width: '15px', height: '15px', animation: 'spin 1s linear infinite' }} aria-hidden="true" />
                <span className="hidden sm:inline">BUSCANDO...</span>
              </>
            ) : (
              <>
                <Search className="sm:hidden" style={{ width: '16px', height: '16px' }} aria-hidden="true" />
                <span className="hidden sm:inline">BUSCAR</span>
              </>
            )}
          </button>

          {canExportExcel && (
            <div className="w-auto">
              <ExcelExportDropdown
                userEmail={userEmail}
                filters={{
                  wr: appliedWr,
                  tracking: appliedTracking,
                  consignatario: filterConsignatarios.length === 1 ? filterConsignatarios[0] : '',
                  consignatarios: filterConsignatarios,
                  tipo: filterTipo,
                  estado: filterEstado,
                  fechaTipo: filterFechaTipo,
                  fechaDesde: filterFechaDesde,
                  fechaHasta: filterFechaHasta,
                  pesoMin: filterPesoMin,
                  pesoMax: filterPesoMax,
                  sortBy: filterSortBy,
                }}
                totalFilteredCount={totalFilteredCount}
                totalSystemCount={totalSystemCount}
                onErrorToast={onShowErrorToast}
              />
            </div>
          )}

          <button
            type="button"
            aria-expanded={showAdvancedFilters}
            aria-label={
              advancedFiltersCount > 0
                ? `Filtros y fechas (${advancedFiltersCount} activos)`
                : 'Filtros y fechas'
            }
            title="Filtros y fechas"
            onClick={() => setShowAdvancedFilters((prev) => !prev)}
            className="w-auto amex-focus-ring px-3 sm:px-4 py-2 min-w-[42px] min-h-[42px] inline-flex items-center justify-center gap-1.5 sm:gap-[7px]"
            style={{
              backgroundColor: showAdvancedFilters || advancedFiltersCount > 0 ? '#fff7ed' : '#ffffff',
              color: showAdvancedFilters || advancedFiltersCount > 0 ? '#c2410c' : '#374151',
              border: showAdvancedFilters || advancedFiltersCount > 0 ? '1.5px solid #ff5722' : '1px solid #d1d5db',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 700,
              letterSpacing: '0.3px',
              cursor: 'pointer',
              boxShadow: showAdvancedFilters ? '0 1px 3px rgba(234, 88, 12, 0.15)' : 'none',
              transition: 'all 0.15s ease',
            }}
          >
            <SlidersHorizontal style={{ width: '15px', height: '15px', color: showAdvancedFilters || advancedFiltersCount > 0 ? '#ea580c' : '#4b5563' }} aria-hidden="true" />
            <span className="hidden sm:inline">FILTROS Y FECHAS</span>
            {advancedFiltersCount > 0 && (
              <span
                style={{
                  backgroundColor: '#ff5722',
                  color: '#ffffff',
                  fontSize: '10.5px',
                  fontWeight: 900,
                  padding: '1px 6px',
                  borderRadius: '999px',
                  minWidth: '18px',
                  textAlign: 'center',
                }}
              >
                {advancedFiltersCount}
              </span>
            )}
            <ChevronDown
              aria-hidden="true"
              style={{
                width: '13px',
                height: '13px',
                transform: showAdvancedFilters ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s ease',
                color: showAdvancedFilters || advancedFiltersCount > 0 ? '#ea580c' : '#6b7280',
              }}
            />
          </button>

          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={handleClearFilters}
              aria-label="Limpiar todos los filtros"
              title="Limpiar todos los filtros"
              className="w-auto amex-focus-ring px-3 sm:px-[18px] py-2 min-w-[42px] min-h-[42px] inline-flex items-center justify-center gap-1.5"
              style={{
                backgroundColor: '#ffffff',
                color: '#4b5563',
                border: '1px solid #d1d5db',
                borderRadius: '6px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <FilterX style={{ width: '15px', height: '15px', color: '#6b7280' }} aria-hidden="true" />
              <span className="hidden sm:inline">LIMPIAR TODO</span>
            </button>
          )}
        </div>

        {/* Panel Desplegable de Filtros Profesionales y Rangos */}
        {showAdvancedFilters && (
          <WarehouseAdvancedFiltersPanel
            filterFechaTipo={filterFechaTipo}
            setFilterFechaTipo={setFilterFechaTipo}
            filterFechaDesde={filterFechaDesde}
            setFilterFechaDesde={setFilterFechaDesde}
            filterFechaHasta={filterFechaHasta}
            setFilterFechaHasta={setFilterFechaHasta}
            filterPesoMin={filterPesoMin}
            setFilterPesoMin={setFilterPesoMin}
            filterPesoMax={filterPesoMax}
            setFilterPesoMax={setFilterPesoMax}
            filterSortBy={filterSortBy}
            setFilterSortBy={setFilterSortBy}
            datePreset={datePreset}
            setDatePreset={setDatePreset}
            advancedFiltersCount={advancedFiltersCount}
            applyDatePreset={applyDatePreset}
            setCurrentPage={setCurrentPage}
          />
        )}

        {/* Chips de Filtros Activos */}
        {activeFiltersCount > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', paddingTop: '6px' }}>
            <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Filtros aplicados:
            </span>
            {appliedWr.trim() && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', borderRadius: '4px', padding: '2px 8px', fontSize: '11.5px', fontWeight: 600 }}>
                {/^WR/i.test(appliedWr.trim()) ? `#${appliedWr.trim().toUpperCase()}` : `WR: ${appliedWr.trim()}`}
                <button
                  type="button"
                  onClick={handleClearWr}
                  aria-label="Quitar filtro WR"
                  className="amex-focus-ring"
                  style={{ background: 'none', border: 'none', padding: 0, minWidth: '24px', minHeight: '24px', margin: '-4px -6px -4px 0', borderRadius: '4px', color: 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                </button>
              </span>
            )}
            {appliedTracking.trim() && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', borderRadius: '4px', padding: '2px 8px', fontSize: '11.5px', fontWeight: 600 }}>
                Tracking: {appliedTracking}
                <button
                  type="button"
                  onClick={handleClearTracking}
                  aria-label="Quitar filtro Tracking"
                  className="amex-focus-ring"
                  style={{ background: 'none', border: 'none', padding: 0, minWidth: '24px', minHeight: '24px', margin: '-4px -6px -4px 0', borderRadius: '4px', color: 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                </button>
              </span>
            )}
            {filterConsignatarios.map((nombre) => (
              <span
                key={nombre}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  backgroundColor: '#eff6ff',
                  color: '#1d4ed8',
                  border: '1px solid #bfdbfe',
                  borderRadius: '4px',
                  padding: '2px 8px',
                  fontSize: '11.5px',
                  fontWeight: 600,
                }}
              >
                Cliente: {nombre}
                <button
                  type="button"
                  onClick={() => onRemoveConsignatario(nombre)}
                  aria-label={`Quitar filtro Cliente ${nombre}`}
                  className="amex-focus-ring"
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    minWidth: '24px',
                    minHeight: '24px',
                    margin: '-4px -6px -4px 0',
                    borderRadius: '4px',
                    color: 'inherit',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                </button>
              </span>
            ))}
            {filterTipo.trim() && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', borderRadius: '4px', padding: '2px 8px', fontSize: '11.5px', fontWeight: 600 }}>
                Tipo: {filterTipo}
                <button
                  type="button"
                  onClick={() => { setFilterTipo(''); setCurrentPage(1); }}
                  aria-label="Quitar filtro Tipo"
                  className="amex-focus-ring"
                  style={{ background: 'none', border: 'none', padding: 0, minWidth: '24px', minHeight: '24px', margin: '-4px -6px -4px 0', borderRadius: '4px', color: 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                </button>
              </span>
            )}
            {filterEstado.trim() && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', borderRadius: '4px', padding: '2px 8px', fontSize: '11.5px', fontWeight: 600 }}>
                Estado: {filterEstado}
                <button
                  type="button"
                  onClick={() => { setFilterEstado(''); setCurrentPage(1); }}
                  aria-label="Quitar filtro Estado"
                  className="amex-focus-ring"
                  style={{ background: 'none', border: 'none', padding: 0, minWidth: '24px', minHeight: '24px', margin: '-4px -6px -4px 0', borderRadius: '4px', color: 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                </button>
              </span>
            )}
            {(filterFechaDesde.trim() || filterFechaHasta.trim()) && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#fff7ed', color: '#c2410c', border: '1px solid #fed7aa', borderRadius: '4px', padding: '2px 8px', fontSize: '11.5px', fontWeight: 600 }}>
                <span aria-hidden="true">📅</span> {filterFechaTipo === 'actualizado_en' ? 'Modificado' : 'Registro'}: {formatLimaDateRangeSummary(filterFechaDesde, filterFechaHasta).detailLabel}
                <button
                  type="button"
                  onClick={() => { applyDatePreset('all'); setCurrentPage(1); }}
                  aria-label="Quitar filtro Fecha"
                  className="amex-focus-ring"
                  style={{ background: 'none', border: 'none', padding: 0, minWidth: '24px', minHeight: '24px', margin: '-4px -6px -4px 0', borderRadius: '4px', color: 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                </button>
              </span>
            )}
            {(filterPesoMin.trim() || filterPesoMax.trim()) && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#fff7ed', color: '#c2410c', border: '1px solid #fed7aa', borderRadius: '4px', padding: '2px 8px', fontSize: '11.5px', fontWeight: 600 }}>
                <span aria-hidden="true">⚖</span> Peso: {formatWeightRangeSummary(filterPesoMin, filterPesoMax) || `${filterPesoMin || '0'} a ${filterPesoMax || '∞'} kg`}
                <button
                  type="button"
                  onClick={() => { setFilterPesoMin(''); setFilterPesoMax(''); setCurrentPage(1); }}
                  aria-label="Quitar filtro Peso"
                  className="amex-focus-ring"
                  style={{ background: 'none', border: 'none', padding: 0, minWidth: '24px', minHeight: '24px', margin: '-4px -6px -4px 0', borderRadius: '4px', color: 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                </button>
              </span>
            )}
            {filterSortBy !== DEFAULT_PACKAGE_SORT && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#fff7ed', color: '#c2410c', border: '1px solid #fed7aa', borderRadius: '4px', padding: '2px 8px', fontSize: '11.5px', fontWeight: 600 }}>
                <span aria-hidden="true">↕</span> Orden: {getPackageSortOption(filterSortBy).label}
                <button
                  type="button"
                  onClick={() => { setFilterSortBy(DEFAULT_PACKAGE_SORT); setCurrentPage(1); }}
                  aria-label="Restablecer orden predeterminado"
                  className="amex-focus-ring"
                  style={{ background: 'none', border: 'none', padding: 0, minWidth: '24px', minHeight: '24px', margin: '-4px -6px -4px 0', borderRadius: '4px', color: 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                </button>
              </span>
            )}
          </div>
        )}
      </search>

      {fetchError && (
        <div
          role="alert"
          style={{
            marginBottom: '12px',
            padding: '12px 16px',
            borderRadius: '8px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            fontSize: '13px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <AlertCircle style={{ width: '16px', height: '16px', color: '#dc2626', flexShrink: 0 }} aria-hidden="true" />
            <span style={{ fontWeight: 600 }}>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={onRetryFetch}
            className="amex-focus-ring"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid #fca5a5',
              backgroundColor: '#ffffff',
              color: '#b91c1c',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <RefreshCw style={{ width: '13px', height: '13px' }} aria-hidden="true" />
            <span>Reintentar</span>
          </button>
        </div>
      )}

      {/* Tabla Principal Estilo TIB */}
      <div
        ref={tableContainerRef}
        style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', overflow: 'hidden', scrollMarginTop: 'calc(72px + env(safe-area-inset-top))' }}
      >
        <TablePaginationBar
          position="top"
          currentPage={currentPage}
          totalPages={totalPages}
          paginationPages={paginationPages}
          onPageChange={(nextPage) => goToPage(nextPage, false)}
          summary={paginationSummary}
        />

        {hasTableHorizontalOverflow && (
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#f8fafc] border-b border-gray-200 text-xs">
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: '#374151' }}>
              <ArrowRightLeft style={{ width: '13px', height: '13px', color: '#ff5722' }} aria-hidden="true" />
              <span>Desliza para ver más datos</span>
            </div>
            <span style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 500 }}>
              ↔ 9 columnas
            </span>
          </div>
        )}

        {isSearching && (
          <div style={{ height: '3px', width: '100%', backgroundColor: '#ffedd5', overflow: 'hidden', position: 'relative' }}>
            <div
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: 0,
                backgroundColor: '#ff5722',
                borderRadius: '999px',
                animation: 'indeterminateBar 1s ease-in-out infinite alternate',
              }}
            />
          </div>
        )}

        <div
          ref={tableScrollRef}
          tabIndex={0}
          role="region"
          aria-label="Tabla de paquetes Warehouse"
          className="amex-table-scroll"
          style={{ width: '100%', WebkitOverflowScrolling: 'touch' }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
            <caption className="visually-hidden">Listado de paquetes en Warehouse</caption>
            <thead>
              <tr style={{ backgroundColor: '#f8f9fa', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                <th scope="col" style={{ padding: '12px 14px', minWidth: '120px' }}>WR</th>
                <th scope="col" style={{ padding: '12px 14px', minWidth: '145px' }}># TRACKING</th>
                <th scope="col" style={{ padding: '12px 14px', minWidth: '190px' }}>CLIENTE</th>
                <th scope="col" style={{ padding: '12px 14px', minWidth: '85px' }}>TIPO</th>
                <th scope="col" style={{ padding: '12px 14px', minWidth: '95px' }}>PESO(KG)</th>
                <th scope="col" style={{ padding: '12px 14px', minWidth: '135px' }}>ESTADO</th>
                <th scope="col" style={{ padding: '12px 14px', minWidth: '110px' }}>REGISTRADO</th>
                <th scope="col" style={{ padding: '12px 14px', minWidth: '110px' }}>MODIFICADO</th>
                <th scope="col" style={{ padding: '12px 14px', minWidth: '130px', textAlign: 'center' }}>DOCUMENTOS</th>
              </tr>
            </thead>

            <tbody style={{ opacity: isSearching ? 0.55 : 1, transition: 'opacity 0.2s ease' }}>
              {isLoading && paquetes.length === 0 ? (
                <WarehouseTableSkeletonRows rows={10} />
              ) : paquetes.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: '60px 16px', textAlign: 'center', color: '#6b7280' }}>
                    <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <Package style={{ width: '36px', height: '36px', color: '#d1d5db' }} aria-hidden="true" />
                      <span style={{ fontSize: '14px', fontWeight: 700, color: '#374151' }}>No se encontraron paquetes registrados</span>
                      <span style={{ fontSize: '12px', color: '#9ca3af' }}>Intenta ajustar los filtros de búsqueda o consulta tu número de Warehouse.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                paquetes.map((pkg, idx) => {
                  const creado = formatDateTimeTIB(pkg.creado_en);
                  const modificado = formatDateTimeTIB(pkg.actualizado_en || pkg.creado_en);
                  const estadoTexto = getEstadoTexto(pkg);
                  const photoCount = parseTibImageUrls(pkg.tib_imagen_url).length;

                  return (
                    <tr
                      key={pkg.id || pkg.numero_recibo_bodega}
                      style={{
                        borderBottom: '1px solid #f1f3f6',
                        backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafbfc',
                        transition: 'background-color 0.12s ease',
                      }}
                    >
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: '#111827', fontFamily: 'monospace', fontSize: '13px' }}>
                        {pkg.numero_recibo_bodega}
                      </td>
                      <td style={{ padding: '12px 14px', color: '#374151', fontFamily: 'monospace', fontSize: '12.5px' }}>
                        {pkg.tracking || '—'}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: '#111827' }}>
                        {pkg.nombre_consignatario || 'CLIENTE AMEX'}
                      </td>
                      <td style={{ padding: '12px 14px', color: '#4b5563', textTransform: 'uppercase', fontSize: '12px', fontWeight: 600 }}>
                        {pkg.tipo_empaque || 'CAJA'}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: '#111827' }}>
                        {pkg.peso_kg != null ? Number(pkg.peso_kg).toFixed(2) : '—'}
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: 700, color: '#1f2937', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                        {estadoTexto}
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: '12px', color: '#4b5563', lineHeight: '1.3' }}>
                        <div style={{ fontWeight: 600, color: '#111827' }}>{creado.date}</div>
                        <div style={{ fontSize: '11px', color: '#9ca3af' }}>{creado.time}</div>
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: '12px', color: '#4b5563', lineHeight: '1.3' }}>
                        <div style={{ fontWeight: 600, color: '#111827' }}>{modificado.date}</div>
                        <div style={{ fontSize: '11px', color: '#9ca3af' }}>{modificado.time}</div>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        {photoCount > 0 ? (
                          <button
                            type="button"
                            className="amex-focus-ring"
                            onClick={() => {
                              onSelectPhoto({
                                url: pkg.tib_imagen_url!,
                                wr: pkg.numero_recibo_bodega,
                                consignatario: pkg.nombre_consignatario,
                                pesoKg: pkg.peso_kg,
                                tipoBulto: pkg.tipo_empaque,
                                tracking: pkg.tracking || null,
                              });
                              trackPortalEvent({
                                usuario_email: userEmail,
                                tipo_evento: 'VER_FOTO_ALMACEN',
                                detalles: { wr: pkg.numero_recibo_bodega, url: pkg.tib_imagen_url },
                              });
                            }}
                            style={{
                              backgroundColor: '#fff7ed',
                              color: '#c2410c',
                              border: '1px solid #ffedd5',
                              borderRadius: '6px',
                              padding: '6px 12px',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              whiteSpace: 'nowrap',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                            }}
                            title={
                              photoCount > 1
                                ? `Ver ${photoCount} fotos tomadas en bodega Miami`
                                : 'Ver foto tomada en bodega Miami'
                            }
                          >
                            <Camera style={{ width: '14px', height: '14px', color: '#ea580c' }} aria-hidden="true" />
                            <span>{photoCount > 1 ? `Ver fotos (${photoCount})` : 'Ver imagen'}</span>
                          </button>
                        ) : (
                          <span
                            style={{
                              backgroundColor: '#f3f4f6',
                              color: '#9ca3af',
                              border: '1px solid #e5e7eb',
                              borderRadius: '6px',
                              padding: '6px 12px',
                              fontSize: '12px',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                            }}
                          >
                            <Camera style={{ width: '14px', height: '14px', opacity: 0.5 }} aria-hidden="true" />
                            <span>Sin imagen</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <TablePaginationBar
          position="bottom"
          currentPage={currentPage}
          totalPages={totalPages}
          paginationPages={paginationPages}
          onPageChange={(nextPage) => goToPage(nextPage, true)}
          summary={paginationSummary}
        />
      </div>
    </>
  );
}
