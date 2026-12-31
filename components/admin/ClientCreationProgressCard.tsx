'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
  Package,
  Pencil,
  RefreshCw,
  Settings,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  ClientCreationJobState,
  ClientCreationStageId,
  ClientCreationStageStatus,
} from '@/lib/portal/clientCreation';

export interface ClientCreationProgressCardProps {
  job: ClientCreationJobState;
  isResendingEmail?: boolean;
  onDismiss: () => void;
  onRetry: () => void;
  onEditInModal: () => void;
  onAddAnother: () => void;
  onResendActivationEmail: (email: string) => void;
}

const STAGE_META: {
  id: ClientCreationStageId;
  title: string;
  Icon: React.ComponentType<{ style?: React.CSSProperties; 'aria-hidden'?: boolean }>;
}[] = [
  { id: 'account', title: '1. Cuenta y Perfil', Icon: UserCheck },
  { id: 'email', title: '2. Correo de Activación', Icon: Mail },
  { id: 'packages', title: '3. Paquetes TIB', Icon: Package },
];

function getStagePalette(status: ClientCreationStageStatus) {
  switch (status) {
    case 'active':
      return {
        bg: '#fff7ed',
        border: '#fdba74',
        badgeBg: '#ff5722',
        badgeColor: '#ffffff',
        titleColor: '#9a3412',
        detailColor: '#c2410c',
      };
    case 'done':
      return {
        bg: '#ecfdf5',
        border: '#a7f3d0',
        badgeBg: '#10b981',
        badgeColor: '#ffffff',
        titleColor: '#065f46',
        detailColor: '#047857',
      };
    case 'warning':
      return {
        bg: '#fffbeb',
        border: '#fcd34d',
        badgeBg: '#f59e0b',
        badgeColor: '#ffffff',
        titleColor: '#92400e',
        detailColor: '#b45309',
      };
    case 'error':
      return {
        bg: '#fef2f2',
        border: '#fecaca',
        badgeBg: '#ef4444',
        badgeColor: '#ffffff',
        titleColor: '#991b1b',
        detailColor: '#b91c1c',
      };
    default:
      return {
        bg: '#f8fafc',
        border: '#e2e8f0',
        badgeBg: '#e2e8f0',
        badgeColor: '#64748b',
        titleColor: '#475569',
        detailColor: '#64748b',
      };
  }
}

