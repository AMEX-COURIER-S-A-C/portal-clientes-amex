'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { ToastNotice } from '@/lib/portal/types';

export interface ShowToastOptions {
  actionHref?: string;
  actionLabel?: string;
}

const toastDurationMap = new WeakMap<ToastNotice, number>();
let lastToastId = 0;

/**
 * Hook compartido para gestionar notificaciones flotantes.
 * El temporizador de auto-cierre se gestiona en `ToastBanner` para soportar
 * pausa automática al pasar el puntero o enfocar la notificación (WCAG 2.2.1).
 */
export function useToastNotice(durationMs = 5500) {
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const clearToast = useCallback(() => {
    setToast(null);
  }, []);

  const showToast = useCallback(
    (type: ToastNotice['type'], message: string, options?: ShowToastOptions) => {
      const nextId = Math.max(Date.now(), lastToastId + 1);
      lastToastId = nextId;
      const nextToast: ToastNotice = {
        id: nextId,
        type,
        message,
        actionHref: options?.actionHref,
        actionLabel: options?.actionLabel,
      };
      toastDurationMap.set(nextToast, durationMs);
      setToast(nextToast);
    },
    [durationMs]
  );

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
 * Notificación flotante compartida con regiones vivas persistentes y pausa en hover/foco (WCAG 2.2.1).
 */
export function ToastBanner({
  toast,
  onClose,
  position = 'bottom-right',
  durationMs,
}: {
  toast: ToastNotice | null;
  onClose: () => void;
  position?: 'bottom-right' | 'top-right';
  durationMs?: number;
}) {
  const toastId = toast?.id ?? null;
  const resolvedDurationMs =
    durationMs ?? (toast ? toastDurationMap.get(toast) : undefined) ?? 5500;

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const remainingMsRef = useRef<number>(resolvedDurationMs);
  const isHoveredRef = useRef(false);
  const isFocusedRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startedAtRef.current = null;
  }, []);

  const startTimer = useCallback(() => {
    clearTimer();
    if (remainingMsRef.current <= 0) {
      onCloseRef.current();
      return;
    }
    startedAtRef.current = Date.now();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      startedAtRef.current = null;
      remainingMsRef.current = 0;
      onCloseRef.current();
    }, remainingMsRef.current);
  }, [clearTimer]);

  const pauseTimer = useCallback(() => {
    if (startedAtRef.current !== null) {
      const elapsed = Date.now() - startedAtRef.current;
      remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
    }
    clearTimer();
  }, [clearTimer]);

  const resumeTimerIfIdle = useCallback(() => {
    if (toastId === null || resolvedDurationMs <= 0) return;
    if (isHoveredRef.current || isFocusedRef.current) return;
    startTimer();
  }, [toastId, resolvedDurationMs, startTimer]);

  useEffect(() => {
    clearTimer();
    isHoveredRef.current = false;
    isFocusedRef.current = false;

    if (toastId === null || resolvedDurationMs <= 0) {
      remainingMsRef.current = 0;
      return;
    }

    remainingMsRef.current = resolvedDurationMs;
    startTimer();

    return () => {
      clearTimer();
    };
  }, [toastId, resolvedDurationMs, clearTimer, startTimer]);

  const handleMouseEnter = () => {
    isHoveredRef.current = true;
    pauseTimer();
  };

  const handleMouseLeave = () => {
    isHoveredRef.current = false;
    resumeTimerIfIdle();
  };

  const handleFocusCapture = () => {
    isFocusedRef.current = true;
    pauseTimer();
  };

  const handleBlurCapture = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      isFocusedRef.current = false;
      resumeTimerIfIdle();
    }
  };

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

  const renderToastCard = (activeToast: ToastNotice) => {
    const theme = TOAST_THEME[activeToast.type];
    return (
      <div
        key={activeToast.id}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocusCapture={handleFocusCapture}
        onBlurCapture={handleBlurCapture}
        style={{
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
        {activeToast.type === 'success' ? (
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
          <span style={{ fontWeight: 600 }}>{activeToast.message}</span>
          {activeToast.actionHref && activeToast.actionLabel && (
            <div>
              <Link
                href={activeToast.actionHref}
                onClick={onClose}
                className="amex-focus-ring"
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
                {activeToast.actionLabel}
              </Link>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar notificación"
          className="amex-focus-ring"
          style={{
            background: 'none',
            border: 'none',
            padding: '2px',
            minWidth: '24px',
            minHeight: '24px',
            borderRadius: '4px',
            color: 'inherit',
            opacity: 0.75,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            margin: '-3px -4px -3px 0',
          }}
        >
          <X style={{ width: '14px', height: '14px' }} aria-hidden="true" />
        </button>
      </div>
    );
  };

  return (
    <div
      role="region"
      aria-label="Notificaciones"
      style={{
        position: 'fixed',
        ...positionStyle,
        zIndex: 130,
        maxWidth: 'min(420px, calc(100vw - 32px))',
        pointerEvents: toast ? 'auto' : 'none',
      }}
    >
      <div role="status" aria-live="polite" aria-atomic="true">
        {toast && toast.type !== 'error' ? renderToastCard(toast) : null}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true">
        {toast && toast.type === 'error' ? renderToastCard(toast) : null}
      </div>
    </div>
  );
}
