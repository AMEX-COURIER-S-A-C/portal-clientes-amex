'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronsDownUp,
  ChevronsUpDown,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  ShieldAlert,
  Tags,
  X,
} from 'lucide-react';
import { usePortalSession } from '@/components/portal/PortalShell';
import TablePaginationBar from '@/components/ui/TablePaginationBar';
import { authFetch } from '@/lib/portal/authFetch';
import {
  formatLimaDateForInput,
  getLimaDatePresetRange,
} from '@/lib/portal/limaTime';
import type {
  RotuloEstado,
  RotuloFechaTipo,
  RotulosStats,
  RotuloSortMode,
  RotuloVistaMode,
  SolicitudRotuloAgencia,
  SolicitudRotuloEvidencia,
} from '@/lib/rotulos/types';
import RotuloFiltersBar from './RotuloFiltersBar';
import RotuloSolicitudCard from './RotuloSolicitudCard';
import RotuloSolicitudFormModal, { type ClienteOption } from './RotuloSolicitudFormModal';
import {
  RotuloDispatchModal,
  RotuloObserveModal,
  RotuloPackModal,
} from './RotuloWorkflowModals';
import NativeModalDialog from '@/components/ui/NativeModalDialog';

function formatLimaDayGroupHeader(iso: string): { ymd: string; label: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { ymd: 'sin-fecha', label: 'Sin fecha' };
  const ymd = formatLimaDateForInput(d);
  const todayYmd = formatLimaDateForInput(new Date());
  const yesterdayDate = new Date(Date.now() - 86_400_000);
  const yesterdayYmd = formatLimaDateForInput(yesterdayDate);

  const formatted = new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);

  if (ymd === todayYmd) return { ymd, label: `Hoy · ${formatted}` };
  if (ymd === yesterdayYmd) return { ymd, label: `Ayer · ${formatted}` };
  return { ymd, label: formatted };
}