export default function ClientCreationProgressCard({
  job,
  isResendingEmail = false,
  onDismiss,
  onRetry,
  onEditInModal,
  onAddAnother,
  onResendActivationEmail,
}: ClientCreationProgressCardProps) {
  const isRunning = job.status === 'running';
  const isCompleted = job.status === 'completed';
  const isWarning = job.status === 'completed_with_warning';
  const isError = job.status === 'error';

  const displayName = job.createdUser?.nombre_completo || job.draft.nombre_completo;
  const displayEmail = job.createdUser?.email || job.draft.email;

  const completedStagesCount = STAGE_META.filter(
    (s) => job.stages[s.id].status === 'done' || job.stages[s.id].status === 'warning'
  ).length;
  const progressPercent = isCompleted || isWarning ? 100 : Math.max(12, Math.round((completedStagesCount / 3) * 100));

  const cardAccent = isError
    ? {
        border: '#fecaca',
        bg: '#ffffff',
        headerBg: '#fef2f2',
        barColor: '#ef4444',
        iconBg: '#fee2e2',
        iconColor: '#dc2626',
        titleColor: '#991b1b',
      }
    : isWarning
      ? {
          border: '#fde68a',
          bg: '#ffffff',
          headerBg: '#fffbeb',
          barColor: '#f59e0b',
          iconBg: '#fef3c7',
          iconColor: '#d97706',
          titleColor: '#92400e',
        }
      : isCompleted
        ? {
            border: '#a7f3d0',
            bg: '#ffffff',
            headerBg: '#ecfdf5',
            barColor: '#10b981',
            iconBg: '#d1fae5',
            iconColor: '#059669',
            titleColor: '#065f46',
          }
        : {
            border: '#fed7aa',
            bg: '#ffffff',
            headerBg: '#fff7ed',
            barColor: '#ff5722',
            iconBg: '#ffedd5',
            iconColor: '#ea580c',
            titleColor: '#9a3412',
          };

  const elapsedSec =
    job.completedAt && job.startedAt
      ? Math.max(0.1, (job.completedAt - job.startedAt) / 1000).toFixed(1)
      : null;

  return (
    <section
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      aria-label="Estado de registro y vinculación de cliente"
      className="amex-creation-card-enter"
      style={{
        marginBottom: '16px',
        borderRadius: '12px',
        border: `1px solid ${cardAccent.border}`,
        backgroundColor: cardAccent.bg,
        boxShadow: '0 8px 24px -10px rgba(15, 23, 42, 0.14), 0 2px 6px rgba(15, 23, 42, 0.04)',
        overflow: 'hidden',
      }}
    >
      {/* Barra superior de progreso */}
      <div
        style={{
          height: '4px',
          width: '100%',
          backgroundColor: '#f1f5f9',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {isRunning ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: cardAccent.barColor,
              transformOrigin: 'left center',
              animation: 'indeterminateBar 1.5s ease-in-out infinite',
            }}
          />
        ) : (
          <div
            style={{
              height: '100%',
              width: `${progressPercent}%`,
              backgroundColor: cardAccent.barColor,
              transition: 'width 0.35s ease',
            }}
          />
        )}
      </div>

      {/* Cabecera de estado */}
      <div
        style={{
          padding: '13px 16px',
          backgroundColor: cardAccent.headerBg,
          borderBottom: `1px solid ${cardAccent.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0, flex: '1 1 280px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              backgroundColor: cardAccent.iconBg,
              color: cardAccent.iconColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {isRunning ? (
              <Loader2 style={{ width: '19px', height: '19px', animation: 'spin 0.9s linear infinite' }} aria-hidden="true" />
            ) : isError ? (
              <AlertCircle style={{ width: '20px', height: '20px' }} aria-hidden="true" />
            ) : isWarning ? (
              <AlertTriangle style={{ width: '20px', height: '20px' }} aria-hidden="true" />
            ) : (
              <CheckCircle2 style={{ width: '20px', height: '20px' }} aria-hidden="true" />
            )}
          </div>

          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: cardAccent.titleColor }}>
                {isRunning
                  ? `Registrando y vinculando a ${displayName}`
                  : isCompleted
                    ? `Cliente ${displayName} creado y vinculado`
                    : isWarning
                      ? `Cliente ${displayName} creado (revisar correo)`
                      : `No se pudo registrar a ${displayName}`}
              </h3>
              <span
                style={{
                  fontFamily: 'monospace',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: '#334155',
                  backgroundColor: 'rgba(255, 255, 255, 0.85)',
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  borderRadius: '999px',
                  padding: '2px 9px',
                }}
              >
                {displayEmail}
              </span>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#475569', lineHeight: 1.35 }}>
              {isRunning
                ? 'Procesando en vivo en segundo plano. Puedes seguir consultando el directorio.'
                : isError
                  ? job.errorMessage || 'Ocurrió un error inesperado al procesar la solicitud.'
                  : job.summaryMessage || 'Proceso completado correctamente.'}
              {elapsedSec && !isRunning && (
                <span style={{ color: '#64748b', marginLeft: '6px', fontWeight: 600 }}>
                  ({elapsedSec}s)
                </span>
              )}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          {isRunning ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 10px',
                borderRadius: '999px',
                backgroundColor: '#ffffff',
                border: '1px solid #fdba74',
                color: '#c2410c',
                fontSize: '11px',
                fontWeight: 800,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  backgroundColor: '#ff5722',
                }}
              />
              <span>En vivo</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Cerrar tarjeta de estado"
              className="amex-focus-ring"
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                border: '1px solid rgba(148, 163, 184, 0.35)',
                backgroundColor: '#ffffff',
                color: '#64748b',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X style={{ width: '15px', height: '15px' }} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Stepper visual de 3 etapas reales */}
      <div style={{ padding: '14px 16px' }}>
        <div className="amex-creation-stepper">
          {STAGE_META.map(({ id, title, Icon }) => {
            const stage = job.stages[id];
            const palette = getStagePalette(stage.status);

            return (
              <div
                key={id}
                style={{
                  borderRadius: '10px',
                  border: `1px solid ${palette.border}`,
                  backgroundColor: palette.bg,
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  transition: 'background-color 0.2s ease, border-color 0.2s ease',
                }}
              >
                <div
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '8px',
                    backgroundColor: palette.badgeBg,
                    color: palette.badgeColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: '1px',
                  }}
                >
                  {stage.status === 'active' ? (
                    <Loader2 style={{ width: '15px', height: '15px', animation: 'spin 0.9s linear infinite' }} aria-hidden="true" />
                  ) : stage.status === 'done' ? (
                    <CheckCircle2 style={{ width: '15px', height: '15px' }} aria-hidden="true" />
                  ) : stage.status === 'warning' ? (
                    <AlertTriangle style={{ width: '15px', height: '15px' }} aria-hidden="true" />
                  ) : stage.status === 'error' ? (
                    <AlertCircle style={{ width: '15px', height: '15px' }} aria-hidden="true" />
                  ) : (
                    <Icon style={{ width: '14px', height: '14px' }} aria-hidden={true} />
                  )}
                </div>

                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 800, color: palette.titleColor }}>
                      {title}
                    </span>
                    {id === 'packages' && typeof job.paquetesVinculados === 'number' && stage.status === 'done' && (
                      <span
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 800,
                          color: '#065f46',
                          backgroundColor: '#d1fae5',
                          border: '1px solid #6ee7b7',
                          borderRadius: '999px',
                          padding: '1px 7px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {job.paquetesVinculados.toLocaleString('es-PE')} paq.
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: '11.5px',
                      color: palette.detailColor,
                      marginTop: '2px',
                      lineHeight: 1.35,
                      wordBreak: 'break-word',
                    }}
                  >
                    {stage.detail}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Acciones rápidas al finalizar o en caso de error/advertencia */}
        {!isRunning && (
          <div
            style={{
              marginTop: '12px',
              paddingTop: '12px',
              borderTop: '1px solid #f1f5f9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              {(isCompleted || isWarning) && job.createdUser && (
                <Link
                  href={`/configurar/${job.createdUser.id}`}
                  className="amex-focus-ring"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 13px',
                    borderRadius: '7px',
                    backgroundColor: '#1e293b',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 700,
                    textDecoration: 'none',
                  }}
                >
                  <Settings style={{ width: '13px', height: '13px' }} aria-hidden="true" />
                  <span>Configurar cliente</span>
                  <ArrowRight style={{ width: '13px', height: '13px' }} aria-hidden="true" />
                </Link>
              )}

              {isWarning && job.createdUser && (
                <button
                  type="button"
                  disabled={isResendingEmail}
                  onClick={() => onResendActivationEmail(job.createdUser!.email)}
                  className="amex-focus-ring"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 13px',
                    borderRadius: '7px',
                    border: '1px solid #fcd34d',
                    backgroundColor: '#fffbeb',
                    color: '#92400e',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: isResendingEmail ? 'not-allowed' : 'pointer',
                  }}
                >
                  {isResendingEmail ? (
                    <Loader2 style={{ width: '13px', height: '13px', animation: 'spin 0.9s linear infinite' }} aria-hidden="true" />
                  ) : (
                    <Mail style={{ width: '13px', height: '13px' }} aria-hidden="true" />
                  )}
                  <span>{isResendingEmail ? 'Reenviando correo...' : 'Reenviar correo de activación'}</span>
                </button>
              )}

              {isError && (
                <>
                  <button
                    type="button"
                    onClick={onRetry}
                    className="amex-focus-ring"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 14px',
                      borderRadius: '7px',
                      border: 'none',
                      backgroundColor: '#ff5722',
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: '0 2px 4px rgba(255, 87, 34, 0.25)',
                    }}
                  >
                    <RefreshCw style={{ width: '13px', height: '13px' }} aria-hidden="true" />
                    <span>Reintentar ahora</span>
                  </button>

                  <button
                    type="button"
                    onClick={onEditInModal}
                    className="amex-focus-ring"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 13px',
                      borderRadius: '7px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#1e293b',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <Pencil style={{ width: '13px', height: '13px' }} aria-hidden="true" />
                    <span>Editar datos en modal</span>
                  </button>
                </>
              )}
            </div>

            {(isCompleted || isWarning) && (
              <button
                type="button"
                onClick={onAddAnother}
                className="amex-focus-ring"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 13px',
                  borderRadius: '7px',
                  border: '1px solid #fed7aa',
                  backgroundColor: '#fff7ed',
                  color: '#c2410c',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <UserPlus style={{ width: '13px', height: '13px' }} aria-hidden="true" />
                <span>+ Agregar otro cliente</span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
