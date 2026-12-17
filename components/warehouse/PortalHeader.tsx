'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, Package, Settings, BarChart3, LogOut, Menu, Tags } from 'lucide-react';
import { useIsScrolled } from '@/components/portal/useIsScrolled';

export interface PortalHeaderProps {
  user: any;
  isSuperadmin: boolean;
  isInternalStaff?: boolean;
  canAccessRotulos?: boolean;
  staffUsername?: string | null;
  staffCargo?: string | null;
  displayName?: string | null;
  activeTab?: 'warehouse' | 'rotulos-boletas' | 'configuracion' | 'analiticas';
  drawerOpen?: boolean;
  onOpenDrawer?: () => void;
  userMenuOpen: boolean;
  setUserMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  userMenuRef: React.RefObject<HTMLDivElement | null>;
  onSelectTab?: (tab: 'warehouse' | 'rotulos-boletas' | 'configuracion' | 'analiticas') => void;
  onLogout: () => void;
}

export default function PortalHeader({
  user,
  isSuperadmin,
  isInternalStaff = false,
  canAccessRotulos = false,
  staffUsername,
  staffCargo,
  displayName,
  activeTab,
  drawerOpen = false,
  onOpenDrawer,
  userMenuOpen,
  setUserMenuOpen,
  userMenuRef,
  onLogout,
}: PortalHeaderProps) {
  const pathname = usePathname();
  const isScrolled = useIsScrolled();
  const currentTab: 'warehouse' | 'rotulos-boletas' | 'configuracion' | 'analiticas' =
    activeTab ??
    (pathname?.startsWith('/rotulos-boletas')
      ? 'rotulos-boletas'
      : pathname?.startsWith('/configuracion')
      ? 'configuracion'
      : pathname?.startsWith('/analiticas')
      ? 'analiticas'
      : 'warehouse');

  const navLinkStyle = (tab: 'warehouse' | 'rotulos-boletas' | 'configuracion' | 'analiticas'): React.CSSProperties => ({
    width: '100%',
    textAlign: 'left',
    padding: '8px 14px',
    color: currentTab === tab ? '#ff5722' : '#1f2937',
    fontSize: '12px',
    fontWeight: 600,
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    textDecoration: 'none',
  });

  return (
    <header
      className="amex-sticky-header"
      data-scrolled={isScrolled ? 'true' : 'false'}
      style={{
        backgroundColor: '#1e2229',
        color: '#ffffff',
        paddingTop: 'env(safe-area-inset-top)',
        minHeight: 'calc(56px + env(safe-area-inset-top))',
        display: 'flex',
        alignItems: 'center',
      }}
    >
      <div className="px-4 sm:px-6 lg:px-8 xl:px-10" style={{ maxWidth: '1400px', width: '100%', height: '56px', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        {/* Hamburguesa izquierda + Logo y título */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          {onOpenDrawer && (
            <button
              type="button"
              onClick={onOpenDrawer}
              aria-label="Abrir menú lateral de módulos"
              aria-expanded={drawerOpen}
              className="amex-focus-ring"
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#ffffff',
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
              title="Menú de módulos"
            >
              <Menu style={{ width: '18px', height: '18px' }} aria-hidden="true" />
            </button>
          )}

          <Link href="/warehouse" style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, textDecoration: 'none' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-amex-clean.png"
              alt="AMEX Courier"
              width={770}
              height={196}
              style={{
                height: '28px',
                width: 'auto',
                objectFit: 'contain',
                flexShrink: 0,
              }}
            />
            <span
              className="hidden md:inline"
              style={{ fontSize: '13px', fontWeight: 700, color: '#f3f4f6', borderLeft: '1px solid #4b5563', paddingLeft: '10px', letterSpacing: '-0.2px', whiteSpace: 'nowrap' }}
            >
              Gestor de Almacén AMEX Courier
            </span>
          </Link>
        </div>

        {/* Usuario / Dropdown a la derecha */}
        <div ref={userMenuRef} style={{ position: 'relative', flexShrink: 0 }}>
          <button
            type="button"
            aria-expanded={userMenuOpen}
            aria-haspopup="menu"
            aria-controls="portal-user-menu"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="amex-focus-ring"
            style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 600, color: '#f3f4f6', cursor: 'pointer', padding: '5px 12px', borderRadius: '6px', maxWidth: 'min(260px, 52vw)' }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Hola!{' '}
              {displayName ||
                user?.user_metadata?.nombre_completo ||
                (isInternalStaff && staffUsername
                  ? staffUsername.toUpperCase()
                  : user?.email?.split('@')[0]?.toUpperCase()) ||
                'USUARIO'}
            </span>
            <ChevronDown style={{ width: '14px', height: '14px', color: '#9ca3af', flexShrink: 0 }} aria-hidden="true" />
          </button>

          {userMenuOpen && (
            <div
              id="portal-user-menu"
              style={{ position: 'absolute', right: 0, marginTop: '6px', minWidth: '250px', width: 'max-content', maxWidth: 'calc(100vw - 24px)', backgroundColor: '#ffffff', borderRadius: '8px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', border: '1px solid #e5e7eb', padding: '6px 0', zIndex: 50 }}
            >
              <div style={{ padding: '8px 14px', borderBottom: '1px solid #f3f4f6', fontSize: '12px', color: '#6b7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: '#111827', fontSize: '13px' }}>
                  <span>{isInternalStaff ? 'Equipo Interno AMEX' : 'Cuenta Conectada'}</span>
                  {isInternalStaff && (
                    <span style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontSize: '10px', fontWeight: 800, padding: '1px 6px', borderRadius: '4px', textTransform: 'uppercase' }}>
                      Staff
                    </span>
                  )}
                </div>
                <div>
                  {isInternalStaff
                    ? `@${staffUsername || 'interno'}${staffCargo ? ` • ${staffCargo}` : ''}`
                    : user?.email}
                </div>
              </div>

              {!isSuperadmin && (
                <nav
                  aria-label="Módulos"
                  style={{ padding: '6px 0', borderBottom: '1px solid #f3f4f6' }}
                >
                  <Link
                    href="/warehouse"
                    onClick={() => setUserMenuOpen(false)}
                    aria-current={currentTab === 'warehouse' ? 'page' : undefined}
                    style={navLinkStyle('warehouse')}
                  >
                    <Package style={{ width: '14px', height: '14px', color: '#ff5722' }} aria-hidden="true" />
                    <span>Warehouse</span>
                  </Link>
                  {canAccessRotulos && (
                    <Link
                      href="/rotulos-boletas"
                      onClick={() => setUserMenuOpen(false)}
                      aria-current={currentTab === 'rotulos-boletas' ? 'page' : undefined}
                      style={navLinkStyle('rotulos-boletas')}
                    >
                      <Tags style={{ width: '14px', height: '14px', color: '#ff5722' }} aria-hidden="true" />
                      <span>Rótulos y Boletas</span>
                    </Link>
                  )}
                </nav>
              )}

              {isSuperadmin && (
                <nav
                  aria-label="Administración"
                  style={{ padding: '6px 0', borderBottom: '1px solid #f3f4f6' }}
                >
                  <div style={{ padding: '4px 14px', fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', color: '#9ca3af', letterSpacing: '0.5px' }}>
                    Módulos y Configuración
                  </div>

                  <Link
                    href="/warehouse"
                    onClick={() => setUserMenuOpen(false)}
                    aria-current={currentTab === 'warehouse' ? 'page' : undefined}
                    style={navLinkStyle('warehouse')}
                  >
                    <Package style={{ width: '14px', height: '14px', color: '#ff5722' }} aria-hidden="true" />
                    <span>Listado Warehouse</span>
                  </Link>

                  {canAccessRotulos && (
                    <Link
                      href="/rotulos-boletas"
                      onClick={() => setUserMenuOpen(false)}
                      aria-current={currentTab === 'rotulos-boletas' ? 'page' : undefined}
                      style={navLinkStyle('rotulos-boletas')}
                    >
                      <Tags style={{ width: '14px', height: '14px', color: '#ff5722' }} aria-hidden="true" />
                      <span>Rótulos y Boletas</span>
                    </Link>
                  )}

                  <Link
                    href="/configuracion"
                    onClick={() => setUserMenuOpen(false)}
                    aria-current={currentTab === 'configuracion' ? 'page' : undefined}
                    style={navLinkStyle('configuracion')}
                  >
                    <Settings style={{ width: '14px', height: '14px', color: '#ff5722' }} aria-hidden="true" />
                    <span>Panel de Configuración</span>
                  </Link>

                  <Link
                    href="/analiticas"
                    onClick={() => setUserMenuOpen(false)}
                    aria-current={currentTab === 'analiticas' ? 'page' : undefined}
                    style={navLinkStyle('analiticas')}
                  >
                    <BarChart3 style={{ width: '14px', height: '14px', color: '#ff5722' }} aria-hidden="true" />
                    <span>Estadísticas y Analíticas</span>
                  </Link>
                </nav>
              )}

              <button
                type="button"
                onClick={onLogout}
                style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', color: '#dc2626', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <LogOut style={{ width: '14px', height: '14px' }} aria-hidden="true" />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
