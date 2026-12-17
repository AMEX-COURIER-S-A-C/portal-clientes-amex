'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { supabasePortal } from '@/lib/supabase/portal-client';
import { authFetch } from '@/lib/portal/authFetch';
import { isSuperadminEmail } from '@/lib/portal/superadmin';
import {
  extractInternalUsername,
  getStaticRoleFromEmail,
  isInternalStaffEmail,
  type PortalRole,
  type RotulosPerfil,
  type RotulosPermissions,
} from '@/lib/portal/roles';
import PortalHeader from '@/components/warehouse/PortalHeader';
import PortalSidebarDrawer from '@/components/portal/PortalSidebarDrawer';
import { PortalEntryShellSkeleton } from '@/components/ui/PortalSkeletons';
import { ToastBanner, useToastNotice } from '@/components/ui/ToastBanner';

const EMPTY_ROTULOS_PERMS: RotulosPermissions = {
  puedePreparar: false,
  puedeEmbalar: false,
  puedeDespachar: false,
};

const FULL_ROTULOS_PERMS: RotulosPermissions = {
  puedePreparar: true,
  puedeEmbalar: true,
  puedeDespachar: true,
};

interface PortalSessionContextValue {
  user: any;
  role: PortalRole;
  isSuperadmin: boolean;
  isInternalStaff: boolean;
  canExportExcel: boolean;
  canAccessRotulos: boolean;
  rotulosPerfil: RotulosPerfil;
  rotulosPermissions: RotulosPermissions;
  staffUsername: string | null;
  staffCargo: string | null;
  displayName: string | null;
  totalSystemCount: number;
  setTotalSystemCount: React.Dispatch<React.SetStateAction<number>>;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

const PortalSessionContext = createContext<PortalSessionContextValue | null>(null);

/**
 * Devuelve el usuario autenticado, rol de superadmin y utilidades compartidas del portal.
 */
export function usePortalSession(): PortalSessionContextValue {
  const ctx = useContext(PortalSessionContext);
  if (!ctx) {
    throw new Error('usePortalSession debe usarse dentro de PortalShell');
  }
  return ctx;
}

/**
 * Contenedor autenticado compartido para "/", "/configuracion" y "/analiticas".
 * Mantiene la sesión y el encabezado montados al navegar entre rutas sin parpadeos.
 */
export default function PortalShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<any | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [verifiedRole, setVerifiedRole] = useState<PortalRole | null>(null);
  const [canExportExcel, setCanExportExcel] = useState<boolean>(true);
  const [canAccessRotulos, setCanAccessRotulos] = useState<boolean>(false);
  const [rotulosPerfil, setRotulosPerfil] = useState<RotulosPerfil>('SIN_ACCESO');
  const [rotulosPermissions, setRotulosPermissions] = useState<RotulosPermissions>(EMPTY_ROTULOS_PERMS);
  const [staffUsername, setStaffUsername] = useState<string | null>(null);
  const [staffCargo, setStaffCargo] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [totalSystemCount, setTotalSystemCount] = useState<number>(0);
  const [rotulosPendingBadge, setRotulosPendingBadge] = useState<number>(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { toast, showToast, clearToast } = useToastNotice();

  const staticRole = getStaticRoleFromEmail(user?.email);
  const role: PortalRole = verifiedRole ?? staticRole;
  const isSuperadmin = role === 'superadmin' && isSuperadminEmail(user?.email);
  const isInternalStaff = role === 'interno';

  useEffect(() => {
    document.documentElement.classList.add('amex-client-portal');
    document.body.classList.add('amex-client-portal');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.documentElement.classList.remove('amex-client-portal');
      document.body.classList.remove('amex-client-portal');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!userMenuOpen) return;
    const openScrollY = window.scrollY;
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const handleWindowScroll = () => {
      if (Math.abs(window.scrollY - openScrollY) >= 8) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleWindowScroll, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleWindowScroll);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    let isMounted = true;

    try {
      const storedToken =
        typeof window !== 'undefined' ? localStorage.getItem('amex-portal-cliente-token') : null;
      if (!storedToken) {
        setIsAuthChecking(true);
        router.replace('/login');
        return;
      }
    } catch {
      // Ignorar si localStorage no está accesible
    }

    async function verifyUserProfile(sessionUser: any) {
      const email = sessionUser?.email || '';
      const isInternal = isInternalStaffEmail(email);
      const staticUserRole = getStaticRoleFromEmail(email);
      const superPerms = staticUserRole === 'superadmin';

      // Fail-closed para exportación Excel y Rótulos hasta confirmar permisos en servidor
      if (isInternal) {
        setCanExportExcel(false);
        setCanAccessRotulos(false);
        setRotulosPerfil('SIN_ACCESO');
        setRotulosPermissions(EMPTY_ROTULOS_PERMS);
        setStaffUsername(extractInternalUsername(email) || sessionUser?.user_metadata?.username || null);
        setDisplayName(sessionUser?.user_metadata?.nombre_completo || null);
        setStaffCargo(sessionUser?.user_metadata?.cargo || null);
      } else {
        setCanExportExcel(true);
        setCanAccessRotulos(superPerms);
        setRotulosPerfil(superPerms ? 'SUPERVISOR' : 'SIN_ACCESO');
        setRotulosPermissions(superPerms ? FULL_ROTULOS_PERMS : EMPTY_ROTULOS_PERMS);
        setStaffUsername(null);
        setStaffCargo(null);
        setDisplayName(sessionUser?.user_metadata?.nombre_completo || null);
      }

      if (superPerms) {
        setVerifiedRole('superadmin');
        return true;
      }

      try {
        const res = await authFetch('/api/auth/perfil');
        if (!isMounted) return false;
        if (res.status === 401 || res.status === 403) {
          await supabasePortal.auth.signOut();
          setUser(null);
          setIsAuthChecking(true);
          router.replace('/login');
          return false;
        }
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json?.ok && isMounted) {
            setVerifiedRole(json.role);
            setCanExportExcel(Boolean(json.canExportExcel));
            setCanAccessRotulos(Boolean(json.canAccessRotulos));
            if (json.rotulos_perfil) {
              setRotulosPerfil(json.rotulos_perfil);
            }
            if (json.rotulos_permisos && typeof json.rotulos_permisos === 'object') {
              setRotulosPermissions({
                puedePreparar: Boolean(json.rotulos_permisos.puedePreparar),
                puedeEmbalar: Boolean(json.rotulos_permisos.puedeEmbalar),
                puedeDespachar: Boolean(json.rotulos_permisos.puedeDespachar),
              });
            }
            setStaffUsername(
              json.username || (isInternal ? extractInternalUsername(email) : null) || null
            );
            setDisplayName(json.nombre_completo || sessionUser?.user_metadata?.nombre_completo || null);
            setStaffCargo(json.cargo || null);
          }
        }
      } catch {
        // Mantener estado conservador (fail-closed) si hay error transitorio de red
      }
      return true;
    }

