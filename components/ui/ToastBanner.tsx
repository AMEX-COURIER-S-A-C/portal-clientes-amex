'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { ToastNotice } from '@/lib/portal/types';

export interface ShowToastOptions {
  actionHref?: string;
  actionLabel?: string;
}

/**
 * Hook compartido para gestionar notificaciones flotantes con auto-cierre seguro.
 */
export function useToastNotice(durationMs = 5500) {
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (type: ToastNotice['type'], message: string, options?: ShowToastOptions) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setToast({
        id: Date.now(),
        type,
        message,
        actionHref: options?.actionHref,
        actionLabel: options?.actionLabel,
      });
      timerRef.current = setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, durationMs);
    },
    [durationMs]
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { toast, showToast, clearToast };
}

const TOAST_THEME: Record<
  ToastNotice['type'],
  { bg: string; border: string; text: string; iconColor: string }
> = {
  success: {
    bg: '#ecfdf5',
    border: '#a7f3d0',
    text: '#065f46',
    iconColor: '#16a34a',
  },
  error: {
    bg: '#fef2f2',
    border: '#fecaca',
    text: '#991b1b',
    iconColor: '#dc2626',
  },
  info: {
    bg: '#eff6ff',
    border: '#bfdbfe',
    text: '#1e40af',
    iconColor: '#2563eb',
  },
};

/**
 * Notificación flotante compartida para confirmaciones y alertas sin requerir scroll.
 */
export function ToastBanner({
  toast,
  onClose,
  position = 'bottom-right',
}: {
  toast: ToastNotice | null;
  onClose: () => void;
  position?: 'bottom-right' | 'top-right';
}) {
  if (!toast) return null;

  const theme = TOAST_THEME[toast.type];
  const positionStyle: React.CSSProperties =
    position === 'top-right'
      ? {
          top: 'calc(74px + env(safe-area-inset-top))',
          right: '16px',
        }
      : {
          bottom: 'calc(16px + env(safe-area-inset-bottom))',
          right: '16px',
        };

  return (
    <div
      key={toast.id}
      role={toast.type === 'error' ? 'alert' : 'status'}
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
      style={{
        position: 'fixed',
        ...positionStyle,
        zIndex: 130,
        maxWidth: 'min(420px, calc(100vw - 32px))',
        backgroundColor: theme.bg,
        border: `1px solid ${theme.border}`,
        color: theme.text,
        borderRadius: '10px',
        boxShadow:
          '0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 4px 10px -4px rgba(0, 0, 0, 0.1)',
        padding: '12px 14px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '10px',
        fontSize: '13px',
        lineHeight: 1.4,
      }}
    >
      {toast.type === 'success' ? (
        <CheckCircle2
          style={{ width: '18px', height: '18px', color: theme.iconColor, flexShrink: 0, marginTop: '1px' }}
          aria-hidden="true"
        />
      ) : (
        <AlertCircle
          style={{ width: '18px', height: '18px', color: theme.iconColor, flexShrink: 0, marginTop: '1px' }}
          aria-hidden="true"
        />
      )}

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <span style={{ fontWeight: 600 }}>{toast.message}</span>
        {toast.actionHref && toast.actionLabel && (
          <div>
            <Link
              href={toast.actionHref}
              onClick={onClose}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '12px',
                fontWeight: 700,
                color: theme.text,
                textDecoration: 'underline',
                textUnderlineOffset: '2px',
              }}
            >
              {toast.actionLabel}
            </Link>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar notificación"
        style={{
          background: 'none',
          border: 'none',
          padding: '2px',
          color: 'inherit',
          opacity: 0.7,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          flexShrink: 0,
        }}
      >
        <X style={{ width: '14px', height: '14px' }} aria-hidden="true" />
      </button>
    </div>
  );
}
