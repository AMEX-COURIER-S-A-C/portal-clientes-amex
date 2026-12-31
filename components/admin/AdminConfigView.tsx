'use client';

import React from 'react';
import Link from 'next/link';
import {
  Search,
  X,
  ChevronDown,
  Package,
  ShieldCheck,
  UserPlus,
  Users,
  RefreshCw,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Settings,
  Pencil,
  BarChart3,
  Ban,
  UserCheck,
  UserX,
  Tags,
  Mail,
  Clock,
} from 'lucide-react';
import { isSuperadminEmail } from '@/lib/portal/superadmin';
import { cleanExactString } from '@/lib/portal/keywords';
import { scrollElementToStart } from '@/lib/portal/scroll';
import {
  formatDigestScheduleValue,
  formatPeruTimeLabel,
  NIGHTLY_DIGEST_TIME_OPTIONS,
  parseDigestScheduleValue,
  type ClientEmailNotifPrefs,
} from '@/lib/portal/emailNotifications';
import {
  nextPackagesSortOrder,
  PackagesSortOrder,
  sortClientsByTotalPackages,
} from '@/lib/portal/clientDirectorySort';
import { ConfigTableSkeletonRows } from '@/components/ui/PortalSkeletons';
import TablePaginationBar from '@/components/ui/TablePaginationBar';
import InternalStaffPanel from '@/components/admin/InternalStaffPanel';
import ClientCreationProgressCard from '@/components/admin/ClientCreationProgressCard';
import type { ClientCreationJobState } from '@/lib/portal/clientCreation';
import {
  ClientePortalItem,
  formatDateTimeTIB,
  TibCatalogClient,
  UsuarioInternoItem,
} from '@/lib/portal/types';

function ClientPackageTotalBadge({
  email,
  paquetesEstimados,
  totalSystemCount,
}: {
  email: string;
  paquetesEstimados?: number | null;
  totalSystemCount: number;
}) {
  if (isSuperadminEmail(email)) {
    return (
      <span
        title={
          totalSystemCount > 0
            ? `Acceso Global (${totalSystemCount.toLocaleString()} paquetes en el sistema)`
            : 'Acceso Global (Todos los paquetes del sistema)'
        }
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          backgroundColor: '#fff7ed',
          color: '#c2410c',
          border: '1px solid #fed7aa',
          padding: '3px 9px',
          borderRadius: '12px',
          fontSize: '11px',
          fontWeight: 800,
          whiteSpace: 'nowrap',
        }}
      >
        Global
      </span>
    );
  }

  if (typeof paquetesEstimados !== 'number') {
    return <span style={{ color: '#9ca3af', fontSize: '12px' }}>—</span>;
  }

  if (paquetesEstimados === 0) {
    return (
      <span
        title="Sin paquetes vinculados con las reglas actuales"
        style={{
          backgroundColor: '#f1f5f9',
          color: '#64748b',
          border: '1px solid #e2e8f0',
          padding: '3px 8px',
          borderRadius: '12px',
          fontSize: '11px',
          fontWeight: 700,
          display: 'inline-block',
          whiteSpace: 'nowrap',
        }}
      >
        0
      </span>
    );
  }

  return (
    <span
      title={`${paquetesEstimados.toLocaleString()} paquetes vinculados según sus reglas de matching`}
      style={{
        backgroundColor: '#ffedd5',
        color: '#c2410c',
        padding: '3px 8px',
        borderRadius: '12px',
        fontSize: '11px',
        fontWeight: 800,
        display: 'inline-block',
        whiteSpace: 'nowrap',
      }}
    >
      {paquetesEstimados.toLocaleString()}
    </span>
  );
}

export interface AdminConfigViewProps {
  clientsList: ClientePortalItem[];
  filteredClientsList: ClientePortalItem[];
  isLoadingClients: boolean;
  staffList: UsuarioInternoItem[];
  isLoadingStaff: boolean;
  onRefreshStaff: () => void | Promise<void>;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
  totalSystemCount: number;
  totalFilteredCount: number;
  isSyncingAll: boolean;
  configSubTab: 'usuarios' | 'internos' | 'tib';
  setConfigSubTab: React.Dispatch<React.SetStateAction<'usuarios' | 'internos' | 'tib'>>;
  clientSearchQuery: string;
  setClientSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  resendNotice: { type: 'success' | 'error'; message: string } | null;
  setResendNotice: React.Dispatch<React.SetStateAction<{ type: 'success' | 'error'; message: string } | null>>;
  resendingEmail: string | null;
  isTogglingActiveId: string | null;
  isTogglingRotulosId: string | null;
  togglingNotifKey: string | null;
  nightlyDigestHora: number;
  nightlyDigestMinuto: 0 | 30;
  isSavingDigestSchedule: boolean;
  openKeywordsClientId: string | null;
  tibCatalogSearch: string;
  setTibCatalogSearch: React.Dispatch<React.SetStateAction<string>>;
  tibCatalogList: TibCatalogClient[];
  tibCatalogTotal: number;
  isLoadingTibCatalog: boolean;
  tibCatalogPage: number;
  setTibCatalogPage: React.Dispatch<React.SetStateAction<number>>;
  assignedConsigneeMap?: Map<string, { email: string; nombre_completo: string }>;
  onSelectTab: (tab: 'warehouse' | 'configuracion' | 'analiticas') => void;
  onSyncAllFromTib: () => void;
  onOpenAddClientModal: () => void;
  onToggleKeywordsPopover: (clientId: string, anchorEl: HTMLElement) => void;
  onRequestResetPassword: (client: ClientePortalItem) => void;
  onToggleClientActive: (clientId: string, targetActive: boolean) => void;
  onToggleClientRotulos: (clientId: string, targetEnabled: boolean) => void;
  onToggleClientEmailNotif: (
    clientId: string,
    field: keyof ClientEmailNotifPrefs,
    targetEnabled: boolean
  ) => void;
  onSaveNightlyDigestSchedule: (hora: number, minuto: 0 | 30) => void;
  onRequestDeactivateClient: (client: ClientePortalItem) => void;
  onAssignTibClientToPortal: (client: TibCatalogClient) => void;
  creationJob?: ClientCreationJobState | null;
  highlightedClientId?: string | null;
  isCreatingClient?: boolean;
  isResendingCreatedEmail?: boolean;
  onDismissCreationJob?: () => void;
  onRetryCreationJob?: () => void;
  onEditCreationJobInModal?: () => void;
  onResendCreatedClientEmail?: (email: string) => void;
}