    async function loadSession() {
      const {
        data: { session },
      } = await supabasePortal.auth.getSession();
      if (!isMounted) return;
      if (!session) {
        setIsAuthChecking(true);
        router.replace('/login');
        return;
      }
      setUser(session.user);
      const ok = await verifyUserProfile(session.user);
      if (ok && isMounted) {
        setIsAuthChecking(false);
      }
    }
    loadSession();

    const {
      data: { subscription },
    } = supabasePortal.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      if (event === 'SIGNED_OUT' || !session) {
        setUser(null);
        setVerifiedRole(null);
        setIsAuthChecking(true);
        router.replace('/login');
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        setUser(session.user);
        verifyUserProfile(session.user).then((ok) => {
          if (ok && isMounted) setIsAuthChecking(false);
        });
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    if (isAuthChecking || !user) return;
    if (!isSuperadmin && !canAccessRotulos && pathname?.startsWith('/rotulos-boletas')) {
      router.replace('/warehouse');
    }
  }, [isAuthChecking, user, isSuperadmin, canAccessRotulos, pathname, router]);

  useEffect(() => {
    if (isAuthChecking || !user) return;
    if (!isSuperadmin && !canAccessRotulos) {
      setRotulosPendingBadge(0);
      return;
    }
    let active = true;
    const scope = isSuperadmin || isInternalStaff ? 'operacion' : 'cliente';
    authFetch(`/api/rotulos-boletas?scope=${scope}&limit=1`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.stats) return;
        const st = json.stats;
        if (isSuperadmin || isInternalStaff) {
          const openCount =
            (rotulosPermissions.puedePreparar ? Number(st.pendientes || 0) : 0) +
            (rotulosPermissions.puedeEmbalar || rotulosPermissions.puedeDespachar
              ? Number(st.enPreparacion || 0)
              : 0);
          setRotulosPendingBadge(
            isSuperadmin
              ? Number(st.pendientes || 0) + Number(st.enPreparacion || 0)
              : openCount
          );
        } else {
          setRotulosPendingBadge(Number(st.pendientes || 0));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthChecking, user, isSuperadmin, isInternalStaff, canAccessRotulos, rotulosPermissions, pathname]);

  const handleLogout = useCallback(async () => {
    await supabasePortal.auth.signOut();
    router.push('/login');
  }, [router]);

  const effectiveCanAccessRotulos = isSuperadmin || canAccessRotulos;

  if (isAuthChecking || !user) {
    return <PortalEntryShellSkeleton pathname={pathname} />;
  }

  if (!effectiveCanAccessRotulos && pathname?.startsWith('/rotulos-boletas')) {
    return <PortalEntryShellSkeleton pathname="/warehouse" />;
  }

  return (
    <PortalSessionContext.Provider
      value={{
        user,
        role,
        isSuperadmin,
        isInternalStaff,
        canExportExcel,
        canAccessRotulos: effectiveCanAccessRotulos,
        rotulosPerfil: isSuperadmin ? 'SUPERVISOR' : rotulosPerfil,
        rotulosPermissions: isSuperadmin ? FULL_ROTULOS_PERMS : rotulosPermissions,
        staffUsername,
        staffCargo,
        displayName,
        totalSystemCount,
        setTotalSystemCount,
        showToast,
      }}
    >
      <div
        className="amex-client-portal w-full flex-1 flex flex-col"
        data-portal="client"
        data-lenis-prevent
        style={{
          minHeight: '100dvh',
          backgroundColor: '#f1f3f6',
          color: '#2c323f',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <a href="#main-content" className="skip-link">
          Saltar al contenido principal
        </a>

        <PortalHeader
          user={user}
          isSuperadmin={isSuperadmin}
          isInternalStaff={isInternalStaff}
          canAccessRotulos={effectiveCanAccessRotulos}
          staffUsername={staffUsername}
          staffCargo={staffCargo}
          displayName={displayName}
          drawerOpen={drawerOpen}
          onOpenDrawer={() => setDrawerOpen(true)}
          userMenuOpen={userMenuOpen}
          setUserMenuOpen={setUserMenuOpen}
          userMenuRef={userMenuRef}
          onLogout={handleLogout}
        />

        <PortalSidebarDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          role={role}
          isSuperadmin={isSuperadmin}
          isInternalStaff={isInternalStaff}
          canAccessRotulos={effectiveCanAccessRotulos}
          rotulosPerfil={isSuperadmin ? 'SUPERVISOR' : rotulosPerfil}
          displayName={displayName}
          email={user?.email || ''}
          staffUsername={staffUsername}
          pendingBadgeCount={rotulosPendingBadge}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="px-4 py-5 sm:px-6 sm:py-6 lg:px-8 xl:px-10 focus:outline-none"
          style={{
            maxWidth: '1400px',
            width: '100%',
            margin: '0 auto',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
          }}
        >
          {children}
        </main>

        {/* Notificación Flotante (Toast) */}
        <ToastBanner toast={toast} onClose={clearToast} />

        {/* Footer minimalista */}
        <footer
          style={{
            borderTop: '1px solid #e5e7eb',
            backgroundColor: '#ffffff',
            padding: '14px 20px max(14px, env(safe-area-inset-bottom)) 20px',
            textAlign: 'center',
            fontSize: '12px',
            color: '#6b7280',
          }}
        >
          © {new Date().getFullYear()} AMEX COURIER PERÚ — Todos los derechos reservados.
        </footer>
      </div>
    </PortalSessionContext.Provider>
  );
}
