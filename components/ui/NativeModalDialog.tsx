'use client';

import React, { useEffect, useRef } from 'react';

export interface NativeModalDialogProps {
  open: boolean;
  onClose: () => void;
  ariaLabelledBy?: string;
  ariaLabel?: string;
  /** Si es true, bloquea cierre por clic externo y por tecla Escape (ej. mientras guarda). */
  preventClose?: boolean;
  /** Permite light-dismiss al hacer clic en el backdrop (default: true). */
  closeOnBackdropClick?: boolean;
  maxWidth?: string;
  padding?: string;
  backgroundColor?: string;
  borderRadius?: string;
  panelStyle?: React.CSSProperties;
  backdropVariant?: 'default' | 'dark';
  children: React.ReactNode;
}

/**
 * Contenedor modal basado en el elemento nativo `<dialog>` con `.showModal()`.
 * El navegador provee Top Layer, inert automático en el fondo, trampa de foco, Esc/gesto atrás
 * y retorno de foco al disparador sin JS manual. Incluye fallback pointerdown/pointerup para
 * `closedby="any"` en navegadores sin soporte nativo (Safari).
 */
export default function NativeModalDialog({
  open,
  onClose,
  ariaLabelledBy,
  ariaLabel,
  preventClose = false,
  closeOnBackdropClick = true,
  maxWidth = '560px',
  padding = '0',
  backgroundColor = '#ffffff',
  borderRadius = '12px',
  panelStyle,
  backdropVariant = 'default',
  children,
}: NativeModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const onCloseRef = useRef(onClose);
  const preventCloseRef = useRef(preventClose);
  const closingProgrammaticallyRef = useRef(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    preventCloseRef.current = preventClose;
  }, [preventClose]);

  // Sincronizar apertura/cierre usando únicamente la API modal nativa `.showModal()` / `.close()`
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      closingProgrammaticallyRef.current = false;
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      closingProgrammaticallyRef.current = true;
      dialog.close();
    }
  }, [open]);

  // Escuchar `cancel` (Esc / back gesture) y `close` (limpiando returnValue para evitar fugas entre aperturas)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (e: Event) => {
      if (preventCloseRef.current) {
        e.preventDefault();
      }
    };

    const handleClose = () => {
      dialog.returnValue = '';
      if (closingProgrammaticallyRef.current) {
        closingProgrammaticallyRef.current = false;
        return;
      }
      onCloseRef.current();
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
    };
  }, []);

  // Fallback para light-dismiss (`closedby="any"`) en Safari/navegadores sin `closedBy` en HTMLDialogElement
  useEffect(() => {
    if (!open || !closeOnBackdropClick || preventClose) return;
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
      return;
    }

    const dialog = dialogRef.current;
    if (!dialog) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && !preventCloseRef.current && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [open, closeOnBackdropClick, preventClose]);

  const closedByValue = preventClose
    ? 'none'
    : closeOnBackdropClick
      ? 'any'
      : 'closerequest';

  return (
    <dialog
      ref={dialogRef}
      className={
        backdropVariant === 'dark'
          ? 'amex-native-dialog amex-native-dialog-dark'
          : 'amex-native-dialog'
      }
      aria-labelledby={open ? ariaLabelledBy : undefined}
      aria-label={open && !ariaLabelledBy ? ariaLabel : undefined}
      {...({ closedby: closedByValue } as Record<string, unknown>)}
      style={
        open
          ? {
              width: `min(${maxWidth}, calc(100vw - 24px))`,
              maxWidth: 'calc(100vw - 24px)',
              maxHeight: '90dvh',
              backgroundColor,
              borderRadius,
              border: 'none',
              padding,
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              ...panelStyle,
            }
          : undefined
      }
    >
      {open ? children : null}
    </dialog>
  );
}