export default function AdminConfigView({
  clientsList,
  filteredClientsList,
  isLoadingClients,
  staffList,
  isLoadingStaff,
  onRefreshStaff,
  showToast,
  totalSystemCount,
  totalFilteredCount,
  isSyncingAll,
  configSubTab,
  setConfigSubTab,
  clientSearchQuery,
  setClientSearchQuery,
  resendNotice,
  setResendNotice,
  resendingEmail,
  isTogglingActiveId,
  isTogglingRotulosId,
  togglingNotifKey,
  nightlyDigestHora,
  nightlyDigestMinuto,
  isSavingDigestSchedule,
  openKeywordsClientId,
  tibCatalogSearch,
  setTibCatalogSearch,
  tibCatalogList,
  tibCatalogTotal,
  isLoadingTibCatalog,
  tibCatalogPage,
  setTibCatalogPage,
  assignedConsigneeMap,
  onSelectTab,
  onSyncAllFromTib,
  onOpenAddClientModal,
  onToggleKeywordsPopover,
  onRequestResetPassword,
  onToggleClientActive,
  onToggleClientRotulos,
  onToggleClientEmailNotif,
  onSaveNightlyDigestSchedule,
  onRequestDeactivateClient,
  onAssignTibClientToPortal,
  creationJob = null,
  highlightedClientId = null,
  isCreatingClient = false,
  isResendingCreatedEmail = false,
  onDismissCreationJob,
  onRetryCreationJob,
  onEditCreationJobInModal,
  onResendCreatedClientEmail,
}: AdminConfigViewProps) {
  const tibTableRef = React.useRef<HTMLDivElement | null>(null);
  const tibTotalPages = Math.max(1, Math.ceil(tibCatalogTotal / 15));
  const [packagesSortOrder, setPackagesSortOrder] = React.useState<PackagesSortOrder>('default');

  const sortedClientsList = React.useMemo(
    () => sortClientsByTotalPackages(filteredClientsList, packagesSortOrder, isSuperadminEmail),
    [filteredClientsList, packagesSortOrder]
  );

  const goToTibPage = (nextPage: number, shouldScroll = false) => {
    if (nextPage === tibCatalogPage) return;
    setTibCatalogPage(nextPage);
    if (shouldScroll) {
      scrollElementToStart(tibTableRef.current);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Cabecera del Panel de Configuración */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#ff5722', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffffff', boxShadow: '0 2px 6px rgba(255,87,34,0.3)' }}>
              <Settings style={{ width: '20px', height: '20px' }} aria-hidden="true" />
            </div>
            <div>
              <h1 style={{ fontSize: '24px', fontWeight: 800, color: '#111827', margin: 0, letterSpacing: '-0.3px' }}>
                Panel de Configuración
              </h1>
              <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: '#6b7280' }}>
                Administración de clientes, asignación de casilleros y sincronización de envíos.
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => onSelectTab('warehouse')}
            style={{
              backgroundColor: '#ffffff',
              color: '#374151',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
            }}
          >
            <Package style={{ width: '14px', height: '14px', color: '#ff5722' }} aria-hidden="true" />
            <span>Volver a Listado Warehouse</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('analiticas')}
            style={{
              backgroundColor: '#ffffff',
              color: '#374151',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
            }}
          >
            <BarChart3 style={{ width: '14px', height: '14px', color: '#ff5722' }} aria-hidden="true" />
            <span>Estadísticas de Uso</span>
          </button>
        </div>
      </div>

      {/* Fila de Tarjetas de Resumen Técnico */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '16px' }}>
        {(() => {
          const regularClients = clientsList.filter((c) => !isSuperadminEmail(c.email));
          const activeRegularCount = regularClients.filter((c) => c.activo !== false).length;
          const inactiveRegularCount = regularClients.length - activeRegularCount;
          const rotulosEnabledCount = regularClients.filter((c) => c.acceso_rotulos === true).length;
          const superadminCount = clientsList.length - regularClients.length;
          return (
            <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '18px 20px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
              <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#6b7280', letterSpacing: '0.5px' }}>
                Clientes Activos en Portal
              </span>
              <div style={{ fontSize: '26px', fontWeight: 900, color: '#ff5722', marginTop: '4px' }}>
                {activeRegularCount}
                <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748b', marginLeft: '6px' }}>
                  / {regularClients.length} clientes
                </span>
              </div>
              <p style={{ fontSize: '12px', color: '#6b7280', margin: '2px 0 0' }}>
                {rotulosEnabledCount} con Rótulos activo
                {inactiveRegularCount > 0 ? ` • ${inactiveRegularCount} desactivado${inactiveRegularCount === 1 ? '' : 's'}` : ''}
                {superadminCount > 0 ? ` • ${superadminCount} superadmin${superadminCount === 1 ? '' : 's'}` : ''}
              </p>
            </div>
          );
        })()}

        <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '18px 20px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#6b7280', letterSpacing: '0.5px' }}>
            Equipo Interno AMEX
          </span>
          <div style={{ fontSize: '26px', fontWeight: 900, color: '#1d4ed8', marginTop: '4px' }}>
            {staffList.filter((s) => s.activo).length}
            <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748b', marginLeft: '6px' }}>
              / {staffList.length} total
            </span>
          </div>
          <p style={{ fontSize: '12px', color: '#6b7280', margin: '2px 0 0' }}>
            Trabajadores con consulta global de Warehouse.
          </p>
        </div>

        <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '18px 20px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#6b7280', letterSpacing: '0.5px' }}>
              Inventario en Portal
            </span>
            <div style={{ fontSize: '26px', fontWeight: 900, color: '#111827', marginTop: '4px' }}>
              {(totalSystemCount || totalFilteredCount).toLocaleString()} paquetes
            </div>
          </div>
          <button
            type="button"
            onClick={onSyncAllFromTib}
            disabled={isSyncingAll}
            style={{
              marginTop: '10px',
              backgroundColor: '#1e2229',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              padding: '8px 14px',
              fontSize: '12.5px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              cursor: isSyncingAll ? 'not-allowed' : 'pointer',
              opacity: isSyncingAll ? 0.7 : 1,
            }}
          >
            <RefreshCw style={{ width: '13px', height: '13px', color: '#ff5722', animation: isSyncingAll ? 'spin 1s linear infinite' : 'none' }} aria-hidden="true" />
            <span>{isSyncingAll ? 'Sincronizando con TIB...' : 'Sincronizar con API TIB'}</span>
          </button>
        </div>
      </div>

      {/* Tarjeta Principal de Directorio de Clientes */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)', padding: '22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px', marginBottom: '18px' }}>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#111827', margin: 0 }}>
              {configSubTab === 'internos' ? 'Equipo Interno AMEX' : 'Directorio de Clientes'}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#6b7280' }}>
              {configSubTab === 'internos'
                ? 'Administra usuarios laborales con acceso global de consulta al listado Warehouse.'
                : 'Crea accesos, asigna códigos de casillero y define alias para matching automático de paquetes.'}
            </p>
          </div>

          {configSubTab !== 'internos' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                disabled={isCreatingClient}
                onClick={onOpenAddClientModal}
                className="amex-focus-ring"
                title={isCreatingClient ? 'Hay un registro de cliente en curso...' : 'Registrar un nuevo cliente en el portal'}
                style={{
                  backgroundColor: isCreatingClient ? '#94a3b8' : '#ff5722',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '7px',
                  padding: '8px 18px',
                  fontSize: '13px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: isCreatingClient ? 'not-allowed' : 'pointer',
                  boxShadow: isCreatingClient ? 'none' : '0 2px 6px rgba(255,87,34,0.28)',
                }}
              >
                {isCreatingClient ? (
                  <>
                    <div
                      aria-hidden="true"
                      style={{
                        width: '13px',
                        height: '13px',
                        border: '2px solid #ffffff',
                        borderTopColor: 'transparent',
                        borderRadius: '50%',
                        animation: 'spin 0.9s linear infinite',
                      }}
                    />
                    <span>Registrando...</span>
                  </>
                ) : (
                  <>
                    <UserPlus style={{ width: '15px', height: '15px' }} aria-hidden="true" />
                    <span>Agregar Cliente</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Sub-pestañas: Usuarios Creados vs Catálogo TIB */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px', marginBottom: '16px' }}>
          <button
            type="button"
            onClick={() => setConfigSubTab('usuarios')}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: 'none',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: configSubTab === 'usuarios' ? '#ff5722' : '#f3f4f6',
              color: configSubTab === 'usuarios' ? '#ffffff' : '#4b5563',
              transition: 'all 0.15s ease',
            }}
          >
            <Users style={{ width: '15px', height: '15px' }} aria-hidden="true" />
            <span>Usuarios Creados en Portal ({clientsList.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setConfigSubTab('internos')}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: 'none',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: configSubTab === 'internos' ? '#1d4ed8' : '#f3f4f6',
              color: configSubTab === 'internos' ? '#ffffff' : '#4b5563',
              transition: 'all 0.15s ease',
            }}
          >
            <ShieldCheck style={{ width: '15px', height: '15px' }} aria-hidden="true" />
            <span>Equipo Interno AMEX ({staffList.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setConfigSubTab('tib')}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: 'none',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: configSubTab === 'tib' ? '#ff5722' : '#f3f4f6',
              color: configSubTab === 'tib' ? '#ffffff' : '#4b5563',
              transition: 'all 0.15s ease',
            }}
          >
            <Package style={{ width: '15px', height: '15px' }} aria-hidden="true" />
            <span>
              Catálogo Consignatarios TIB
              {tibCatalogTotal > 0 ? ` (${tibCatalogTotal.toLocaleString()})` : ''}
            </span>
          </button>
        </div>

        {/* Contenido Sub-Pestaña 2: Equipo Interno AMEX */}
        {configSubTab === 'internos' && (
          <InternalStaffPanel
            staffList={staffList}
            isLoadingStaff={isLoadingStaff}
            onStaffChanged={onRefreshStaff}
            showToast={showToast}
          />
        )}

        {/* Contenido Sub-Pestaña 1: Usuarios Creados */}
        {configSubTab === 'usuarios' && (
          <div>
            {creationJob && onDismissCreationJob && onRetryCreationJob && onEditCreationJobInModal && onResendCreatedClientEmail && (
              <ClientCreationProgressCard
                job={creationJob}
                isResendingEmail={isResendingCreatedEmail}
                onDismiss={onDismissCreationJob}
                onRetry={onRetryCreationJob}
                onEditInModal={onEditCreationJobInModal}
                onAddAnother={onOpenAddClientModal}
                onResendActivationEmail={onResendCreatedClientEmail}
              />
            )}

            {resendNotice && (
              <div
                role={resendNotice.type === 'error' ? 'alert' : 'status'}
                style={{
                  marginBottom: '14px',
                  padding: '12px 16px',
                  borderRadius: '8px',
                  backgroundColor: resendNotice.type === 'success' ? '#ecfdf5' : '#fef2f2',
                  border: `1px solid ${resendNotice.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
                  color: resendNotice.type === 'success' ? '#065f46' : '#991b1b',
                  fontSize: '13px',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                }}
              >
                {resendNotice.type === 'success' ? (
                  <CheckCircle2 style={{ width: '18px', height: '18px', color: '#10b981', flexShrink: 0 }} aria-hidden="true" />
                ) : (
                  <AlertCircle style={{ width: '18px', height: '18px', color: '#ef4444', flexShrink: 0 }} aria-hidden="true" />
                )}
                <div style={{ flex: 1 }}>{resendNotice.message}</div>
                <button
                  type="button"
                  onClick={() => setResendNotice(null)}
                  aria-label="Cerrar notificación"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    fontSize: '18px',
                    fontWeight: 700,
                    lineHeight: 1,
                    padding: '0 4px',
                  }}
                  title="Cerrar notificación"
                >
                  ×
                </button>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div style={{ position: 'relative', width: '340px', maxWidth: '100%' }}>
                <label htmlFor="admin-clients-search" className="visually-hidden">
                  Buscar cliente, correo o consignatario
                </label>
                <Search style={{ width: '14px', height: '14px', color: '#9ca3af', position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} aria-hidden="true" />
                <input
                  id="admin-clients-search"
                  type="text"
                  value={clientSearchQuery}
                  onChange={(e) => setClientSearchQuery(e.target.value)}
                  placeholder="Buscar cliente, correo o consignatario..."
                  className="amex-input"
                  style={{
                    width: '100%',
                    height: '38px',
                    paddingLeft: '32px',
                    paddingRight: clientSearchQuery ? '32px' : '10px',
                    borderRadius: '6px',
                    border: '1px solid #d1d5db',
                    fontSize: '12.5px',
                  }}
                />
                {clientSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setClientSearchQuery('')}
                    aria-label="Limpiar búsqueda de clientes"
                    className="amex-focus-ring"
                    style={{
                      position: 'absolute',
                      right: '8px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      padding: '2px',
                      color: '#9ca3af',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: '4px',
                    }}
                  >
                    <X style={{ width: '14px', height: '14px' }} aria-hidden="true" />
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginLeft: 'auto' }}>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '5px 10px',
                    borderRadius: '7px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    flexWrap: 'wrap',
                  }}
                >
                  <Clock style={{ width: '14px', height: '14px', color: '#0284c7', flexShrink: 0 }} aria-hidden="true" />
                  <label
                    htmlFor="admin-nightly-digest-time"
                    style={{ fontSize: '11.5px', fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}
                  >
                    Resumen nocturno (Enviado / Entregado):
                  </label>
                  <select
                    id="admin-nightly-digest-time"
                    aria-label="Hora de envío del resumen nocturno (Hora Perú)"
                    disabled={isSavingDigestSchedule}
                    value={formatDigestScheduleValue(nightlyDigestHora, nightlyDigestMinuto)}
                    onChange={(e) => {
                      const parsed = parseDigestScheduleValue(e.target.value);
                      if (parsed.ok) {
                        onSaveNightlyDigestSchedule(parsed.hora, parsed.minuto);
                      }
                    }}
                    className="amex-input"
                    style={{
                      height: '28px',
                      padding: '0 8px',
                      borderRadius: '5px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#0f172a',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: isSavingDigestSchedule ? 'wait' : 'pointer',
                    }}
                  >
                    {NIGHTLY_DIGEST_TIME_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', whiteSpace: 'nowrap' }}>
                    {isSavingDigestSchedule ? 'Guardando...' : 'Hora Perú'}
                  </span>
                </div>

                <span style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>
                  {clientSearchQuery.trim()
                    ? `Mostrando ${filteredClientsList.length} de ${clientsList.length} usuarios`
                    : `${clientsList.length} ${clientsList.length === 1 ? 'usuario registrado' : 'usuarios registrados'}`}
                </span>
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Tabla de usuarios creados en el portal"
              className="amex-table-scroll"
              style={{ border: '1px solid #e5e7eb', borderRadius: '8px' }}
            >
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
                <caption className="visually-hidden">Usuarios creados en el portal de clientes</caption>
                <thead>
                  <tr style={{ backgroundColor: '#f8f9fa', borderBottom: '1px solid #e5e7eb' }}>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563' }}>Consignatario / Nombre</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563' }}>Correo (Login)</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563' }}>Palabras Clave (Matching)</th>
                    <th
                      scope="col"
                      style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563', textAlign: 'center', whiteSpace: 'nowrap' }}
                      aria-sort={
                        packagesSortOrder === 'asc'
                          ? 'ascending'
                          : packagesSortOrder === 'desc'
                            ? 'descending'
                            : 'none'
                      }
                    >
                      <button
                        type="button"
                        onClick={() => setPackagesSortOrder((prev) => nextPackagesSortOrder(prev))}
                        title={
                          packagesSortOrder === 'default'
                            ? 'Ordenar por Total Paquetes (Mayor a menor)'
                            : packagesSortOrder === 'desc'
                              ? 'Ordenar por Total Paquetes (Menor a mayor)'
                              : 'Volver al orden original por fecha de registro'
                        }
                        className="amex-focus-ring"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '4px',
                          background: 'none',
                          border: 'none',
                          padding: '2px 4px',
                          margin: '-2px -4px',
                          borderRadius: '4px',
                          font: 'inherit',
                          fontWeight: 700,
                          color: packagesSortOrder === 'default' ? '#4b5563' : '#c2410c',
                          cursor: 'pointer',
                        }}
                      >
                        <span>Total Paquetes</span>
                        <span aria-hidden="true" style={{ fontSize: '11px', lineHeight: 1, opacity: packagesSortOrder === 'default' ? 0.45 : 1 }}>
                          {packagesSortOrder === 'desc' ? '↓' : packagesSortOrder === 'asc' ? '↑' : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563' }}>Estado</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563', textAlign: 'center', whiteSpace: 'nowrap' }}>Rótulos y Boletas</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563', textAlign: 'center', whiteSpace: 'nowrap' }}>Alertas Email</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563' }}>Fecha Registro</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563', textAlign: 'center', minWidth: '350px' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody style={{ opacity: isLoadingClients && clientsList.length > 0 ? 0.55 : 1, transition: 'opacity 0.2s ease' }}>
                  {isLoadingClients && clientsList.length === 0 ? (
                    <ConfigTableSkeletonRows rows={7} variant="clientes" />
                  ) : sortedClientsList.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>
                        <Users style={{ width: '36px', height: '36px', color: '#d1d5db', margin: '0 auto 8px' }} aria-hidden="true" />
                        <p style={{ fontWeight: 700, color: '#374151', margin: 0 }}>
                          {clientSearchQuery.trim()
                            ? `No hay clientes que coincidan con "${clientSearchQuery.trim()}"`
                            : 'No hay clientes registrados todavía'}
                        </p>
                        {clientSearchQuery.trim() ? (
                          <button
                            type="button"
                            onClick={() => setClientSearchQuery('')}
                            style={{
                              marginTop: '10px',
                              padding: '6px 12px',
                              borderRadius: '6px',
                              border: '1px solid #d1d5db',
                              backgroundColor: '#ffffff',
                              color: '#374151',
                              fontSize: '12px',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Limpiar filtro
                          </button>
                        ) : (
                          <p style={{ fontSize: '12px', color: '#9ca3af', marginTop: '4px' }}>
                            Crea un cliente nuevo con el botón &quot;+ Agregar Cliente&quot;.
                          </p>
                        )}
                      </td>
                    </tr>
                  ) : (
                    sortedClientsList.map((c, idx) => {
                      const isNewlyCreatedRow = highlightedClientId === c.id;
                      return (
                      <tr
                        key={c.id}
                        className={isNewlyCreatedRow ? 'amex-row-highlight' : undefined}
                        style={{
                          borderBottom: '1px solid #f3f4f6',
                          backgroundColor: isNewlyCreatedRow ? undefined : idx % 2 === 0 ? '#ffffff' : '#fafbfc',
                        }}
                      >
                        <td style={{ padding: '12px 14px', fontWeight: 700, color: '#111827' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span>{c.nombre_completo}</span>
                            {isNewlyCreatedRow && (
                              <span
                                style={{
                                  backgroundColor: '#ffedd5',
                                  color: '#c2410c',
                                  border: '1px solid #fdba74',
                                  padding: '1px 7px',
                                  borderRadius: '999px',
                                  fontSize: '10px',
                                  fontWeight: 800,
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.35px',
                                }}
                              >
                                Nuevo
                              </span>
                            )}
                            {isSuperadminEmail(c.email) && (
                              <span style={{ backgroundColor: '#ff5722', color: '#ffffff', padding: '1px 7px', borderRadius: '4px', fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                                Superadmin
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px', color: '#4b5563', fontFamily: 'monospace', fontSize: '12px' }}>
                          {c.email}
                        </td>
                        <td style={{ padding: '12px 14px', color: '#6b7280', fontSize: '11.5px', position: 'relative' }}>
                          {isSuperadminEmail(c.email) ? (
                            <span style={{ backgroundColor: '#fff7ed', color: '#c2410c', border: '1px solid #fed7aa', padding: '2px 7px', borderRadius: '4px', fontSize: '10.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <ShieldCheck style={{ width: '11px', height: '11px', color: '#ea580c' }} aria-hidden="true" />
                              <span>Acceso Global (Todos los paquetes)</span>
                            </span>
                          ) : (Array.isArray(c.alias_palabras_clave) && c.alias_palabras_clave.length > 0) ||
                            (Array.isArray(c.palabras_clave_grupo) && c.palabras_clave_grupo.length > 0) ? (
                            <div style={{ position: 'relative', display: 'inline-block' }}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleKeywordsPopover(c.id, e.currentTarget);
                                }}
                                aria-expanded={openKeywordsClientId === c.id}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  backgroundColor: '#f3f4f6',
                                  border: '1px solid #e5e7eb',
                                  borderRadius: '6px',
                                  padding: '4px 9px',
                                  fontSize: '11.5px',
                                  fontWeight: 600,
                                  color: '#374151',
                                  cursor: 'pointer',
                                  transition: 'all 0.15s ease',
                                  flexWrap: 'wrap',
                                }}
                              >
                                {Array.isArray(c.alias_palabras_clave) && c.alias_palabras_clave.length > 0 && (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                    <span
                                      style={{
                                        backgroundColor: '#374151',
                                        color: '#ffffff',
                                        borderRadius: '10px',
                                        padding: '1px 6px',
                                        fontSize: '10px',
                                        fontWeight: 700,
                                      }}
                                    >
                                      {c.alias_palabras_clave.length}
                                    </span>
                                    <span>
                                      {c.alias_palabras_clave.length === 1 ? 'exacto' : 'exactos'}
                                    </span>
                                  </span>
                                )}
                                {Array.isArray(c.palabras_clave_grupo) && c.palabras_clave_grupo.length > 0 && (
                                  <span
                                    style={{
                                      backgroundColor: '#f5f3ff',
                                      color: '#6d28d9',
                                      border: '1px solid #ddd6fe',
                                      borderRadius: '10px',
                                      padding: '1px 6px',
                                      fontSize: '10px',
                                      fontWeight: 800,
                                    }}
                                  >
                                    {c.palabras_clave_grupo.length}{' '}
                                    {c.palabras_clave_grupo.length === 1 ? 'sigla' : 'siglas'}
                                  </span>
                                )}
                                <ChevronDown
                                  aria-hidden="true"
                                  style={{
                                    width: '12px',
                                    height: '12px',
                                    color: '#6b7280',
                                    transform: openKeywordsClientId === c.id ? 'rotate(180deg)' : 'none',
                                    transition: 'transform 0.15s ease',
                                  }}
                                />
                              </button>
                            </div>
                          ) : (
                            <span style={{ color: '#9ca3af', fontStyle: 'italic', fontSize: '11.5px' }}>
                              Sin reglas asignadas
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <ClientPackageTotalBadge
                            email={c.email}
                            paquetesEstimados={c.paquetes_estimados}
                            totalSystemCount={totalSystemCount}
                          />
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          {c.activo === false ? (
                            <span style={{ backgroundColor: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Ban style={{ width: '11px', height: '11px', color: '#dc2626' }} aria-hidden="true" />
                              <span>Desactivado</span>
                            </span>
                          ) : c.password_establecido ? (
                            <span style={{ backgroundColor: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <CheckCircle2 style={{ width: '11px', height: '11px', color: '#16a34a' }} aria-hidden="true" />
                              <span>Activo</span>
                            </span>
                          ) : (
                            <span style={{ backgroundColor: '#fef3c7', color: '#92400e', border: '1px solid #fde68a', padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <span>⏳ Pendiente Activación</span>
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          {isSuperadminEmail(c.email) ? (
                            <span
                              title="Las cuentas Superadmin siempre tienen acceso al módulo Rótulos y Boletas"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '4px 9px',
                                borderRadius: '999px',
                                backgroundColor: '#fff7ed',
                                border: '1px solid #fed7aa',
                                color: '#c2410c',
                                fontSize: '11px',
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <Tags style={{ width: '11px', height: '11px' }} aria-hidden="true" />
                              <span>Siempre activo</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={c.acceso_rotulos === true}
                              disabled={isTogglingRotulosId === c.id}
                              onClick={() => onToggleClientRotulos(c.id, !(c.acceso_rotulos === true))}
                              className="amex-focus-ring"
                              title={
                                c.acceso_rotulos === true
                                  ? `Rótulos y Boletas ACTIVO para ${c.nombre_completo}. Haz clic para ocultarlo.`
                                  : `Rótulos y Boletas OCULTO para ${c.nombre_completo}. Haz clic para activarlo.`
                              }
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                padding: '5px 10px',
                                borderRadius: '999px',
                                border: `1px solid ${
                                  isTogglingRotulosId === c.id
                                    ? '#e2e8f0'
                                    : c.acceso_rotulos === true
                                    ? '#86efac'
                                    : '#cbd5e1'
                                }`,
                                backgroundColor:
                                  isTogglingRotulosId === c.id
                                    ? '#f8fafc'
                                    : c.acceso_rotulos === true
                                    ? '#ecfdf5'
                                    : '#f8fafc',
                                color:
                                  isTogglingRotulosId === c.id
                                    ? '#94a3b8'
                                    : c.acceso_rotulos === true
                                    ? '#047857'
                                    : '#475569',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: isTogglingRotulosId === c.id ? 'not-allowed' : 'pointer',
                                transition: 'all 0.15s ease',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {isTogglingRotulosId === c.id ? (
                                <>
                                  <div
                                    aria-hidden="true"
                                    style={{
                                      width: '11px',
                                      height: '11px',
                                      border: '2px solid #0284c7',
                                      borderTopColor: 'transparent',
                                      borderRadius: '50%',
                                      animation: 'spin 0.8s linear infinite',
                                    }}
                                  />
                                  <span>Guardando...</span>
                                </>
                              ) : (
                                <>
                                  <span
                                    aria-hidden="true"
                                    style={{
                                      width: '7px',
                                      height: '7px',
                                      borderRadius: '50%',
                                      backgroundColor: c.acceso_rotulos === true ? '#10b981' : '#94a3b8',
                                    }}
                                  />
                                  <Tags style={{ width: '11px', height: '11px' }} aria-hidden="true" />
                                  <span>{c.acceso_rotulos === true ? 'Activo' : 'Oculto'}</span>
                                </>
                              )}
                            </button>
                          )}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                          {isSuperadminEmail(c.email) ? (
                            <span
                              title="Las cuentas Superadmin no reciben correos automáticos de clientes"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '4px 9px',
                                borderRadius: '999px',
                                backgroundColor: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                color: '#64748b',
                                fontSize: '11px',
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <Mail style={{ width: '11px', height: '11px' }} aria-hidden="true" />
                              <span>Admin (Sin alertas)</span>
                            </span>
                          ) : (
                            <div
                              role="group"
                              aria-label={`Alertas de correo para ${c.nombre_completo}`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '5px',
                                flexWrap: 'nowrap',
                              }}
                            >
                              {(
                                [
                                  {
                                    field: 'notif_email_recibido' as const,
                                    label: 'Recibido',
                                    active: c.notif_email_recibido !== false,
                                    activeBg: '#fff7ed',
                                    activeBorder: '#fdba74',
                                    activeColor: '#c2410c',
                                    activeDot: '#f97316',
                                    hint: 'Correo en tiempo real al llegar a bodega Miami',
                                  },
                                  {
                                    field: 'notif_email_enviado' as const,
                                    label: 'Enviado',
                                    active: c.notif_email_enviado === true,
                                    activeBg: '#eff6ff',
                                    activeBorder: '#93c5fd',
                                    activeColor: '#1d4ed8',
                                    activeDot: '#2563eb',
                                    hint: `Resumen nocturno de paquetes En Vuelo (${formatPeruTimeLabel(nightlyDigestHora, nightlyDigestMinuto)} PE)`,
                                  },
                                  {
                                    field: 'notif_email_entregado' as const,
                                    label: 'Entregado',
                                    active: c.notif_email_entregado === true,
                                    activeBg: '#ecfdf5',
                                    activeBorder: '#86efac',
                                    activeColor: '#047857',
                                    activeDot: '#10b981',
                                    hint: `Resumen nocturno de paquetes Entregados (${formatPeruTimeLabel(nightlyDigestHora, nightlyDigestMinuto)} PE)`,
                                  },
                                ] as const
                              ).map((item) => {
                                const busyKey = `${c.id}:${item.field}`;
                                const isBusy = togglingNotifKey === busyKey;
                                return (
                                  <button
                                    key={item.field}
                                    type="button"
                                    role="switch"
                                    aria-checked={item.active}
                                    disabled={isBusy}
                                    onClick={() => onToggleClientEmailNotif(c.id, item.field, !item.active)}
                                    className="amex-focus-ring"
                                    title={`${item.label}: ${item.active ? 'ACTIVO' : 'INACTIVO'} — ${item.hint}. Clic para ${item.active ? 'desactivar' : 'activar'}.`}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '4px 8px',
                                      borderRadius: '999px',
                                      border: `1px solid ${
                                        isBusy
                                          ? '#e2e8f0'
                                          : item.active
                                          ? item.activeBorder
                                          : '#cbd5e1'
                                      }`,
                                      backgroundColor: isBusy
                                        ? '#f8fafc'
                                        : item.active
                                        ? item.activeBg
                                        : '#f8fafc',
                                      color: isBusy
                                        ? '#94a3b8'
                                        : item.active
                                        ? item.activeColor
                                        : '#64748b',
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      cursor: isBusy ? 'wait' : 'pointer',
                                      transition: 'all 0.15s ease',
                                      whiteSpace: 'nowrap',
                                      opacity: item.active ? 1 : 0.78,
                                    }}
                                  >
                                    {isBusy ? (
                                      <span
                                        aria-hidden="true"
                                        style={{
                                          width: '9px',
                                          height: '9px',
                                          border: '1.5px solid #0284c7',
                                          borderTopColor: 'transparent',
                                          borderRadius: '50%',
                                          animation: 'spin 0.8s linear infinite',
                                        }}
                                      />
                                    ) : (
                                      <span
                                        aria-hidden="true"
                                        style={{
                                          width: '6px',
                                          height: '6px',
                                          borderRadius: '50%',
                                          backgroundColor: item.active ? item.activeDot : '#94a3b8',
                                        }}
                                      />
                                    )}
                                    <span>{item.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', color: '#6b7280', fontSize: '11.5px' }}>
                          {formatDateTimeTIB(c.creado_en).date}
                        </td>
                        <td style={{ padding: '8px 14px', textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center', flexWrap: 'nowrap' }}>
                            <button
                              type="button"
                              onClick={() => onRequestResetPassword(c)}
                              disabled={resendingEmail === c.email}
                              title={`Enviar correo automático a ${c.email} para restablecer o recuperar su contraseña`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '6px 10px',
                                backgroundColor: resendingEmail === c.email ? '#f3f4f6' : '#fff7ed',
                                border: `1px solid ${resendingEmail === c.email ? '#e5e7eb' : '#fed7aa'}`,
                                borderRadius: '6px',
                                color: resendingEmail === c.email ? '#9ca3af' : '#c2410c',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: resendingEmail === c.email ? 'not-allowed' : 'pointer',
                                boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                                transition: 'all 0.15s ease',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {resendingEmail === c.email ? (
                                <>
                                  <div aria-hidden="true" style={{ width: '11px', height: '11px', border: '2px solid #ea580c', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                                  <span>Enviando...</span>
                                </>
                              ) : (
                                <>
                                  <KeyRound style={{ width: '12px', height: '12px', color: '#ea580c' }} aria-hidden="true" />
                                  <span>Restablecer</span>
                                </>
                              )}
                            </button>

                            {isSuperadminEmail(c.email) ? (
                              <span
                                title="Las cuentas Superadmin están protegidas y no pueden ser desactivadas"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '6px 10px',
                                  backgroundColor: '#f8fafc',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '6px',
                                  color: '#64748b',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  cursor: 'not-allowed',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <ShieldCheck style={{ width: '12px', height: '12px', color: '#0284c7' }} aria-hidden="true" />
                                <span>Protegido</span>
                              </span>
                            ) : c.activo === false ? (
                              <button
                                type="button"
                                onClick={() => onToggleClientActive(c.id, true)}
                                disabled={isTogglingActiveId === c.id}
                                title="Activar cuenta y permitir acceso al portal"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '6px 10px',
                                  backgroundColor: isTogglingActiveId === c.id ? '#f3f4f6' : '#f0fdf4',
                                  border: `1px solid ${isTogglingActiveId === c.id ? '#e5e7eb' : '#bbf7d0'}`,
                                  borderRadius: '6px',
                                  color: isTogglingActiveId === c.id ? '#9ca3af' : '#15803d',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  cursor: isTogglingActiveId === c.id ? 'not-allowed' : 'pointer',
                                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                                  transition: 'all 0.15s ease',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {isTogglingActiveId === c.id ? (
                                  <>
                                    <div aria-hidden="true" style={{ width: '11px', height: '11px', border: '2px solid #16a34a', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                                    <span>Activando...</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck style={{ width: '12px', height: '12px', color: '#16a34a' }} aria-hidden="true" />
                                    <span>Activar</span>
                                  </>
                                )}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onRequestDeactivateClient(c)}
                                disabled={isTogglingActiveId === c.id}
                                title="Desactivar cuenta y restringir acceso al portal"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '6px 10px',
                                  backgroundColor: isTogglingActiveId === c.id ? '#f3f4f6' : '#fef2f2',
                                  border: `1px solid ${isTogglingActiveId === c.id ? '#e5e7eb' : '#fecaca'}`,
                                  borderRadius: '6px',
                                  color: isTogglingActiveId === c.id ? '#9ca3af' : '#b91c1c',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  cursor: isTogglingActiveId === c.id ? 'not-allowed' : 'pointer',
                                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                                  transition: 'all 0.15s ease',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {isTogglingActiveId === c.id ? (
                                  <>
                                    <div aria-hidden="true" style={{ width: '11px', height: '11px', border: '2px solid #dc2626', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                                    <span>Desactivando...</span>
                                  </>
                                ) : (
                                  <>
                                    <UserX style={{ width: '12px', height: '12px', color: '#dc2626' }} aria-hidden="true" />
                                    <span>Desactivar</span>
                                  </>
                                )}
                              </button>
                            )}

                            <Link
                              href={`/configurar/${c.id}`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '6px 11px',
                                backgroundColor: '#0284c7',
                                border: 'none',
                                borderRadius: '6px',
                                color: '#ffffff',
                                fontSize: '11px',
                                fontWeight: 700,
                                textDecoration: 'none',
                                boxShadow: '0 1px 2px rgba(2,132,199,0.25)',
                                transition: 'all 0.15s ease',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <Pencil style={{ width: '11px', height: '11px' }} aria-hidden="true" />
                              <span>Configurar</span>
                            </Link>
                          </div>
                        </td>
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Contenido Sub-Pestaña 2: Catálogo Consignatarios TIB */}
        {configSubTab === 'tib' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div style={{ position: 'relative', width: '360px', maxWidth: '100%' }}>
                <label htmlFor="admin-tib-catalog-search" className="visually-hidden">
                  Buscar consignatarios en el catálogo TIB
                </label>
                {isLoadingTibCatalog ? (
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: '14px',
                      height: '14px',
                      border: '2px solid #ff5722',
                      borderTopColor: 'transparent',
                      borderRadius: '50%',
                      animation: 'spin 1s linear infinite',
                      pointerEvents: 'none',
                    }}
                  />
                ) : (
                  <Search style={{ width: '14px', height: '14px', color: '#9ca3af', position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} aria-hidden="true" />
                )}
                <input
                  id="admin-tib-catalog-search"
                  type="text"
                  value={tibCatalogSearch}
                  onChange={(e) => {
                    setTibCatalogSearch(e.target.value);
                    setTibCatalogPage(1);
                  }}
                  placeholder={
                    tibCatalogTotal > 0
                      ? `Buscar en ${tibCatalogTotal.toLocaleString()} consignatarios TIB...`
                      : 'Buscar consignatarios TIB...'
                  }
                  className="amex-input"
                  style={{
                    width: '100%',
                    height: '38px',
                    paddingLeft: '32px',
                    paddingRight: tibCatalogSearch ? '32px' : '10px',
                    borderRadius: '6px',
                    border: '1px solid #d1d5db',
                    fontSize: '12.5px',
                  }}
                />
                {tibCatalogSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setTibCatalogSearch('');
                      setTibCatalogPage(1);
                    }}
                    aria-label="Limpiar búsqueda de consignatarios"
                    className="amex-focus-ring"
                    style={{
                      position: 'absolute',
                      right: '8px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      padding: '2px',
                      color: '#9ca3af',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: '4px',
                    }}
                  >
                    <X style={{ width: '14px', height: '14px' }} aria-hidden="true" />
                  </button>
                )}
              </div>
              <span style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>
                Mostrando {tibCatalogList.length} de {tibCatalogTotal.toLocaleString()} consignatarios
              </span>
            </div>

            <div ref={tibTableRef} style={{ border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden', scrollMarginTop: 'calc(72px + env(safe-area-inset-top))' }}>
              <TablePaginationBar
                position="top"
                currentPage={tibCatalogPage}
                totalPages={tibTotalPages}
                disabled={isLoadingTibCatalog}
                onPageChange={(nextPage) => goToTibPage(nextPage, false)}
                summary={
                  <>
                    Página <strong style={{ color: '#111827' }}>{tibCatalogPage}</strong> de{' '}
                    <strong style={{ color: '#111827' }}>{tibTotalPages.toLocaleString()}</strong> (
                    {tibCatalogTotal.toLocaleString()} consignatarios)
                  </>
                }
              />

              <div
                tabIndex={0}
                role="region"
                aria-label="Tabla del catálogo de consignatarios TIB"
                className="amex-table-scroll"
              >
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
                <caption className="visually-hidden">Catálogo de consignatarios TIB</caption>
                <thead>
                  <tr style={{ backgroundColor: '#f8f9fa', borderBottom: '1px solid #e5e7eb' }}>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563' }}>Consignatario (Nombre en TIB)</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563' }}>ID TIB</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563', textAlign: 'center' }}>Total Paquetes</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563', textAlign: 'center' }}>En Bodega</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563', textAlign: 'center' }}>En Tránsito</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563', textAlign: 'center' }}>Entregados</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563' }}>Último WR</th>
                    <th scope="col" style={{ padding: '12px 14px', fontWeight: 700, color: '#4b5563', textAlign: 'right' }}>Acción</th>
                  </tr>
                </thead>
                <tbody style={{ opacity: isLoadingTibCatalog && tibCatalogList.length > 0 ? 0.55 : 1, transition: 'opacity 0.2s ease' }}>
                  {isLoadingTibCatalog && tibCatalogList.length === 0 ? (
                    <ConfigTableSkeletonRows rows={8} variant="tib" />
                  ) : tibCatalogList.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>
                        <Package style={{ width: '36px', height: '36px', color: '#d1d5db', margin: '0 auto 8px' }} aria-hidden="true" />
                        <p style={{ fontWeight: 700, color: '#374151', margin: 0 }}>
                          {tibCatalogSearch.trim()
                            ? `No hay consignatarios que coincidan con "${tibCatalogSearch.trim()}"`
                            : 'No hay consignatarios registrados'}
                        </p>
                        {tibCatalogSearch.trim() ? (
                          <button
                            type="button"
                            onClick={() => {
                              setTibCatalogSearch('');
                              setTibCatalogPage(1);
                            }}
                            style={{
                              marginTop: '10px',
                              padding: '6px 12px',
                              borderRadius: '6px',
                              border: '1px solid #d1d5db',
                              backgroundColor: '#ffffff',
                              color: '#374151',
                              fontSize: '12px',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Limpiar búsqueda
                          </button>
                        ) : (
                          <p style={{ fontSize: '12px', color: '#9ca3af', marginTop: '4px' }}>Prueba buscando otro nombre.</p>
                        )}
                      </td>
                    </tr>
                  ) : (
                    tibCatalogList.map((client, idx) => {
                      const portalOwner = assignedConsigneeMap?.get(cleanExactString(client.nombre));
                      return (
                      <tr key={client.id || idx} style={{ borderBottom: '1px solid #f3f4f6', backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafbfc' }}>
                        <td style={{ padding: '12px 14px', fontWeight: 700, color: '#111827' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span>{client.nombre}</span>
                            {portalOwner && (
                              <span
                                title={`Vinculado en portal a ${portalOwner.email}`}
                                style={{
                                  backgroundColor: '#ecfdf5',
                                  color: '#047857',
                                  border: '1px solid #a7f3d0',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  fontSize: '10px',
                                  fontWeight: 700,
                                }}
                              >
                                ✓ En portal ({portalOwner.email})
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px', color: '#6b7280', fontFamily: 'monospace', fontSize: '12px' }}>
                          #{client.iclient || 'S/ID'}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <span style={{ backgroundColor: '#ffedd5', color: '#c2410c', padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 800 }}>
                            {client.total_paquetes}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center', color: client.recibidos > 0 ? '#ea580c' : '#9ca3af', fontWeight: client.recibidos > 0 ? 800 : 500 }}>
                          {client.recibidos}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center', color: client.enviados > 0 ? '#2563eb' : '#9ca3af', fontWeight: client.enviados > 0 ? 800 : 500 }}>
                          {client.enviados}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center', color: '#6b7280' }}>
                          {client.entregados}
                        </td>
                        <td style={{ padding: '12px 14px', color: '#6b7280', fontFamily: 'monospace', fontSize: '11px' }}>
                          {client.ultimo_wr || '—'}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => onAssignTibClientToPortal(client)}
                            style={{
                              backgroundColor: '#ff5722',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '5px',
                              padding: '5px 10px',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              boxShadow: '0 1px 3px rgba(255,87,34,0.2)',
                            }}
                          >
                            <UserPlus style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                            <span>Asignar Portal</span>
                          </button>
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
                currentPage={tibCatalogPage}
                totalPages={tibTotalPages}
                disabled={isLoadingTibCatalog}
                onPageChange={(nextPage) => goToTibPage(nextPage, true)}
                summary={
                  <>
                    Página <strong style={{ color: '#111827' }}>{tibCatalogPage}</strong> de{' '}
                    <strong style={{ color: '#111827' }}>{tibTotalPages.toLocaleString()}</strong> (
                    {tibCatalogTotal.toLocaleString()} consignatarios)
                  </>
                }
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
