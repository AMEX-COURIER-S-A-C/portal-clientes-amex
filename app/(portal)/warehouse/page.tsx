'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { supabasePortal } from '@/lib/supabase/portal-client';
import { authFetch } from '@/lib/portal/authFetch';
import { trackPortalEvent } from '@/lib/analytics/tracker';
import { usePortalSession } from '@/components/portal/PortalShell';
import WarehouseView from '@/components/warehouse/WarehouseView';
import { PaqueteTIB, SelectedWarehousePhoto } from '@/lib/portal/types';
import { getLimaDatePresetRange } from '@/lib/portal/limaTime';
import {
  DEFAULT_PACKAGE_SORT,
  normalizePackageSortBy,
  type PackageSortBy,
} from '@/lib/portal/packageQueryOptions';
import { computePaginationPages } from '@/lib/portal/pagination';

const PhotoLightboxModal = dynamic(() => import('@/components/warehouse/PhotoLightboxModal'), {
  ssr: false,
});

const WAREHOUSE_STORAGE_KEY = 'amex_warehouse_state_v1';

interface SavedWarehouseState {
  currentPage?: number;
  filterWr?: string;
  filterTracking?: string;
  filterConsignatario?: string;
  filterConsignatarios?: string[];
  filterTipo?: string;
  filterEstado?: string;
  filterFechaTipo?: 'creado_en' | 'actualizado_en';
  filterFechaDesde?: string;
  filterFechaHasta?: string;
  filterPesoMin?: string;
  filterPesoMax?: string;
  filterSortBy?: PackageSortBy;
  datePreset?: string;
  showAdvancedFilters?: boolean;
}

function normalizeSavedConsignatarios(saved: SavedWarehouseState): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const pushClean = (raw: unknown) => {
    if (typeof raw !== 'string') return;
    const clean = raw.trim();
    if (!clean || seen.has(clean)) return;
    if (result.length >= 50) return;
    seen.add(clean);
    result.push(clean);
  };
  if (Array.isArray(saved.filterConsignatarios)) {
    for (const item of saved.filterConsignatarios) {
      pushClean(item);
    }
  } else if (typeof saved.filterConsignatario === 'string') {
    pushClean(saved.filterConsignatario);
  }
  return result;
}