export default function RotulosBoletasView() {
  const {
    user,
    role,
    isSuperadmin,
    isInternalStaff,
    canExportExcel,
    rotulosPermissions,
    showToast,
  } = usePortalSession();

  const isStaffOrAdmin = isSuperadmin || isInternalStaff;
  const hasAnyStaffPermission =
    isSuperadmin ||
    rotulosPermissions.puedePreparar ||
    rotulosPermissions.puedeEmbalar ||
    rotulosPermissions.puedeDespachar;

  const [activeTab, setActiveTab] = useState<'cliente' | 'operacion'>(
    isStaffOrAdmin ? 'operacion' : 'cliente'
  );

  useEffect(() => {
    setActiveTab(isStaffOrAdmin ? 'operacion' : 'cliente');
  }, [isStaffOrAdmin]);

  // Estado por defecto inteligente según área interna (Almacén va directo a EN_PREPARACION)
  const defaultEstado =
    isStaffOrAdmin &&
    !isSuperadmin &&
    !rotulosPermissions.puedePreparar &&
    rotulosPermissions.puedeEmbalar
      ? 'EN_PREPARACION'
      : 'TODOS';

  const [vista, setVista] = useState<RotuloVistaMode>('bandeja');
  const [searchQuery, setSearchQuery] = useState('');
  const [estado, setEstado] = useState<string>(defaultEstado);
  const [agencia, setAgencia] = useState('TODAS');
  const [modalidad, setModalidad] = useState('TODAS');
  const [rezagadosOnly, setRezagadosOnly] = useState(false);
  const [sortBy, setSortBy] = useState<RotuloSortMode>('recientes');
  const [fechaTipo, setFechaTipo] = useState<RotuloFechaTipo>('creado_en');
  const [datePreset, setDatePreset] = useState('thisMonth');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [selectedClienteId, setSelectedClienteId] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  const [items, setItems] = useState<SolicitudRotuloAgencia[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<RotulosStats>({
    pendientes: 0,
    observados: 0,
    enPreparacion: 0,
    embalados: 0,
    despachadosHoy: 0,
    rezagados24h: 0,
  });
  const [clientes, setClientes] = useState<ClienteOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  // Modales
  const [formModal, setFormModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit' | 'duplicate';
    item: SolicitudRotuloAgencia | null;
  }>({ open: false, mode: 'create', item: null });
  const [observeTarget, setObserveTarget] = useState<SolicitudRotuloAgencia | null>(null);
  const [packTarget, setPackTarget] = useState<SolicitudRotuloAgencia | null>(null);
  const [dispatchTarget, setDispatchTarget] = useState<SolicitudRotuloAgencia | null>(null);
  const [previewEvidence, setPreviewEvidence] = useState<SolicitudRotuloEvidencia | null>(null);

  const applyDatePreset = useCallback((preset: string) => {
    setDatePreset(preset);
    if (preset === 'all') {
      setFechaDesde('');
      setFechaHasta('');
      return;
    }
    const range = getLimaDatePresetRange(preset);
    setFechaDesde(range.desde);
    setFechaHasta(range.hasta);
  }, []);

  const loadSolicitudes = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        scope: activeTab,
        vista,
        estado,
        agencia,
        modalidad,
        sort: sortBy,
        fechaTipo,
        page: String(page),
        limit: String(limit),
      });

      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (rezagadosOnly) params.set('rezagados', '1');
      if (selectedClienteId) params.set('clienteId', selectedClienteId);
      if (vista === 'historial') {
        if (datePreset && datePreset !== 'custom') params.set('datePreset', datePreset);
        if (fechaDesde) params.set('fechaDesde', fechaDesde);
        if (fechaHasta) params.set('fechaHasta', fechaHasta);
      }
      if (isStaffOrAdmin && clientes.length === 0) {
        params.set('includeClientes', '1');
      }

      const res = await authFetch(`/api/rotulos-boletas?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Error cargando Rótulos y Boletas');

      setItems(json.items || []);
      setTotal(json.total ?? 0);
      if (json.stats) setStats(json.stats);
      if (Array.isArray(json.clientes)) setClientes(json.clientes);
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Error cargando avisos');
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    vista,
    estado,
    agencia,
    modalidad,
    sortBy,
    fechaTipo,
    page,
    limit,
    searchQuery,
    rezagadosOnly,
    selectedClienteId,
    datePreset,
    fechaDesde,
    fechaHasta,
    isStaffOrAdmin,
    clientes.length,
    showToast,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadSolicitudes();
    }, searchQuery.trim() ? 220 : 20);
    return () => window.clearTimeout(timer);
  }, [loadSolicitudes, searchQuery]);

  const handleCancelSolicitud = async (item: SolicitudRotuloAgencia) => {
    if (!window.confirm(`¿Deseas anular el aviso ${item.codigo_solicitud}?`)) return;
    try {
      const res = await authFetch(`/api/rotulos-boletas/${item.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'No se pudo anular el aviso.');
      showToast('success', json.mensaje || 'Aviso anulado.');
      await loadSolicitudes();
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Error al anular');
    }
  };

  const handlePassToPrep = async (item: SolicitudRotuloAgencia) => {
    try {
      const res = await authFetch(`/api/rotulos-boletas/${item.id}/estado`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: 'EN_PREPARACION' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'No se pudo pasar a En Preparación.');
      showToast(
        'success',
        `${item.codigo_solicitud} pasó a En Preparación (disponible en Módulo 8).`
      );
      await loadSolicitudes();
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Error al actualizar estado');
    }
  };

  const handleRevertEstado = async (item: SolicitudRotuloAgencia, target: RotuloEstado) => {
    if (!window.confirm(`¿Revertir ${item.codigo_solicitud} al estado ${target}?`)) return;
    try {
      const res = await authFetch(`/api/rotulos-boletas/${item.id}/estado`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: target }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'No se pudo revertir el estado.');
      showToast('info', json.mensaje || 'Estado revertido.');
      await loadSolicitudes();
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Error al revertir estado');
    }
  };

  const handleExportExcel = async () => {
    if (!canExportExcel || items.length === 0 || exportingExcel) return;
    setExportingExcel(true);
    try {
      const { default: writeXlsxFile } = await import('write-excel-file/browser');
      const columns = [
        {
          header: { value: 'Código', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({ value: r.codigo_solicitud, fontWeight: 'bold' as const }),
          width: 18,
        },
        {
          header: { value: 'Estado', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({ value: r.estado }),
          width: 16,
        },
        {
          header: { value: 'Cliente', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({ value: r.cliente_nombre }),
          width: 28,
        },
        {
          header: { value: 'Agencia', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({
            value: r.agencia_carrier === 'OTRA' ? r.agencia_otra || 'OTRA' : r.agencia_carrier,
          }),
          width: 16,
        },
        {
          header: { value: 'Modalidad', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({ value: r.modalidad_envio || 'TERRESTRE' }),
          width: 16,
        },
        {
          header: { value: 'Destino', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({
            value: r.shalom_agencia_nombre || r.direccion_agencia || '',
          }),
          width: 34,
        },
        {
          header: { value: 'Destinatario', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({ value: r.destinatario_nombre }),
          width: 32,
        },
        {
          header: { value: 'Documento', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({ value: r.destinatario_dni }),
          width: 16,
        },
        {
          header: { value: 'Celular', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({ value: r.destinatario_celular }),
          width: 15,
        },
        {
          header: { value: 'N° Orden', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({ value: r.numero_orden || '' }),
          width: 16,
        },
        {
          header: { value: 'Cód. Orden', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({ value: r.codigo_orden || '' }),
          width: 16,
        },
        {
          header: { value: 'Cód. Recojo', fontWeight: 'bold' as const },
          cell: (r: SolicitudRotuloAgencia) => ({ value: r.codigo_recojo || '' }),
          width: 16,
        },
      ];
      await writeXlsxFile(items, {
        columns,
        sheet: 'Rótulos y Boletas',
      }).toFile(`Rotulos_Boletas_${formatLimaDateForInput(new Date())}.xlsx`);
    } catch {
      showToast('error', 'No se pudo generar el Excel.');
    } finally {
      setExportingExcel(false);
    }
  };

  // Agrupación visual por día (hora Lima)
  const groupedByDay = useMemo(() => {
    const groups: Array<{ ymd: string; label: string; rows: SolicitudRotuloAgencia[] }> = [];
    const byYmd = new Map<string, { ymd: string; label: string; rows: SolicitudRotuloAgencia[] }>();

    for (const row of items) {
      const dateStr =
        vista === 'historial' && fechaTipo === 'despachado_en' && row.despachado_en
          ? row.despachado_en
          : row.creado_en;
      const { ymd, label } = formatLimaDayGroupHeader(dateStr);
      let grp = byYmd.get(ymd);
      if (!grp) {
        grp = { ymd, label, rows: [] };
        byYmd.set(ymd, grp);
        groups.push(grp);
      }
      grp.rows.push(row);
    }
    return groups;
  }, [items, vista, fechaTipo]);

  const showNoPermBanner = isInternalStaff && !hasAnyStaffPermission;
  const isOperacionView = activeTab === 'operacion' && isStaffOrAdmin;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  // Por defecto colapsado, salvo avisos OBSERVADOS en vista cliente (para atención inmediata)
  useEffect(() => {
    if (isOperacionView) return;
    const observedIds = items
      .filter((it) => it.estado === 'OBSERVADO')
      .map((it) => it.id);
    if (observedIds.length === 0) return;
    setExpandedIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const id of observedIds) {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [items, isOperacionView]);

  const toggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allExpanded = items.length > 0 && items.every((it) => expandedIds.has(it.id));

  const handleToggleExpandAll = useCallback(() => {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(items.map((it) => it.id)));
    }
  }, [allExpanded, items]);

  return (
    <div className="space-y-4">
      {/* Encabezado Ejecutivo del Módulo */}
      <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-4 sm:px-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#1e2229] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Tags className="w-5 h-5 text-[#ff5722]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 m-0">
              Rótulos y Boletas de Agencia
            </h1>
            <p className="text-xs text-slate-500 m-0 mt-0.5">
              {isOperacionView
                ? 'Control operativo de avisos nacionales, fotos de embalaje y boletas con códigos de recojo.'
                : 'Registra tus despachos nacionales (Shalom, Olva, Marvisur) y sigue embalaje, boleta y códigos.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperadmin && (
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('operacion');
                  setExpandedIds(new Set());
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-all ${
                  activeTab === 'operacion'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Operación AMEX
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('cliente');
                  setExpandedIds(new Set());
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-all ${
                  activeTab === 'cliente'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Vista Cliente
              </button>
            </div>
          )}

          {canExportExcel && items.length > 0 && (
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exportingExcel}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>{exportingExcel ? 'Exportando...' : 'Exportar Excel'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={loadSolicitudes}
            disabled={loading}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          {(!isStaffOrAdmin || isSuperadmin || rotulosPermissions.puedePreparar) && (
            <button
              type="button"
              onClick={() => setFormModal({ open: true, mode: 'create', item: null })}
              className="px-4 py-2 rounded-lg bg-[#ff5722] hover:bg-[#e64a19] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Aviso</span>
            </button>
          )}
        </div>
      </div>

      {showNoPermBanner && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2.5">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
          <div>
            <strong className="block text-sm">Cuenta sin perfil asignado en Rótulos y Boletas</strong>
            <span>
              Tu usuario interno aún no tiene permisos operativos habilitados en este módulo. Solicita a Gerencia activar tu perfil (ATC / Cobranza, Almacén o Supervisor) en el Panel de Configuración.
            </span>
          </div>
        </div>
      )}

      {/* Tarjetas KPI sobrias con acentos semánticos limpios */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {(
          [
            {
              key: 'PENDIENTE',
              label: 'Pendientes',
              count: stats.pendientes,
              dot: 'bg-slate-400',
              activeBorder: 'border-slate-900 ring-1 ring-slate-900/15',
            },
            {
              key: 'OBSERVADO',
              label: 'Observados',
              count: stats.observados,
              dot: 'bg-amber-500',
              activeBorder: 'border-amber-500 ring-1 ring-amber-500/20',
            },
            {
              key: 'EN_PREPARACION',
              label: 'En Preparación',
              count: stats.enPreparacion,
              dot: 'bg-sky-500',
              activeBorder: 'border-sky-500 ring-1 ring-sky-500/20',
            },
            {
              key: 'EMBALADO',
              label: 'Embalados',
              count: stats.embalados,
              dot: 'bg-indigo-500',
              activeBorder: 'border-indigo-500 ring-1 ring-indigo-500/20',
            },
            {
              key: 'DESPACHADO',
              label: 'Despachados Hoy',
              count: stats.despachadosHoy,
              dot: 'bg-emerald-500',
              activeBorder: 'border-emerald-500 ring-1 ring-emerald-500/20',
            },
          ] as const
        ).map((kpi) => {
          const active = estado === kpi.key;
          return (
            <button
              key={kpi.key}
              type="button"
              onClick={() => {
                setEstado(active ? 'TODOS' : kpi.key);
                setRezagadosOnly(false);
                setPage(1);
              }}
              className={`bg-white px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${
                active ? kpi.activeBorder : 'border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 truncate">{kpi.label}</span>
                <span className={`w-2 h-2 rounded-full shrink-0 ${kpi.dot}`} />
              </div>
              <div className="text-2xl font-extrabold mt-1 font-mono tabular-nums tracking-tight text-slate-900">
                {kpi.count}
              </div>
            </button>
          );
        })}
      </div>

      {/* Barra de filtros y organización temporal */}
      <RotuloFiltersBar
        vista={vista}
        setVista={setVista}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        estado={estado}
        setEstado={setEstado}
        agencia={agencia}
        setAgencia={setAgencia}
        modalidad={modalidad}
        setModalidad={setModalidad}
        rezagadosOnly={rezagadosOnly}
        setRezagadosOnly={setRezagadosOnly}
        sortBy={sortBy}
        setSortBy={setSortBy}
        fechaTipo={fechaTipo}
        setFechaTipo={setFechaTipo}
        datePreset={datePreset}
        setDatePreset={setDatePreset}
        fechaDesde={fechaDesde}
        setFechaDesde={setFechaDesde}
        fechaHasta={fechaHasta}
        setFechaHasta={setFechaHasta}
        applyDatePreset={applyDatePreset}
        isOperacionView={isOperacionView}
        clientes={clientes}
        selectedClienteId={selectedClienteId}
        setSelectedClienteId={setSelectedClienteId}
        rezagadosCount={stats.rezagados24h}
        onResetPage={() => setPage(1)}
      />

      {/* Listado Tabla-Acordeón agrupado por día (Hora Lima) */}
      {loading && items.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 px-4 flex items-center gap-4 animate-pulse">
              <div className="h-4 w-28 bg-slate-200 rounded" />
              <div className="h-4 w-48 bg-slate-100 rounded" />
              <div className="h-4 flex-1 bg-slate-100 rounded" />
              <div className="h-6 w-24 bg-slate-200 rounded-full" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200/90 p-10 text-center space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Tags className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-slate-900 m-0">
            No se encontraron avisos con los filtros actuales
          </p>
          <p className="text-xs text-slate-500 m-0 max-w-md mx-auto">
            {vista === 'bandeja'
              ? 'Crea un nuevo aviso de despacho o cambia a "Historial (Día / Mes / Año)" para consultar días anteriores.'
              : 'Prueba ampliando el rango de fechas o limpiando los filtros aplicados.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Barra compacta sobre el listado: resumen + Expandir/Contraer todos */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <p className="text-xs text-slate-500 m-0">
              Haz clic en cualquier fila para ver el seguimiento por etapas, códigos de recojo y evidencias.
            </p>
            <button
              type="button"
              onClick={handleToggleExpandAll}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {allExpanded ? (
                <>
                  <ChevronsDownUp className="w-3.5 h-3.5 text-slate-500" />
                  <span>Contraer todos</span>
                </>
              ) : (
                <>
                  <ChevronsUpDown className="w-3.5 h-3.5 text-slate-500" />
                  <span>Expandir todos</span>
                </>
              )}
            </button>
          </div>

          {groupedByDay.map((group) => (
            <section key={group.ymd} className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.07em] text-slate-500 m-0">
                  {group.label}
                </h2>
                <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-400">
                  {group.rows.length} {group.rows.length === 1 ? 'aviso' : 'avisos'}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
                {/* Encabezado de columnas estilo tabla corporativa (solo escritorio) */}
                <div className="hidden lg:grid lg:grid-cols-12 gap-3 px-4 py-2 bg-slate-50/90 border-b border-slate-200 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                  <div className="col-span-2">Código / Fecha</div>
                  <div className="col-span-3">
                    {isOperacionView ? 'Destinatario / Cliente' : 'Destinatario / Doc'}
                  </div>
                  <div className="col-span-3">Agencia y Destino</div>
                  <div className="col-span-1">Bultos</div>
                  <div className="col-span-2">Estado</div>
                  <div className="col-span-1 text-right">Detalle</div>
                </div>

                <div className="divide-y divide-slate-200/90">
                  {group.rows.map((item) => (
                    <RotuloSolicitudCard
                      key={item.id}
                      item={item}
                      isOperacionView={isOperacionView}
                      role={role}
                      currentUserId={user?.id || ''}
                      perms={rotulosPermissions}
                      expanded={expandedIds.has(item.id)}
                      onToggleExpand={() => toggleExpand(item.id)}
                      onEdit={(it) => setFormModal({ open: true, mode: 'edit', item: it })}
                      onDuplicate={(it) => setFormModal({ open: true, mode: 'duplicate', item: it })}
                      onCancel={handleCancelSolicitud}
                      onPassToPrep={handlePassToPrep}
                      onOpenObserve={setObserveTarget}
                      onOpenPack={setPackTarget}
                      onOpenDispatch={setDispatchTarget}
                      onRevertEstado={handleRevertEstado}
                      onPreviewImage={setPreviewEvidence}
                    />
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}

      {total > 0 && (
        <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
          <TablePaginationBar
            position="inline"
            currentPage={page}
            totalPages={totalPages}
            disabled={loading}
            onPageChange={(nextPage) => setPage(nextPage)}
            summary={
              <>
                Pág. <strong className="text-slate-900">{page}</strong> de{' '}
                <strong className="text-slate-900">{totalPages.toLocaleString()}</strong> (
                {total.toLocaleString()} {total === 1 ? 'aviso' : 'avisos'})
              </>
            }
            trailingSlot={
              <select
                aria-label="Avisos por página"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 text-xs font-semibold border border-slate-300 rounded-md bg-white text-slate-700"
              >
                <option value={25}>25 / pág</option>
                <option value={50}>50 / pág</option>
                <option value={100}>100 / pág</option>
              </select>
            }
          />
        </div>
      )}

      {/* Modales de flujo */}
      <RotuloSolicitudFormModal
        open={formModal.open}
        mode={formModal.mode}
        initialItem={formModal.item}
        canSelectCliente={isStaffOrAdmin}
        clientes={clientes}
        onClose={() => setFormModal({ open: false, mode: 'create', item: null })}
        onSaved={async (_item, msg) => {
          showToast('success', msg);
          await loadSolicitudes();
        }}
      />

      <RotuloObserveModal
        solicitud={observeTarget}
        onClose={() => setObserveTarget(null)}
        onUpdated={async (_item, msg) => {
          showToast('info', msg);
          await loadSolicitudes();
        }}
      />

      <RotuloPackModal
        solicitud={packTarget}
        onClose={() => setPackTarget(null)}
        onUpdated={async (_item, msg) => {
          showToast('success', msg);
          await loadSolicitudes();
        }}
      />

      <RotuloDispatchModal
        solicitud={dispatchTarget}
        onClose={() => setDispatchTarget(null)}
        onUpdated={async (_item, msg) => {
          showToast('success', msg);
          await loadSolicitudes();
        }}
      />

      {/* Lightbox para fotos de embalaje o boleta */}
      <NativeModalDialog
        open={Boolean(previewEvidence)}
        onClose={() => setPreviewEvidence(null)}
        ariaLabelledBy="preview-evidencia-title"
        maxWidth="760px"
        borderRadius="14px"
      >
        {previewEvidence && (
          <div className="bg-slate-950 text-white">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
              <div id="preview-evidencia-title" className="text-xs font-bold truncate">
                {previewEvidence.tipo === 'BOLETA' ? 'Boleta de Agencia' : 'Foto de Embalaje'} ·{' '}
                {previewEvidence.nombre_archivo}
              </div>
              <button
                type="button"
                onClick={() => setPreviewEvidence(null)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center bg-black/50 max-h-[75dvh] overflow-auto">
              {previewEvidence.view_url && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewEvidence.view_url}
                  alt={previewEvidence.nombre_archivo}
                  className="max-w-full max-h-[68dvh] object-contain rounded-lg"
                />
              )}
            </div>
          </div>
        )}
      </NativeModalDialog>
    </div>
  );
}
