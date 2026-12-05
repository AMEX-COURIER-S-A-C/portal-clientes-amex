'use client';

import React, { useEffect, useRef, useState, type TouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { authFetch } from '@/lib/portal/authFetch';
import type { ShalomModalidad } from '@/lib/rotulos/types';

export interface SelectedShalomAgency {
  terId: number;
  name: string;
  department: string;
  province: string;
  district: string;
  address: string;
  schedule?: string;
  category?: string;
  receiveLimit?: string;
  lat?: number;
  lng?: number;
  groundService?: boolean;
  airService: boolean;
  serviceMode?: ShalomModalidad;
}

interface ShalomUbigeoOption {
  name: string;
  count: number;
}

interface ShalomUbigeoFacets {
  departments: ShalomUbigeoOption[];
  provinces: ShalomUbigeoOption[];
  districts: ShalomUbigeoOption[];
}

const LOWERCASE_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'y']);

function formatGeoLabel(raw: string): string {
  const words = (raw || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return words
    .map((word, idx) => {
      if (idx > 0 && LOWERCASE_WORDS.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function formatAgencySizeBadge(
  category?: string,
  receiveLimit?: string
): { label: string; tone: 'large' | 'medium' | 'small' | 'micro' } | null {
  if (!category && !receiveLimit) return null;
  const cat = (category || '').trim();
  const lim = (receiveLimit || '').trim();
  const shortCat = cat.replace(/\s*\/\s*CO/i, '').trim();
  const shortLim = lim ? lim.charAt(0).toUpperCase() + lim.slice(1).toLowerCase() : '';
  const label = [shortCat, shortLim].filter(Boolean).join(' • ');
  if (!label) return null;

  const lower = cat.toLowerCase();
  if (lower.includes('grande')) return { label, tone: 'large' };
  if (lower.includes('mediana')) return { label, tone: 'medium' };
  if (lower.includes('micro') || lower.includes('mini')) return { label, tone: 'micro' };
  return { label, tone: 'small' };
}

function sizeBadgeClasses(tone: 'large' | 'medium' | 'small' | 'micro'): string {
  switch (tone) {
    case 'large':
      return 'bg-slate-100 text-slate-900 border-slate-300';
    case 'medium':
      return 'bg-slate-50 text-slate-800 border-slate-200';
    case 'micro':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-50 text-slate-600 border-slate-200';
  }
}

interface ShalomAgencySelectorProps {
  selected: SelectedShalomAgency | null;
  onSelect: (agency: SelectedShalomAgency | null) => void;
  onCatalogCountLoaded?: (count: number) => void;
}

export function ShalomAgencySelector({
  selected,
  onSelect,
  onCatalogCountLoaded,
}: ShalomAgencySelectorProps) {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [airOnly, setAirOnly] = useState(false);
  const [agencies, setAgencies] = useState<SelectedShalomAgency[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [totalCatalog, setTotalCatalog] = useState(0);
  const [facets, setFacets] = useState<ShalomUbigeoFacets>({
    departments: [],
    provinces: [],
    districts: [],
  });
  const [loading, setLoading] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [dragY, setDragY] = useState(0);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    let active = true;
    const delayMs = query.trim() ? 200 : 40;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const hasGeoFilter = Boolean(department || province || district);
        const params = new URLSearchParams({
          limit: hasGeoFilter ? '150' : '50',
        });
        if (query.trim()) params.set('q', query.trim());
        if (department) params.set('department', department);
        if (province) params.set('province', province);
        if (district) params.set('district', district);
        if (airOnly) params.set('airOnly', '1');

        const res = await authFetch(`/api/agencias/shalom?${params.toString()}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          agencies?: SelectedShalomAgency[];
          totalMatched?: number;
          totalCatalog?: number;
          facets?: ShalomUbigeoFacets;
        };

        if (active && Array.isArray(data.agencies)) {
          setAgencies(data.agencies);
          setTotalMatched(
            typeof data.totalMatched === 'number' ? data.totalMatched : data.agencies.length
          );
          const catalogCount = data.totalCatalog || data.agencies.length;
          setTotalCatalog(catalogCount);
          onCatalogCountLoaded?.(catalogCount);

          if (data.facets) {
            setFacets(data.facets);
            if (
              department &&
              !data.facets.departments.some((d) => d.name.toLowerCase() === department.toLowerCase())
            ) {
              setDepartment('');
              setProvince('');
              setDistrict('');
            } else if (
              province &&
              !data.facets.provinces.some((p) => p.name.toLowerCase() === province.toLowerCase())
            ) {
              setProvince('');
              setDistrict('');
            } else if (
              district &&
              !data.facets.districts.some((d) => d.name.toLowerCase() === district.toLowerCase())
            ) {
              setDistrict('');
            }
          }
        }
      } catch {
        // Conserva resultados previos si ocurre error transitorio
      } finally {
        if (active) setLoading(false);
      }
    }, delayMs);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, department, province, district, airOnly, onCatalogCountLoaded]);

  useEffect(() => {
    if (!sheetOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sheetOpen]);

  const handleChooseAgency = (ag: SelectedShalomAgency) => {
    onSelect({
      ...ag,
      groundService: true,
      serviceMode: ag.airService ? undefined : 'TERRESTRE',
    });
    setSheetOpen(false);
    setDragY(0);
  };

  const handleSheetTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (t) touchStartY.current = t.clientY;
  };

  const handleSheetTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartY.current === null) return;
    const t = e.touches[0];
    if (!t) return;
    const dy = t.clientY - touchStartY.current;
    if (dy > 0) setDragY(dy);
  };

  const handleSheetTouchEnd = () => {
    if (dragY > 90) setSheetOpen(false);
    setDragY(0);
    touchStartY.current = null;
  };

  const hasActiveFilters = Boolean(query.trim() || department || province || district || airOnly);

  const resetAllFilters = () => {
    setQuery('');
    setDepartment('');
    setProvince('');
    setDistrict('');
    setAirOnly(false);
  };

  const renderGeoLine = (dep?: string, prov?: string, dist?: string) => (
    <span className="text-[11px] text-slate-500 leading-snug">
      <span className="font-medium">Dep:</span>{' '}
      <strong className="font-semibold text-slate-800">{dep?.trim() ? formatGeoLabel(dep) : '—'}</strong>
      <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
      <span className="font-medium">Prov:</span>{' '}
      <strong className="font-semibold text-slate-800">{prov?.trim() ? formatGeoLabel(prov) : '—'}</strong>
      <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
      <span className="font-medium">Dist:</span>{' '}
      <strong className="font-semibold text-slate-800">{dist?.trim() ? formatGeoLabel(dist) : '—'}</strong>
    </span>
  );

  const renderFiltersAndInput = () => (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div>
          <label className="block text-[11px] font-semibold text-slate-800 mb-1">Departamento</label>
          <select
            aria-label="Filtrar agencias Shalom por departamento"
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              setProvince('');
              setDistrict('');
            }}
            className="w-full min-h-[38px] px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 cursor-pointer"
          >
            <option value="">Todos ({facets.departments.length || 'Perú'})</option>
            {facets.departments.map((d) => (
              <option key={d.name} value={d.name}>
                {formatGeoLabel(d.name)} ({d.count})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={`block text-[11px] font-semibold mb-1 ${department ? 'text-slate-800' : 'text-slate-400'}`}>
            Provincia
          </label>
          <select
            aria-label="Filtrar agencias Shalom por provincia"
            value={province}
            disabled={!department}
            onChange={(e) => {
              setProvince(e.target.value);
              setDistrict('');
            }}
            className={`w-full min-h-[38px] px-2.5 py-1.5 border rounded-lg text-xs ${
              department
                ? 'bg-slate-50 border-slate-300 text-slate-900 cursor-pointer'
                : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <option value="">{department ? 'Todas las provincias' : 'Elige departamento'}</option>
            {facets.provinces.map((p) => (
              <option key={p.name} value={p.name}>
                {formatGeoLabel(p.name)} ({p.count})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            className={`block text-[11px] font-semibold mb-1 ${
              department && province ? 'text-slate-800' : 'text-slate-400'
            }`}
          >
            Distrito
          </label>
          <select
            aria-label="Filtrar agencias Shalom por distrito"
            value={district}
            disabled={!department || !province}
            onChange={(e) => setDistrict(e.target.value)}
            className={`w-full min-h-[38px] px-2.5 py-1.5 border rounded-lg text-xs ${
              department && province
                ? 'bg-slate-50 border-slate-300 text-slate-900 cursor-pointer'
                : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <option value="">{department && province ? 'Todos los distritos' : 'Elige provincia'}</option>
            {facets.districts.map((dist) => (
              <option key={dist.name} value={dist.name}>
                {formatGeoLabel(dist.name)} ({dist.count})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por agencia, avenida o referencia (ej. Yanahuara, Av. Ejército...)"
          aria-label="Buscar agencia Shalom por nombre o dirección"
          className="w-full min-h-[40px] pl-3.5 pr-9 py-2 bg-slate-50 border border-slate-300 text-xs text-slate-900 placeholder-slate-400 rounded-lg"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Limpiar búsqueda"
            className="w-6 h-6 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold cursor-pointer"
          >
            ✕
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={airOnly}
            onClick={() => setAirOnly((v) => !v)}
            className={`min-h-[32px] pl-2 pr-3 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-2 transition-colors cursor-pointer ${
              airOnly
                ? 'bg-sky-50 text-sky-900 border-sky-500'
                : 'bg-white text-slate-600 border-slate-300 hover:text-slate-900'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-7 h-4 rounded-full p-0.5 flex items-center transition-colors ${
                airOnly ? 'bg-sky-600' : 'bg-slate-200'
              }`}
            >
              <span
                className={`w-3 h-3 rounded-full bg-white transition-transform duration-200 ${
                  airOnly ? 'translate-x-3' : 'translate-x-0'
                }`}
              />
            </span>
            <span>✈ Solo con Aéreo</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="min-h-[30px] px-2.5 py-1 rounded-full text-[11px] font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        <span className="text-[11px] font-mono text-slate-500">
          {loading
            ? 'Buscando...'
            : totalMatched > agencies.length
              ? `Mostrando ${agencies.length} de ${totalMatched} agencias`
              : `${totalMatched} ${totalMatched === 1 ? 'agencia' : 'agencias'}`}
        </span>
      </div>
    </div>
  );

  const renderAgencyCards = () => {
    if (loading) {
      return (
        <div className="p-4 space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 rounded-lg bg-slate-100 animate-pulse" />
          ))}
        </div>
      );
    }

    if (agencies.length === 0) {
      return (
        <div className="p-5 text-center space-y-2">
          <p className="text-xs font-bold text-slate-800">
            No encontramos agencias con esa combinación de filtros
          </p>
          <p className="text-[11px] text-slate-500">
            Prueba quitando el texto o desactivando &ldquo;Solo con Aéreo&rdquo;.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-3 py-1.5 rounded-lg bg-[#1e2229] text-white text-[11px] font-bold cursor-pointer"
            >
              Ver todas las agencias
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="divide-y divide-slate-200">
        {agencies.map((ag) => {
          const sizeBadge = formatAgencySizeBadge(ag.category, ag.receiveLimit);
          return (
            <button
              key={ag.terId}
              type="button"
              onClick={() => handleChooseAgency(ag)}
              className="w-full p-3 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors space-y-1 cursor-pointer"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="text-xs sm:text-[13px] font-extrabold text-slate-900 leading-snug">
                    {ag.name}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px]">
                    #{ag.terId}
                  </span>
                </div>
                {ag.airService ? (
                  <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-[10px] font-bold shrink-0">
                    Terrestre + Aéreo
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold shrink-0">
                    Terrestre
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {renderGeoLine(ag.department, ag.province, ag.district)}
                {sizeBadge && (
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${sizeBadgeClasses(sizeBadge.tone)}`}>
                    {sizeBadge.label}
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 leading-relaxed break-words whitespace-normal">
                {ag.address}
              </p>

              {ag.schedule && (
                <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>{ag.schedule}</span>
                </p>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const selectedSizeBadge = selected
    ? formatAgencySizeBadge(selected.category, selected.receiveLimit)
    : null;

  const mapsUrl =
    selected?.lat && selected?.lng
      ? `https://www.google.com/maps/search/?api=1&query=${selected.lat},${selected.lng}`
      : null;

  return (
    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-slate-900">Elige tu agencia Shalom de destino</span>
        {totalCatalog > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-600">
            {totalCatalog} agencias Perú
          </span>
        )}
      </div>

      {selected ? (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-300 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs sm:text-sm font-extrabold text-slate-900">{selected.name}</span>
                <span className="px-1.5 py-0.5 rounded bg-[#1e2229] text-white font-mono text-[10px]">
                  ID #{selected.terId}
                </span>
                {selected.airService ? (
                  <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-[10px] font-bold">
                    Terrestre + Aéreo
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                    Terrestre
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {renderGeoLine(selected.department, selected.province, selected.district)}
                {selectedSizeBadge && (
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${sizeBadgeClasses(selectedSizeBadge.tone)}`}>
                    {selectedSizeBadge.label}
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 leading-relaxed break-words">{selected.address}</p>

              {selected.schedule && (
                <p className="text-[11px] text-slate-500">Horario: {selected.schedule}</p>
              )}

              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#ff5722] hover:underline pt-0.5"
                >
                  <span>Ver ubicación en Google Maps</span>
                  <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onSelect(null);
                if (typeof window !== 'undefined' && window.innerWidth < 768) {
                  setSheetOpen(true);
                }
              }}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-bold text-[#ff5722] hover:border-[#ff5722] shrink-0 cursor-pointer"
            >
              Cambiar
            </button>
          </div>

          {selected.airService ? (
            <div
              className={`p-3 rounded-xl border space-y-2.5 transition-colors ${
                !selected.serviceMode ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-900">
                  Elige la modalidad de envío Shalom para esta agencia:
                </span>
                {selected.serviceMode ? (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      selected.serviceMode === 'AEREO'
                        ? 'bg-sky-50 text-sky-800 border-sky-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    ✓ Elegido: {selected.serviceMode === 'AEREO' ? '✈ Aéreo' : '🚚 Terrestre'}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase">
                    Paso requerido
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSelect({ ...selected, serviceMode: 'TERRESTRE' })}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    selected.serviceMode === 'TERRESTRE'
                      ? 'bg-[#1e2229] text-white border-[#1e2229]'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-900 border-slate-300'
                  }`}
                >
                  <span className="text-xs font-extrabold block">🚚 Terrestre</span>
                  <span
                    className={`text-[10px] block mt-0.5 ${
                      selected.serviceMode === 'TERRESTRE' ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    Estándar · Tarifa más económica
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelect({ ...selected, serviceMode: 'AEREO' })}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    selected.serviceMode === 'AEREO'
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-slate-50 hover:bg-sky-50 text-slate-900 border-slate-300'
                  }`}
                >
                  <span className="text-xs font-extrabold block">✈ Aéreo</span>
                  <span
                    className={`text-[10px] block mt-0.5 ${
                      selected.serviceMode === 'AEREO' ? 'text-sky-100' : 'text-slate-500'
                    }`}
                  >
                    Más rápido · Tarifa aérea Shalom
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-600">Modalidad de envío Shalom:</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                🚚 Terrestre (única disponible)
              </span>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="md:hidden">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-300 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div className="min-w-0">
                <span className="block text-xs font-bold text-slate-900">
                  Buscar agencia Shalom en Perú
                </span>
                <span className="block text-[11px] text-slate-500 truncate">
                  Ver direcciones completas, horarios y modalidad
                </span>
              </div>
              <span className="text-xs font-bold text-[#ff5722] shrink-0">Elegir ›</span>
            </button>
          </div>

          <div className="hidden md:block space-y-2.5">
            {renderFiltersAndInput()}
            <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl bg-white">
              {renderAgencyCards()}
            </div>
          </div>
        </>
      )}

      {mounted &&
        sheetOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Buscador de agencias Shalom"
            className="md:hidden fixed inset-0 z-[75]"
          >
            <div
              onClick={() => setSheetOpen(false)}
              className="absolute inset-0 bg-slate-950/65 backdrop-blur-[2px]"
            />
            <div
              style={{
                transform: `translate3d(0, ${dragY}px, 0)`,
                transition: dragY > 0 ? 'none' : 'transform 250ms ease',
              }}
              className="absolute inset-x-0 bottom-0 h-[90dvh] bg-white rounded-t-3xl shadow-2xl flex flex-col overflow-hidden"
            >
              <div
                onTouchStart={handleSheetTouchStart}
                onTouchMove={handleSheetTouchMove}
                onTouchEnd={handleSheetTouchEnd}
                className="bg-[#1e2229] text-white px-4 pt-3 pb-3.5 shrink-0 touch-none"
              >
                <div className="w-10 h-1 rounded-full bg-white/30 mx-auto mb-2.5" />
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-sm leading-tight">Agencias Shalom Perú</h3>
                    <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                      {totalCatalog > 0
                        ? `${totalCatalog} agencias habilitadas para recojo`
                        : 'Elige tu punto de recojo más cercano'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheetOpen(false)}
                    aria-label="Cerrar buscador Shalom"
                    className="w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="px-4 pt-3 pb-2.5 bg-white border-b border-slate-200 shrink-0">
                {renderFiltersAndInput()}
              </div>

              <div className="flex-1 overflow-y-auto bg-white pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                {renderAgencyCards()}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
