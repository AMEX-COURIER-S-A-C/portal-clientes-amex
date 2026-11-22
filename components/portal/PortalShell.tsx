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
} from '@/lib/portal/roles';
import PortalHeader from '@/components/warehouse/PortalHeader';
import { PortalEntryShellSkeleton } from '@/components/ui/PortalSkeletons';
import { ToastBanner, useToastNotice } from '@/components/ui/ToastBanner';

interface PortalSessionContextValue {
  user: any;
  role: PortalRole;
  isSuperadmin: boolean;
  isInternalStaff: boolean;
  canExportExcel: boolean;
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
  const [staffUsername, setStaffUsername] = useState<string | null>(null);
  const [staffCargo, setStaffCargo] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [totalSystemCount, setTotalSystemCount] = useState<number>(0);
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
    document.documentElement.style.overflowY = 'auto';
    document.body.style.overflowY = 'auto';
    document.body.style.height = 'auto';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.documentElement.classList.remove('amex-client-portal');
      document.body.classList.remove('amex-client-portal');
      document.documentElement.style.overflowY = '';
      document.body.style.overflowY = '';
      document.body.style.height = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!userMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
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

      // Fail-closed para exportación Excel en cuentas internas hasta confirmar permiso en servidor
      if (isInternal) {
        setCanExportExcel(false);
        setStaffUsername(extractInternalUsername(email) || sessionUser?.user_metadata?.username || null);
        setDisplayName(sessionUser?.user_metadata?.nombre_completo || null);
        setStaffCargo(sessionUser?.user_metadata?.cargo || null);
      } else {
        setCanExportExcel(true);
        setStaffUsername(null);
        setStaffCargo(null);
        setDisplayName(sessionUser?.user_metadata?.nombre_completo || null);
      }

      if (!isInternal) {
        setVerifiedRole(getStaticRoleFromEmail(email));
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
            setStaffUsername(json.username || extractInternalUsername(email) || null);
            setDisplayName(json.nombre_completo || sessionUser?.user_metadata?.nombre_completo || null);
            setStaffCargo(json.cargo || null);
          }
        }
      } catch {
        // Mantener estado conservador si hay error transitorio de red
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

  const handleLogout = useCallback(async () => {
    await supabasePortal.auth.signOut();
    router.push('/login');
  }, [router]);

  if (isAuthChecking || !user) {
    return <PortalEntryShellSkeleton pathname={pathname} />;
  }

  return (
    <PortalSessionContext.Provider
      value={{
        user,
        role,
        isSuperadmin,
        isInternalStaff,
        canExportExcel,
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
          staffUsername={staffUsername}
          staffCargo={staffCargo}
          displayName={displayName}
          userMenuOpen={userMenuOpen}
          setUserMenuOpen={setUserMenuOpen}
          userMenuRef={userMenuRef}
          onLogout={handleLogout}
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
