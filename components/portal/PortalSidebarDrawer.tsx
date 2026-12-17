'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  ChevronRight,
  Package,
  Settings,
  Tags,
  X,
} from 'lucide-react';
import type { PortalRole, RotulosPerfil } from '@/lib/portal/roles';

interface PortalSidebarDrawerProps {
  open: boolean;
  onClose: () => void;
  role: PortalRole;
  isSuperadmin: boolean;
  isInternalStaff: boolean;
  canAccessRotulos: boolean;
  rotulosPerfil: RotulosPerfil;
  displayName: string | null;
  email: string;
  staffUsername: string | null;
  pendingBadgeCount?: number;
}

function getPerfilBadgeLabel(perfil: RotulosPerfil): string {
  switch (perfil) {
    case 'ATC_COBRANZA':
      return 'ATC / Cobranza';
    case 'ALMACEN':
      return 'Almacén / Despacho';
    case 'SUPERVISOR':
      return 'Supervisor';
    case 'PERSONALIZADO':
      return 'Personalizado';
    default:
      return 'Sin acceso';
  }
}

export default function PortalSidebarDrawer({
  open,
  onClose,
  isSuperadmin,
  isInternalStaff,
  canAccessRotulos,
  rotulosPerfil,
  displayName,
  email,
  staffUsername,
  pendingBadgeCount = 0,
}: PortalSidebarDrawerProps) {
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const isWarehouse = pathname === '/' || pathname?.startsWith('/warehouse');
  const isRotulos = pathname?.startsWith('/rotulos-boletas');
  const isConfig = pathname?.startsWith('/configuracion');
  const isAnaliticas = pathname?.startsWith('/analiticas');

  if (!open) return null;

  const navItemClass = (active: boolean) =>
    `flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-[13px] font-semibold transition-colors ${
      active
        ? 'bg-[#ff5722]/15 text-[#ff7043] border border-[#ff5722]/35'
        : 'text-slate-200 hover:bg-white/10 hover:text-white border border-transparent'
    }`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Menú lateral de módulos AMEX Courier"
      className="fixed inset-0 z-50 flex"
    >
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
        aria-hidden="true"
      />

      <aside
        className="relative z-10 w-[290px] max-w-[85vw] h-full bg-[#1e2229] text-white shadow-2xl flex flex-col border-r border-white/10"
      >
        {/* Cabecera del Drawer */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-amex-clean.png"
              alt="AMEX Courier"
              className="h-6 w-auto object-contain shrink-0"
            />
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300 truncate">
              Módulos
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú lateral"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navegación principal */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-5" aria-label="Navegación principal">
          <div className="space-y-1.5">
            <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Operación del Portal
            </div>

            <Link
              href="/warehouse"
              onClick={onClose}
              aria-current={isWarehouse ? 'page' : undefined}
              className={navItemClass(Boolean(isWarehouse))}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Package className="w-4 h-4 text-[#ff5722] shrink-0" aria-hidden="true" />
                <span className="truncate">Warehouse</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
            </Link>

            {canAccessRotulos && (
              <Link
                href="/rotulos-boletas"
                onClick={onClose}
                aria-current={isRotulos ? 'page' : undefined}
                className={navItemClass(Boolean(isRotulos))}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Tags className="w-4 h-4 text-[#ff5722] shrink-0" aria-hidden="true" />
                  <span className="truncate">Rótulos y Boletas</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  {pendingBadgeCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#ff5722] text-white text-[10px] font-extrabold leading-none">
                      {pendingBadgeCount > 99 ? '99+' : pendingBadgeCount}
                    </span>
                  )}
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                </span>
              </Link>
            )}
          </div>

          {isSuperadmin && (
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Administración
              </div>

              <Link
                href="/configuracion"
                onClick={onClose}
                aria-current={isConfig ? 'page' : undefined}
                className={navItemClass(Boolean(isConfig))}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Settings className="w-4 h-4 text-[#ff5722] shrink-0" aria-hidden="true" />
                  <span className="truncate">Panel de Configuración</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
              </Link>

              <Link
                href="/analiticas"
                onClick={onClose}
                aria-current={isAnaliticas ? 'page' : undefined}
                className={navItemClass(Boolean(isAnaliticas))}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <BarChart3 className="w-4 h-4 text-[#ff5722] shrink-0" aria-hidden="true" />
                  <span className="truncate">Estadísticas y Analíticas</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          )}
        </nav>

        {/* Pie de identidad */}
        <div className="p-3.5 border-t border-white/10 bg-black/20 text-xs">
          <div className="font-bold text-white truncate">
            {displayName || (isInternalStaff && staffUsername ? `@${staffUsername}` : email)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
            <span className="px-2 py-0.5 rounded bg-white/10 font-semibold">
              {isSuperadmin ? 'Gerencia / Superadmin' : isInternalStaff ? 'Equipo Interno' : 'Cliente Portal'}
            </span>
            {isInternalStaff && (
              <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 font-semibold">
                {getPerfilBadgeLabel(rotulosPerfil)}
              </span>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
