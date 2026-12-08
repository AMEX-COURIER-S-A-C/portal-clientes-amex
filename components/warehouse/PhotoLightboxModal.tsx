'use client';

import React from 'react';
import { Camera, X, ExternalLink, User, Scale, Package, Hash } from 'lucide-react';
import NativeModalDialog from '@/components/ui/NativeModalDialog';
import { parseTibImageUrls } from '@/lib/portal/photo-urls';
import type { SelectedWarehousePhoto } from '@/lib/portal/types';

export interface PhotoLightboxModalProps {
  selectedPhoto: SelectedWarehousePhoto | null;
  openingPhotoIndex: number | null;
  photoOpenError: string | null;
  fallbackPhotoUrl: { url: string; label: string } | null;
  onClose: () => void;
  onOpenOriginalPhoto: (wr: string, photoIndex: number) => void;
}

export default function PhotoLightboxModal({
  selectedPhoto,
  openingPhotoIndex,
  photoOpenError,
  fallbackPhotoUrl,
  onClose,
  onOpenOriginalPhoto,
}: PhotoLightboxModalProps) {
  const photos = selectedPhoto ? parseTibImageUrls(selectedPhoto.url) : [];
  const rawWr = String(selectedPhoto?.wr || '').trim();
  const formattedPhotoWr = rawWr
    ? /^WR/i.test(rawWr)
      ? `#${rawWr.toUpperCase()}`
      : `#WR${rawWr.toUpperCase()}`
    : '#WR';
  const consignatarioLabel = selectedPhoto?.consignatario?.trim() || 'CLIENTE AMEX';
  const numericPeso =
    selectedPhoto?.pesoKg != null && Number.isFinite(Number(selectedPhoto.pesoKg))
      ? Number(selectedPhoto.pesoKg)
      : null;
  const pesoLabel = numericPeso != null ? `${numericPeso.toFixed(2)} kg` : '—';
  const tipoBultoLabel = (selectedPhoto?.tipoBulto?.trim() || 'CAJA').toUpperCase();
  const trackingLabel = selectedPhoto?.tracking?.trim() || '—';

  return (
    <NativeModalDialog
      open={Boolean(selectedPhoto)}
      onClose={onClose}
      ariaLabelledBy="photo-lightbox-title"
      maxWidth="720px"
      padding="16px"
      borderRadius="10px"
      backdropVariant="dark"
      panelStyle={{ overflowY: 'auto' }}
    >
      {selectedPhoto && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid #e5e7eb', marginBottom: '14px', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <div style={{ width: '32px', height: '32px', borderRadius: '6px', backgroundColor: '#fff3e0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Camera style={{ width: '18px', height: '18px', color: '#ff5722' }} aria-hidden="true" />
              </div>
              <div style={{ minWidth: 0 }}>
                <h3 id="photo-lightbox-title" style={{ fontSize: '15px', fontWeight: 800, color: '#111827', margin: 0 }}>
                  Foto de Recepción Miami — {formattedPhotoWr}
                </h3>
                <span style={{ fontSize: '11px', color: '#6b7280' }}>
                  Evidencia fotográfica registrada en bodega Miami
                  {photos.length > 1 ? ` (${photos.length} fotos)` : ''}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar visor de foto"
              className="amex-focus-ring"
              style={{ minWidth: '38px', minHeight: '38px', padding: '6px', borderRadius: '6px', border: 'none', backgroundColor: '#f3f4f6', color: '#6b7280', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
            >
              <X style={{ width: '18px', height: '18px' }} aria-hidden="true" />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '56vh', overflowY: 'auto' }}>
            {photos.map((imgUrl, photoIdx, arr) => (
              <div
                key={`${imgUrl}-${photoIdx}`}
                style={{ backgroundColor: '#0f172a', borderRadius: '8px', overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', border: '1px solid #e2e8f0' }}
              >
                {arr.length > 1 && (
                  <div style={{ width: '100%', padding: '6px 12px', backgroundColor: '#1e293b', color: '#cbd5e1', fontSize: '11.5px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>Foto {photoIdx + 1} de {arr.length}</span>
                    <button
                      type="button"
                      onClick={() => onOpenOriginalPhoto(selectedPhoto.wr, photoIdx)}
                      disabled={openingPhotoIndex !== null}
                      className="amex-focus-ring"
                      style={{
                        color: '#fb923c',
                        background: 'transparent',
                        border: 'none',
                        padding: '2px 4px',
                        minHeight: '24px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: openingPhotoIndex !== null ? 'wait' : 'pointer',
                        opacity: openingPhotoIndex !== null && openingPhotoIndex !== photoIdx ? 0.6 : 1,
                      }}
                    >
                      <span>{openingPhotoIndex === photoIdx ? 'Abriendo...' : 'Ver original'}</span>
                      <ExternalLink style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                    </button>
                  </div>
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imgUrl}
                  alt={`Paquete ${selectedPhoto.wr} - Foto ${photoIdx + 1}`}
                  loading={photoIdx > 0 ? 'lazy' : 'eager'}
                  decoding="async"
                  style={{ maxWidth: '100%', maxHeight: arr.length > 1 ? '46vh' : '54vh', objectFit: 'contain' }}
                />
              </div>
            ))}
          </div>

          <dl
            aria-label="Datos del paquete"
            className="grid grid-cols-2 sm:grid-cols-[minmax(0,1.7fr)_minmax(0,0.8fr)_minmax(0,0.85fr)_minmax(0,1.5fr)] gap-x-3 gap-y-2.5"
            style={{
              margin: '12px 0 0',
              padding: '10px 12px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              userSelect: 'text',
            }}
          >
            <div className="col-span-2 sm:col-span-1 min-w-0">
              <dt style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px', color: '#64748b', marginBottom: '2px' }}>
                <User style={{ width: '11px', height: '11px', color: '#ff5722', flexShrink: 0 }} aria-hidden="true" />
                <span>Consignatario</span>
              </dt>
              <dd style={{ margin: 0, fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3, overflowWrap: 'anywhere' }}>
                {consignatarioLabel}
              </dd>
            </div>

            <div className="min-w-0">
              <dt style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px', color: '#64748b', marginBottom: '2px' }}>
                <Scale style={{ width: '11px', height: '11px', color: '#ff5722', flexShrink: 0 }} aria-hidden="true" />
                <span>Peso</span>
              </dt>
              <dd style={{ margin: 0, fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3, whiteSpace: 'nowrap' }}>
                {pesoLabel}
              </dd>
            </div>

            <div className="min-w-0">
              <dt style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px', color: '#64748b', marginBottom: '2px' }}>
                <Package style={{ width: '11px', height: '11px', color: '#ff5722', flexShrink: 0 }} aria-hidden="true" />
                <span>Tipo de bulto</span>
              </dt>
              <dd style={{ margin: 0, fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3, textTransform: 'uppercase' }}>
                {tipoBultoLabel}
              </dd>
            </div>

            <div className="col-span-2 sm:col-span-1 min-w-0">
              <dt style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px', color: '#64748b', marginBottom: '2px' }}>
                <Hash style={{ width: '11px', height: '11px', color: '#ff5722', flexShrink: 0 }} aria-hidden="true" />
                <span>Tracking</span>
              </dt>
              <dd style={{ margin: 0, fontSize: '12px', fontWeight: 700, color: '#0f172a', fontFamily: 'var(--font-mono), monospace', lineHeight: 1.3, wordBreak: 'break-all' }}>
                {trackingLabel}
              </dd>
            </div>
          </dl>

          {(photoOpenError || fallbackPhotoUrl) && (
            <div
              role="alert"
              style={{ marginTop: '12px', padding: '10px 12px', borderRadius: '6px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '12px', fontWeight: 600, display: 'flex', flexDirection: 'column', gap: '8px' }}
            >
              {photoOpenError && <span>{photoOpenError}</span>}
              {fallbackPhotoUrl && (
                <a
                  href={fallbackPhotoUrl.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="amex-focus-ring"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    alignSelf: 'flex-start',
                    padding: '8px 14px',
                    minHeight: '40px',
                    borderRadius: '6px',
                    backgroundColor: '#ff5722',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '12.5px',
                    textDecoration: 'none',
                  }}
                >
                  <span>{fallbackPhotoUrl.label}</span>
                  <ExternalLink style={{ width: '14px', height: '14px' }} aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          <div style={{ marginTop: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <span style={{ fontSize: '12px', color: '#6b7280' }}>
              Presiona <kbd style={{ padding: '2px 6px', background: '#e2e8f0', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>ESC</kbd> o haz clic afuera para cerrar
            </span>
            <button
              type="button"
              onClick={() => onOpenOriginalPhoto(selectedPhoto.wr, 0)}
              disabled={openingPhotoIndex !== null}
              className="amex-focus-ring"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minHeight: '42px', padding: '8px 16px', backgroundColor: '#ff5722', color: '#ffffff', fontWeight: 700, borderRadius: '6px', border: 'none', fontSize: '12.5px', cursor: openingPhotoIndex !== null ? 'wait' : 'pointer', opacity: openingPhotoIndex !== null ? 0.8 : 1, boxShadow: '0 2px 6px rgba(255,87,34,0.3)' }}
            >
              <span>{openingPhotoIndex === 0 ? 'Abriendo...' : 'Ver tamaño original'}</span>
              <ExternalLink style={{ width: '14px', height: '14px' }} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </NativeModalDialog>
  );
}