function readSavedWarehouseState(): SavedWarehouseState {
  if (typeof window === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(WAREHOUSE_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

export default function WarehousePage() {
  const {
    user,
    isSuperadmin,
    isInternalStaff,
    canExportExcel,
    totalSystemCount,
    setTotalSystemCount,
    showToast,
  } = usePortalSession();

  const initialSaved = useMemo(() => readSavedWarehouseState(), []);

  const [paquetes, setPaquetes] = useState<PaqueteTIB[]>([]);
  const [totalFilteredCount, setTotalFilteredCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const hasInitialDataLoaded = useRef(false);

  // Filtros individuales estilo TIB (borrador en input + término aplicado para WR y Tracking)
  const [filterWr, setFilterWr] = useState(initialSaved.filterWr || '');
  const [filterTracking, setFilterTracking] = useState(initialSaved.filterTracking || '');
  const [appliedWr, setAppliedWr] = useState((initialSaved.filterWr || '').trim());
  const [appliedTracking, setAppliedTracking] = useState((initialSaved.filterTracking || '').trim());
  const [filterConsignatarios, setFilterConsignatarios] = useState<string[]>(() =>
    normalizeSavedConsignatarios(initialSaved)
  );
  const [filterTipo, setFilterTipo] = useState(initialSaved.filterTipo || '');
  const [filterEstado, setFilterEstado] = useState(initialSaved.filterEstado || '');

  // Selector Desplegable Inteligente de Consignatario
  const [isConsignatarioFilterOpen, setIsConsignatarioFilterOpen] = useState(false);
  const [consignatarioSearchTerm, setConsignatarioSearchTerm] = useState('');
  const [consignatarioOptions, setConsignatarioOptions] = useState<any[]>([]);
  const [consignatarioOptionsTotal, setConsignatarioOptionsTotal] = useState(0);
  const [isLoadingConsignatarioOptions, setIsLoadingConsignatarioOptions] = useState(false);
  const consignatarioDropdownRef = useRef<HTMLDivElement>(null);

  // Filtros avanzados, rangos y fechas profesionales
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(Boolean(initialSaved.showAdvancedFilters));
  const [filterFechaTipo, setFilterFechaTipo] = useState<'creado_en' | 'actualizado_en'>(
    initialSaved.filterFechaTipo === 'actualizado_en' ? 'actualizado_en' : 'creado_en'
  );
  const [filterFechaDesde, setFilterFechaDesde] = useState(initialSaved.filterFechaDesde || '');
  const [filterFechaHasta, setFilterFechaHasta] = useState(initialSaved.filterFechaHasta || '');
  const [filterPesoMin, setFilterPesoMin] = useState(initialSaved.filterPesoMin || '');
  const [filterPesoMax, setFilterPesoMax] = useState(initialSaved.filterPesoMax || '');
  const [filterSortBy, setFilterSortBy] = useState<PackageSortBy>(
    normalizePackageSortBy(initialSaved.filterSortBy)
  );
  const [datePreset, setDatePreset] = useState<string>(initialSaved.datePreset || 'all');

  // Paginación estilo TIB (50 filas por página)
  const [currentPage, setCurrentPage] = useState<number>(
    initialSaved.currentPage && initialSaved.currentPage > 0 ? initialSaved.currentPage : 1
  );
  const itemsPerPage = 50;

  // Modal para ver foto
  const [selectedPhoto, setSelectedPhoto] = useState<SelectedWarehousePhoto | null>(null);
  const [openingPhotoIndex, setOpeningPhotoIndex] = useState<number | null>(null);
  const [photoOpenError, setPhotoOpenError] = useState<string | null>(null);
  const [fallbackPhotoUrl, setFallbackPhotoUrl] = useState<{ url: string; label: string } | null>(null);

  // Guardar estado de filtros y página actual en sessionStorage de la pestaña
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: SavedWarehouseState = {
        currentPage,
        filterWr: appliedWr,
        filterTracking: appliedTracking,
        filterConsignatarios,
        filterTipo,
        filterEstado,
        filterFechaTipo,
        filterFechaDesde,
        filterFechaHasta,
        filterPesoMin,
        filterPesoMax,
        filterSortBy,
        datePreset,
        showAdvancedFilters,
      };
      sessionStorage.setItem(WAREHOUSE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }, [
    currentPage,
    appliedWr,
    appliedTracking,
    filterConsignatarios,
    filterTipo,
    filterEstado,
    filterFechaTipo,
    filterFechaDesde,
    filterFechaHasta,
    filterPesoMin,
    filterPesoMax,
    filterSortBy,
    datePreset,
    showAdvancedFilters,
  ]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsConsignatarioFilterOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!isConsignatarioFilterOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (consignatarioDropdownRef.current && !consignatarioDropdownRef.current.contains(e.target as Node)) {
        setIsConsignatarioFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isConsignatarioFilterOpen]);

  const fetchTotalSystemCount = useCallback(async (email?: string | null) => {
    if (!email) return;
    try {
      const res = await authFetch('/api/paquetes-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, onlySystemCount: true }),
      }).catch(() => null);
      if (res && res.ok) {
        const json = await res.json().catch(() => null);
        if (typeof json?.systemCount === 'number') {
          setTotalSystemCount(json.systemCount);
        }
      }
    } catch (e) {
      console.warn('Error fetching total system count:', e);
    }
  }, [setTotalSystemCount]);

  const latestFiltersRef = useRef({
    wr: appliedWr,
    tracking: appliedTracking,
    consignatarios: filterConsignatarios,
    tipo: filterTipo,
    estado: filterEstado,
    fechaTipo: filterFechaTipo,
    fechaDesde: filterFechaDesde,
    fechaHasta: filterFechaHasta,
    pesoMin: filterPesoMin,
    pesoMax: filterPesoMax,
    sortBy: filterSortBy,
  });

  useEffect(() => {
    latestFiltersRef.current = {
      wr: appliedWr,
      tracking: appliedTracking,
      consignatarios: filterConsignatarios,
      tipo: filterTipo,
      estado: filterEstado,
      fechaTipo: filterFechaTipo,
      fechaDesde: filterFechaDesde,
      fechaHasta: filterFechaHasta,
      pesoMin: filterPesoMin,
      pesoMax: filterPesoMax,
      sortBy: filterSortBy,
    };
  }, [
    appliedWr,
    appliedTracking,
    filterConsignatarios,
    filterTipo,
    filterEstado,
    filterFechaTipo,
    filterFechaDesde,
    filterFechaHasta,
    filterPesoMin,
    filterPesoMax,
    filterSortBy,
  ]);

  const fetchPaquetes = useCallback(
    async (
      email?: string | null,
      page: number = 1,
      customFilters?: {
        wr?: string;
        tracking?: string;
        consignatarios?: string[];
        tipo?: string;
        estado?: string;
        fechaTipo?: 'creado_en' | 'actualizado_en';
        fechaDesde?: string;
        fechaHasta?: string;
        pesoMin?: string;
        pesoMax?: string;
        sortBy?: PackageSortBy;
      }
    ) => {
      if (!email) return;

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setFetchError(null);
      if (!hasInitialDataLoaded.current) {
        setIsLoading(true);
      } else {
        setIsSearching(true);
      }

      try {
        const current = latestFiltersRef.current;
        const activeWr = customFilters?.wr !== undefined ? customFilters.wr : current.wr;
        const activeTracking = customFilters?.tracking !== undefined ? customFilters.tracking : current.tracking;
        const activeConsignatarios =
          customFilters?.consignatarios !== undefined ? customFilters.consignatarios : current.consignatarios;
        const activeTipo = customFilters?.tipo !== undefined ? customFilters.tipo : current.tipo;
        const activeEstado = customFilters?.estado !== undefined ? customFilters.estado : current.estado;
        const activeFechaTipo = customFilters?.fechaTipo !== undefined ? customFilters.fechaTipo : current.fechaTipo;
        const activeFechaDesde = customFilters?.fechaDesde !== undefined ? customFilters.fechaDesde : current.fechaDesde;
        const activeFechaHasta = customFilters?.fechaHasta !== undefined ? customFilters.fechaHasta : current.fechaHasta;
        const activePesoMin = customFilters?.pesoMin !== undefined ? customFilters.pesoMin : current.pesoMin;
        const activePesoMax = customFilters?.pesoMax !== undefined ? customFilters.pesoMax : current.pesoMax;
        const activeSortBy = customFilters?.sortBy !== undefined ? customFilters.sortBy : current.sortBy;

        const res = await authFetch('/api/paquetes-portal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            email,
            page,
            itemsPerPage,
            filters: {
              wr: activeWr,
              tracking: activeTracking,
              consignatario: activeConsignatarios.length === 1 ? activeConsignatarios[0] : '',
              consignatarios: activeConsignatarios,
              tipo: activeTipo,
              estado: activeEstado,
              fechaTipo: activeFechaTipo,
              fechaDesde: activeFechaDesde,
              fechaHasta: activeFechaHasta,
              pesoMin: activePesoMin,
              pesoMax: activePesoMax,
              sortBy: activeSortBy,
            },
          }),
        });

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.error || 'Error al consultar paquetes');
        }

        const data = json.paquetes || [];
        setPaquetes(data);
        setFetchError(null);
        hasInitialDataLoaded.current = true;

        const countNum = json.count ?? data.length;
        setTotalFilteredCount(countNum);

        const hasFilters = Boolean(
          activeWr.trim() ||
            activeTracking.trim() ||
            activeConsignatarios.length > 0 ||
            activeTipo.trim() ||
            activeEstado.trim() ||
            activeFechaDesde.trim() ||
            activeFechaHasta.trim() ||
            activePesoMin.trim() ||
            activePesoMax.trim()
        );
        if (!hasFilters) {
          setTotalSystemCount(countNum);
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        console.error('Error fetching paquetes cliente:', err?.message || err);
        setFetchError(
          err?.message || 'No se pudieron cargar los paquetes. Verifica tu conexión e intenta nuevamente.'
        );
      } finally {
        if (abortControllerRef.current === controller) {
          setIsLoading(false);
          setIsSearching(false);
          setIsRefreshing(false);
        }
      }
    },
    [itemsPerPage, setTotalSystemCount]
  );

  // Carga inicial al entrar a "/warehouse"
  const initialLoadedRef = useRef(false);
  useEffect(() => {
    if (!user?.email) return;
    if (initialLoadedRef.current) return;
    initialLoadedRef.current = true;

    const cur = latestFiltersRef.current;
    const hasRestoredFilters = Boolean(
      cur.wr.trim() ||
        cur.tracking.trim() ||
        cur.consignatarios.length > 0 ||
        cur.tipo.trim() ||
        cur.estado.trim() ||
        cur.fechaDesde.trim() ||
        cur.fechaHasta.trim() ||
        cur.pesoMin.trim() ||
        cur.pesoMax.trim()
    );
    if (hasRestoredFilters && totalSystemCount === 0) {
      fetchTotalSystemCount(user.email);
    }
    fetchPaquetes(user.email, currentPage);
  }, [user?.email, currentPage, totalSystemCount, fetchPaquetes, fetchTotalSystemCount]);

  // Cargar opciones para el Selector Desplegable Inteligente de Consignatario
  useEffect(() => {
    if (!isConsignatarioFilterOpen || !user?.email) return;
    let cancelled = false;
    setIsLoadingConsignatarioOptions(true);

    const timer = setTimeout(async () => {
      try {
        const res = await authFetch(
          `/api/listado-amex?email=${encodeURIComponent(user.email)}&search=${encodeURIComponent(consignatarioSearchTerm.trim())}&limit=40`
        );
        const json = await res.json();
        if (!cancelled && res.ok) {
          setConsignatarioOptions(json.clientes || []);
          setConsignatarioOptionsTotal(json.total || 0);
        }
      } catch (err) {
        console.warn('Error al cargar opciones de consignatarios:', err);
      } finally {
        if (!cancelled) setIsLoadingConsignatarioOptions(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isConsignatarioFilterOpen, consignatarioSearchTerm, user?.email]);

  const isInitialFilterMount = useRef(true);
  useEffect(() => {
    if (!user?.email) return;
    if (isInitialFilterMount.current) {
      isInitialFilterMount.current = false;
      return;
    }

    // Los campos de texto (# Warehouse y # Tracking) solo buscan al pulsar Enter o el botón de lupa/BUSCAR.
    // Los selectores (Consignatarios, Tipo, Estado, Fechas, Peso) y la paginación sí recargan automáticamente.
    const dropdownTimer = setTimeout(() => {
      fetchPaquetes(user.email, currentPage);
    }, 300);

    return () => clearTimeout(dropdownTimer);
  }, [
    user?.email,
    currentPage,
    filterConsignatarios,
    filterTipo,
    filterEstado,
    filterFechaTipo,
    filterFechaDesde,
    filterFechaHasta,
    filterPesoMin,
    filterPesoMax,
    filterSortBy,
    fetchPaquetes,
  ]);

  const closePhotoModal = useCallback(() => {
    setSelectedPhoto(null);
    setOpeningPhotoIndex(null);
    setPhotoOpenError(null);
    setFallbackPhotoUrl(null);
  }, []);

  const handleOpenOriginalPhoto = useCallback(async (wr: string, photoIndex: number) => {
    setPhotoOpenError(null);
    setFallbackPhotoUrl(null);
    setOpeningPhotoIndex(photoIndex);
    const popup = window.open('', '_blank');
    if (popup) {
      try {
        const doc = popup.document;
        doc.title = `Cargando foto ${wr} — AMEX Courier`;
        if (doc.body) {
          doc.body.style.margin = '0';

          const wrapper = doc.createElement('div');
          Object.assign(wrapper.style, {
            fontFamily: 'system-ui, -apple-system, sans-serif',
            backgroundColor: '#0f172a',
            color: '#f8fafc',
            minHeight: '100dvh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0',
            padding: '24px',
            textAlign: 'center',
            boxSizing: 'border-box',
          });

          const content = doc.createElement('div');

          const heading = doc.createElement('p');
          heading.textContent = 'Cargando foto original...';
          Object.assign(heading.style, {
            fontSize: '16px',
            fontWeight: '700',
            margin: '0 0 6px',
          });

          const subtext = doc.createElement('p');
          subtext.textContent = 'Un momento por favor';
          Object.assign(subtext.style, {
            fontSize: '13px',
            color: '#94a3b8',
            margin: '0',
          });

          content.append(heading, subtext);
          wrapper.append(content);
          doc.body.replaceChildren(wrapper);
        }
      } catch {
        // Ignorar si un WebView bloquea acceso al documento en blanco
      }
    }

    try {
      const {
        data: { session },
      } = await supabasePortal.auth.getSession();
      if (!session?.access_token) {
        popup?.close();
        setPhotoOpenError('Tu sesión expiró. Recarga la página para ver la foto.');
        return;
      }

      const res = await authFetch('/api/foto/sign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ wr, index: photoIndex }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.url) {
        popup?.close();
        setPhotoOpenError(json?.error || 'No se pudo abrir la foto en tamaño original.');
        return;
      }

      if (popup) {
        if (!popup.closed) {
          popup.opener = null;
          popup.location.href = json.url;
        } else {
          setFallbackPhotoUrl({ url: json.url, label: 'Abrir foto en tamaño original' });
        }
      } else {
        const opened = window.open(json.url, '_blank', 'noopener,noreferrer');
        if (!opened) {
          setFallbackPhotoUrl({ url: json.url, label: 'Abrir foto en tamaño original' });
          setPhotoOpenError('Tu navegador bloqueó la pestaña emergente. Toca el enlace directo de abajo:');
        }
      }
    } catch {
      popup?.close();
      setPhotoOpenError('Error de conexión al abrir la foto en tamaño original.');
    } finally {
      setOpeningPhotoIndex(null);
    }
  }, []);

  const applyDatePreset = (preset: string) => {
    setDatePreset(preset);
    const { desde, hasta } = getLimaDatePresetRange(preset);
    setFilterFechaDesde(desde);
    setFilterFechaHasta(hasta);
  };

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (appliedWr.trim()) count++;
    if (appliedTracking.trim()) count++;
    if (filterConsignatarios.length > 0) count++;
    if (filterTipo.trim()) count++;
    if (filterEstado.trim()) count++;
    if (filterFechaDesde.trim() || filterFechaHasta.trim()) count++;
    if (filterPesoMin.trim() || filterPesoMax.trim()) count++;
    if (filterSortBy !== DEFAULT_PACKAGE_SORT) count++;
    return count;
  }, [
    appliedWr,
    appliedTracking,
    filterConsignatarios,
    filterTipo,
    filterEstado,
    filterFechaDesde,
    filterFechaHasta,
    filterPesoMin,
    filterPesoMax,
    filterSortBy,
  ]);

  const advancedFiltersCount = useMemo(() => {
    let count = 0;
    if (filterFechaDesde.trim() || filterFechaHasta.trim()) count++;
    if (filterPesoMin.trim() || filterPesoMax.trim()) count++;
    if (filterSortBy !== DEFAULT_PACKAGE_SORT) count++;
    return count;
  }, [filterFechaDesde, filterFechaHasta, filterPesoMin, filterPesoMax, filterSortBy]);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    if (activeFiltersCount > 0) {
      fetchTotalSystemCount(user?.email);
    }
    fetchPaquetes(user?.email, currentPage);
  };

  const handleClearWr = () => {
    setFilterWr('');
    if (!appliedWr) return;
    setAppliedWr('');
    latestFiltersRef.current = { ...latestFiltersRef.current, wr: '' };
    if (currentPage !== 1) {
      setCurrentPage(1);
    } else {
      fetchPaquetes(user?.email, 1, { wr: '' });
    }
  };

  const handleClearTracking = () => {
    setFilterTracking('');
    if (!appliedTracking) return;
    setAppliedTracking('');
    latestFiltersRef.current = { ...latestFiltersRef.current, tracking: '' };
    if (currentPage !== 1) {
      setCurrentPage(1);
    } else {
      fetchPaquetes(user?.email, 1, { tracking: '' });
    }
  };

  const handleToggleConsignatario = (nombre: string) => {
    const clean = nombre.trim();
    if (!clean) return;
    const exists = filterConsignatarios.includes(clean);
    if (!exists && filterConsignatarios.length >= 50) {
      showToast('error', 'Puedes filtrar hasta 50 consignatarios a la vez.');
      return;
    }
    const next = exists
      ? filterConsignatarios.filter((item) => item !== clean)
      : [...filterConsignatarios, clean];
    if (user?.email) {
      setIsSearching(true);
    }
    setFilterConsignatarios(next);
    if (currentPage !== 1) {
      setCurrentPage(1);
    }
  };

  const handleAddConsignatario = (nombre: string) => {
    const clean = nombre.trim();
    if (!clean || filterConsignatarios.includes(clean)) return;
    if (filterConsignatarios.length >= 50) {
      showToast('error', 'Puedes filtrar hasta 50 consignatarios a la vez.');
      return;
    }
    if (user?.email) {
      setIsSearching(true);
    }
    setFilterConsignatarios((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    if (currentPage !== 1) {
      setCurrentPage(1);
    }
  };

  const handleRemoveConsignatario = (nombre: string) => {
    const clean = nombre.trim();
    if (!clean || !filterConsignatarios.includes(clean)) return;
    if (user?.email) {
      setIsSearching(true);
    }
    setFilterConsignatarios((prev) => prev.filter((item) => item !== clean));
    if (currentPage !== 1) {
      setCurrentPage(1);
    }
  };

  const handleClearConsignatarios = () => {
    if (filterConsignatarios.length === 0) return;
    if (user?.email) {
      setIsSearching(true);
    }
    setFilterConsignatarios([]);
    if (currentPage !== 1) {
      setCurrentPage(1);
    }
  };

  const handleClearFilters = () => {
    setFilterWr('');
    setFilterTracking('');
    setAppliedWr('');
    setAppliedTracking('');
    setFilterConsignatarios([]);
    setConsignatarioSearchTerm('');
    setIsConsignatarioFilterOpen(false);
    setFilterTipo('');
    setFilterEstado('');
    setFilterFechaTipo('creado_en');
    setFilterFechaDesde('');
    setFilterFechaHasta('');
    setFilterPesoMin('');
    setFilterPesoMax('');
    setFilterSortBy(DEFAULT_PACKAGE_SORT);
    setDatePreset('all');
    setCurrentPage(1);
    latestFiltersRef.current = {
      ...latestFiltersRef.current,
      wr: '',
      tracking: '',
      consignatarios: [],
      tipo: '',
      estado: '',
      fechaTipo: 'creado_en',
      fechaDesde: '',
      fechaHasta: '',
      pesoMin: '',
      pesoMax: '',
      sortBy: DEFAULT_PACKAGE_SORT,
    };
    try {
      sessionStorage.removeItem(WAREHOUSE_STORAGE_KEY);
    } catch {
      // Ignorar
    }
    fetchPaquetes(user?.email, 1, {
      wr: '',
      tracking: '',
      consignatarios: [],
      tipo: '',
      estado: '',
      fechaTipo: 'creado_en',
      fechaDesde: '',
      fechaHasta: '',
      pesoMin: '',
      pesoMax: '',
      sortBy: DEFAULT_PACKAGE_SORT,
    });
  };

  const handleSearchClick = () => {
    const nextWr = filterWr.trim();
    const nextTracking = filterTracking.trim();
    setAppliedWr(nextWr);
    setAppliedTracking(nextTracking);
    latestFiltersRef.current = {
      ...latestFiltersRef.current,
      wr: nextWr,
      tracking: nextTracking,
    };
    if (currentPage !== 1) {
      setIsSearching(true);
      setCurrentPage(1);
    } else {
      fetchPaquetes(user?.email, 1, { wr: nextWr, tracking: nextTracking });
    }

    const consignatariosLabel = filterConsignatarios.join(', ');
    const queryTerms = [nextWr, nextTracking, consignatariosLabel].filter(Boolean).join(' | ');
    if (queryTerms || filterEstado || filterTipo) {
      trackPortalEvent({
        usuario_email: user?.email,
        tipo_evento: 'BUSQUEDA_INVENTARIO',
        detalles: {
          wr: nextWr || undefined,
          tracking: nextTracking || undefined,
          consignatario: filterConsignatarios.length === 1 ? filterConsignatarios[0] : undefined,
          consignatarios: filterConsignatarios.length > 0 ? filterConsignatarios : undefined,
          estado: filterEstado.trim() || undefined,
          query: queryTerms,
        },
      });
    }
  };

  const totalPages = Math.ceil(totalFilteredCount / itemsPerPage) || 1;

  const paginationPages = useMemo(
    () => computePaginationPages(currentPage, totalPages, 5),
    [currentPage, totalPages]
  );

  return (
    <>
      <WarehouseView
        userEmail={user?.email}
        isSuperadmin={isSuperadmin}
        hasGlobalWarehouseAccess={isSuperadmin || isInternalStaff}
        canExportExcel={canExportExcel}
        paquetes={paquetes}
        totalSystemCount={totalSystemCount}
        totalFilteredCount={totalFilteredCount}
        isLoading={isLoading}
        isSearching={isSearching}
        isRefreshing={isRefreshing}
        fetchError={fetchError}
        currentPage={currentPage}
        totalPages={totalPages}
        paginationPages={paginationPages}
        setCurrentPage={setCurrentPage}
        filterWr={filterWr}
        setFilterWr={setFilterWr}
        appliedWr={appliedWr}
        filterTracking={filterTracking}
        setFilterTracking={setFilterTracking}
        appliedTracking={appliedTracking}
        handleClearWr={handleClearWr}
        handleClearTracking={handleClearTracking}
        filterConsignatarios={filterConsignatarios}
        onToggleConsignatario={handleToggleConsignatario}
        onAddConsignatario={handleAddConsignatario}
        onRemoveConsignatario={handleRemoveConsignatario}
        onClearConsignatarios={handleClearConsignatarios}
        filterTipo={filterTipo}
        setFilterTipo={setFilterTipo}
        filterEstado={filterEstado}
        setFilterEstado={setFilterEstado}
        isConsignatarioFilterOpen={isConsignatarioFilterOpen}
        setIsConsignatarioFilterOpen={setIsConsignatarioFilterOpen}
        consignatarioSearchTerm={consignatarioSearchTerm}
        setConsignatarioSearchTerm={setConsignatarioSearchTerm}
        consignatarioOptions={consignatarioOptions}
        consignatarioOptionsTotal={consignatarioOptionsTotal}
        isLoadingConsignatarioOptions={isLoadingConsignatarioOptions}
        consignatarioDropdownRef={consignatarioDropdownRef}
        showAdvancedFilters={showAdvancedFilters}
        setShowAdvancedFilters={setShowAdvancedFilters}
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
        activeFiltersCount={activeFiltersCount}
        advancedFiltersCount={advancedFiltersCount}
        applyDatePreset={applyDatePreset}
        handleManualRefresh={handleManualRefresh}
        handleSearchClick={handleSearchClick}
        handleClearFilters={handleClearFilters}
        onRetryFetch={() => fetchPaquetes(user?.email, currentPage)}
        onSelectPhoto={(photo) => {
          setPhotoOpenError(null);
          setFallbackPhotoUrl(null);
          setOpeningPhotoIndex(null);
          setSelectedPhoto(photo);
        }}
        onShowErrorToast={(msg) => showToast('error', msg)}
      />

      <PhotoLightboxModal
        selectedPhoto={selectedPhoto}
        openingPhotoIndex={openingPhotoIndex}
        photoOpenError={photoOpenError}
        fallbackPhotoUrl={fallbackPhotoUrl}
        onClose={closePhotoModal}
        onOpenOriginalPhoto={handleOpenOriginalPhoto}
      />
    </>
  );
}
