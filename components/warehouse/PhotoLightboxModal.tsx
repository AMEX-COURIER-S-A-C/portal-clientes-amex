'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  X,
  ExternalLink,
  User,
  Scale,
  Package,
  Hash,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Loader2,
  ImageOff,
  RotateCw,
} from 'lucide-react';
import NativeModalDialog from '@/components/ui/NativeModalDialog';
import { getPreferredInitialPhotoIndex, parseTibImageUrls } from '@/lib/portal/photo-urls';
import type { SelectedWarehousePhoto } from '@/lib/portal/types';

export interface PhotoLightboxModalProps {
  selectedPhoto: SelectedWarehousePhoto | null;
  openingPhotoIndex: number | null;
  photoOpenError: string | null;
  fallbackPhotoUrl: { url: string; label: string } | null;
  onClose: () => void;
  onOpenOriginalPhoto: (wr: string, photoIndex: number) => void;
}

type ImageLoadStatus = 'loading' | 'loaded' | 'error';

interface PhotoLightboxContentProps {
  selectedPhoto: SelectedWarehousePhoto;
  photos: string[];
  openingPhotoIndex: number | null;
  photoOpenError: string | null;
  fallbackPhotoUrl: { url: string; label: string } | null;
  isZoomed: boolean;
  onToggleZoom: () => void;
  onClose: () => void;
  onOpenOriginalPhoto: (wr: string, photoIndex: number) => void;
}

function decodeImageElement(img: HTMLImageElement): Promise<void> {
  if (typeof img.decode === 'function') {
    return img.decode().catch(() => {
      // Algunos navegadores rechazan decode() pese a que onLoad ya completó.
    });
  }
  return Promise.resolve();
}

function withRetryParam(url: string, retry: number): string {
  if (retry <= 0) return url;
  return `${url}${url.includes('?') ? '&' : '?'}retry=${retry}`;
}

function PhotoLightboxContent({
  selectedPhoto,
  photos,
  openingPhotoIndex,
  photoOpenError,
  fallbackPhotoUrl,
  isZoomed,
  onToggleZoom,
  onClose,
  onOpenOriginalPhoto,
}: PhotoLightboxContentProps) {
  const initialIndex = getPreferredInitialPhotoIndex(photos);
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [thumbnailsUnlocked, setThumbnailsUnlocked] = useState(photos.length <= 1);
  const [stageStatusByKey, setStageStatusByKey] = useState<Record<string, ImageLoadStatus>>({});
  const [thumbStatusByKey, setThumbStatusByKey] = useState<Record<string, ImageLoadStatus>>({});
  const [retryCounts, setRetryCounts] = useState<Record<number, number>>({});

  const thumbnailRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const startedDecodeKeysRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const safeIndex = photos.length > 0 ? Math.min(activeIndex, photos.length - 1) : 0;
  const rawActiveUrl = photos[safeIndex] ?? null;
  const hasMultiple = photos.length > 1;
  const activeRetry = retryCounts[safeIndex] ?? 0;
  const activeUrl = rawActiveUrl ? withRetryParam(rawActiveUrl, activeRetry) : null;
  const activeStageKey = `${safeIndex}:${activeRetry}`;
  const activeStageStatus: ImageLoadStatus = activeUrl
    ? (stageStatusByKey[activeStageKey] ?? 'loading')
    : 'error';

  // Fallback de seguridad: si la foto 1 tarda más de 600ms, desbloquear miniaturas igual.
  useEffect(() => {
    if (thumbnailsUnlocked || photos.length <= 1) return;
    const timer = window.setTimeout(() => {
      setThumbnailsUnlocked(true);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [thumbnailsUnlocked, photos.length]);

  const markStageResult = useCallback(
    (key: string, idx: number, status: 'loaded' | 'error') => {
      if (!isMountedRef.current) return;
      setStageStatusByKey((prev) => (prev[key] === status ? prev : { ...prev, [key]: status }));
      if (idx === initialIndex) {
        setThumbnailsUnlocked(true);
      }
    },
    [initialIndex],
  );

  const markThumbResult = useCallback((key: string, status: 'loaded' | 'error') => {
    if (!isMountedRef.current) return;
    setThumbStatusByKey((prev) => (prev[key] === status ? prev : { ...prev, [key]: status }));
  }, []);

  const handleStageImageLoad = useCallback(
    (img: HTMLImageElement, key: string, idx: number) => {
      const token = `stage:${key}`;
      if (startedDecodeKeysRef.current.has(token)) return;
      startedDecodeKeysRef.current.add(token);
      void decodeImageElement(img).then(() => {
        markStageResult(key, idx, 'loaded');
      });
    },
    [markStageResult],
  );

  const handleThumbImageLoad = useCallback(
    (img: HTMLImageElement, key: string) => {
      const token = `thumb:${key}`;
      if (startedDecodeKeysRef.current.has(token)) return;
      startedDecodeKeysRef.current.add(token);
      void decodeImageElement(img).then(() => {
        markThumbResult(key, 'loaded');
      });
    },
    [markThumbResult],
  );

  const handleRetryActivePhoto = useCallback(() => {
    setRetryCounts((prev) => ({
      ...prev,
      [safeIndex]: (prev[safeIndex] ?? 0) + 1,
    }));
  }, [safeIndex]);

  const goPrev = useCallback(() => {
    if (photos.length <= 1) return;
    setThumbnailsUnlocked(true);
    setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
  }, [photos.length]);

  const goNext = useCallback(() => {
    if (photos.length <= 1) return;
    setThumbnailsUnlocked(true);
    setActiveIndex((prev) => (prev + 1) % photos.length);
  }, [photos.length]);

  const selectThumbnail = useCallback((idx: number) => {
    setThumbnailsUnlocked(true);
    setActiveIndex(idx);
  }, []);

  useEffect(() => {
    if (!hasMultiple) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasMultiple, goPrev, goNext]);

  useEffect(() => {
    if (!hasMultiple) return;
    const btn = thumbnailRefs.current[safeIndex];
    if (!btn) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    btn.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  }, [safeIndex, hasMultiple]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!hasMultiple || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || !hasMultiple || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) goPrev();
      else goNext();
    }
  };

  let loadedCount = 0;
  let errorCount = 0;
  let settledCount = 0;
  for (let idx = 0; idx < photos.length; idx++) {
    const retry = retryCounts[idx] ?? 0;
    const key = `${idx}:${retry}`;
    const thumbSt = thumbStatusByKey[key];
    const stageSt = stageStatusByKey[key];
    if (thumbSt === 'loaded' || stageSt === 'loaded') {
      loadedCount++;
      settledCount++;
    } else if (thumbSt === 'error' || stageSt === 'error') {
      errorCount++;
      settledCount++;
    }
  }
  const isReadyInThumb = thumbStatusByKey[activeStageKey] === 'loaded';
  const showStageLoading = Boolean(activeUrl) && activeStageStatus === 'loading' && !isReadyInThumb;

  const rawWr = String(selectedPhoto.wr || '').trim();
  const formattedPhotoWr = rawWr
    ? /^WR/i.test(rawWr)
      ? `#${rawWr.toUpperCase()}`
      : `#WR${rawWr.toUpperCase()}`
    : '#WR';
  const consignatarioLabel = selectedPhoto.consignatario?.trim() || 'CLIENTE AMEX';
  const numericPeso =
    selectedPhoto.pesoKg != null && Number.isFinite(Number(selectedPhoto.pesoKg))
      ? Number(selectedPhoto.pesoKg)
      : null;
  const pesoLabel = numericPeso != null ? `${numericPeso.toFixed(2)} kg` : '—';
  const tipoBultoLabel = (selectedPhoto.tipoBulto?.trim() || 'CAJA').toUpperCase();
  const trackingLabel = selectedPhoto.tracking?.trim() || '—';
  const isOpeningCurrent = openingPhotoIndex === safeIndex;

  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingBottom: '12px',
          borderBottom: '1px solid #e5e7eb',
          marginBottom: '14px',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '6px',
              backgroundColor: '#fff3e0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Camera style={{ width: '18px', height: '18px', color: '#ff5722' }} aria-hidden="true" />
          </div>
          <div style={{ minWidth: 0 }}>
            <h3
              id="photo-lightbox-title"
              style={{ fontSize: '15px', fontWeight: 800, color: '#111827', margin: 0 }}
            >
              Foto de Recepción Miami — {formattedPhotoWr}
            </h3>
            <span style={{ fontSize: '11px', color: '#6b7280' }}>
              Evidencia fotográfica registrada en bodega Miami
              {hasMultiple ? ` (${photos.length} fotos)` : ''}
              {hasMultiple && settledCount < photos.length ? ` · ${loadedCount}/${photos.length} listas` : ''}
              {hasMultiple && settledCount === photos.length && errorCount > 0
                ? ` · ${loadedCount}/${photos.length} cargadas (${errorCount} con error)`
                : ''}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar visor de foto"
          className="amex-focus-ring"
          style={{
            minWidth: '38px',
            minHeight: '38px',
            padding: '6px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: '#f3f4f6',
            color: '#6b7280',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <X style={{ width: '18px', height: '18px' }} aria-hidden="true" />
        </button>
      </div>

      {/* Escenario principal de foto: oculto detrás de shimmer hasta decodificar por completo */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{
          position: 'relative',
          backgroundColor: '#0f172a',
          borderRadius: '8px',
          border: '1px solid #cbd5e1',
          overflow: 'hidden',
          height: isZoomed ? 'clamp(300px, 66dvh, 640px)' : 'clamp(220px, 44dvh, 410px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '8px',
        }}
      >
        {showStageLoading && (
          <div
            aria-hidden="true"
            className="amex-skeleton amex-skeleton-dark"
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 0,
              pointerEvents: 'none',
            }}
          />
        )}

        {showStageLoading && (
          <div
            role="status"
            aria-live="polite"
            style={{
              position: 'absolute',
              zIndex: 2,
              display: 'inline-flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 16px',
              borderRadius: '10px',
              backgroundColor: 'rgba(15, 23, 42, 0.86)',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              color: '#f8fafc',
              pointerEvents: 'none',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <Loader2
                style={{
                  width: '16px',
                  height: '16px',
                  color: '#fb923c',
                  animation: 'spin 0.9s linear infinite',
                }}
                aria-hidden="true"
              />
              <span style={{ fontSize: '12.5px', fontWeight: 700 }}>
                {hasMultiple
                  ? `Cargando foto ${safeIndex + 1} de ${photos.length}...`
                  : 'Cargando foto...'}
              </span>
            </div>
            {hasMultiple && (
              <span style={{ fontSize: '11px', color: '#cbd5e1', fontWeight: 600 }}>
                {loadedCount} de {photos.length} listas
              </span>
            )}
          </div>
        )}

        {activeUrl ? (
          activeStageStatus === 'error' ? (
            <div
              role="alert"
              style={{
                zIndex: 2,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px',
                padding: '16px',
                textAlign: 'center',
                color: '#cbd5e1',
              }}
            >
              <ImageOff style={{ width: '28px', height: '28px', color: '#94a3b8' }} aria-hidden="true" />
              <span style={{ fontSize: '13px', fontWeight: 600 }}>
                No se pudo cargar esta imagen.
              </span>
              <button
                type="button"
                onClick={handleRetryActivePhoto}
                className="amex-focus-ring"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  minHeight: '38px',
                  padding: '6px 14px',
                  borderRadius: '6px',
                  border: '1px solid rgba(255, 255, 255, 0.22)',
                  backgroundColor: '#1e293b',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <RotateCw style={{ width: '14px', height: '14px', color: '#fb923c' }} aria-hidden="true" />
                <span>Reintentar</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onToggleZoom}
              disabled={activeStageStatus !== 'loaded'}
              aria-label={isZoomed ? 'Reducir vista de foto' : 'Ampliar foto dentro del visor'}
              aria-pressed={isZoomed}
              className="amex-focus-ring"
              style={{
                width: '100%',
                height: '100%',
                padding: 0,
                margin: 0,
                border: 'none',
                background: 'transparent',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor:
                  activeStageStatus !== 'loaded'
                    ? 'wait'
                    : isZoomed
                      ? 'zoom-out'
                      : 'zoom-in',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={activeStageKey}
                ref={(el) => {
                  if (el && el.complete && el.naturalWidth > 0 && activeStageStatus === 'loading') {
                    handleStageImageLoad(el, activeStageKey, safeIndex);
                  }
                }}
                src={activeUrl}
                alt={`Paquete ${selectedPhoto.wr} - Foto ${safeIndex + 1}${hasMultiple ? ` de ${photos.length}` : ''}`}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                onLoad={(e) => handleStageImageLoad(e.currentTarget, activeStageKey, safeIndex)}
                onError={() => markStageResult(activeStageKey, safeIndex, 'error')}
                className="amex-photo-fade"
                style={{
                  maxWidth: '100%',
                  maxHeight: '100%',
                  width: 'auto',
                  height: 'auto',
                  objectFit: 'contain',
                  display: 'block',
                  opacity: activeStageStatus === 'loaded' ? 1 : 0,
                }}
              />
            </button>
          )
        ) : (
          <span style={{ color: '#cbd5e1', fontSize: '13px', fontWeight: 600 }}>
            No hay imágenes válidas disponibles para este WR.
          </span>
        )}

        {hasMultiple && (
          <div
            aria-live="polite"
            style={{
              position: 'absolute',
              top: '10px',
              left: '10px',
              zIndex: 3,
              padding: '4px 10px',
              borderRadius: '9999px',
              backgroundColor: 'rgba(15, 23, 42, 0.78)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              color: '#f8fafc',
              fontSize: '11.5px',
              fontWeight: 700,
              pointerEvents: 'none',
            }}
          >
            Foto {safeIndex + 1} de {photos.length}
          </div>
        )}

        {activeUrl && activeStageStatus === 'loaded' && (
          <button
            type="button"
            onClick={onToggleZoom}
            aria-label={isZoomed ? 'Reducir foto' : 'Ampliar foto'}
            aria-pressed={isZoomed}
            title={isZoomed ? 'Reducir foto' : 'Ampliar foto'}
            className="amex-focus-ring"
            style={{
              position: 'absolute',
              top: '10px',
              right: '10px',
              zIndex: 3,
              minWidth: '36px',
              minHeight: '36px',
              padding: '0 10px',
              borderRadius: '6px',
              backgroundColor: 'rgba(15, 23, 42, 0.78)',
              border: '1px solid rgba(255, 255, 255, 0.22)',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '11.5px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {isZoomed ? (
              <>
                <ZoomOut style={{ width: '15px', height: '15px' }} aria-hidden="true" />
                <span>Reducir</span>
              </>
            ) : (
              <>
                <ZoomIn style={{ width: '15px', height: '15px' }} aria-hidden="true" />
                <span>Ampliar</span>
              </>
            )}
          </button>
        )}

        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Foto anterior"
              title="Foto anterior (←)"
              className="amex-focus-ring"
              style={{
                position: 'absolute',
                left: '10px',
                top: '50%',
                transform: 'translateY(-50%)',
                zIndex: 3,
                width: '40px',
                height: '40px',
                borderRadius: '9999px',
                backgroundColor: 'rgba(15, 23, 42, 0.76)',
                border: '1px solid rgba(255, 255, 255, 0.24)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)',
              }}
            >
              <ChevronLeft style={{ width: '22px', height: '22px' }} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={goNext}
              aria-label="Siguiente foto"
              title="Siguiente foto (→)"
              className="amex-focus-ring"
              style={{
                position: 'absolute',
                right: '10px',
                top: '50%',
                transform: 'translateY(-50%)',
                zIndex: 3,
                width: '40px',
                height: '40px',
                borderRadius: '9999px',
                backgroundColor: 'rgba(15, 23, 42, 0.76)',
                border: '1px solid rgba(255, 255, 255, 0.24)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)',
              }}
            >
              <ChevronRight style={{ width: '22px', height: '22px' }} aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {/* Tira de miniaturas: shimmer hasta decode completo para evitar pintado por partes */}
      {hasMultiple && (
        <div
          role="region"
          aria-label="Miniaturas de fotos del paquete"
          style={{
            marginTop: '10px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            overflowX: 'auto',
            padding: '4px 2px',
          }}
        >
          {photos.map((imgUrl, idx) => {
            const isActive = idx === safeIndex;
            const retry = retryCounts[idx] ?? 0;
            const thumbKey = `${idx}:${retry}`;
            const shouldLoadThumb = thumbnailsUnlocked || idx === safeIndex;
            const thumbStatus: ImageLoadStatus =
              thumbStatusByKey[thumbKey] ??
              stageStatusByKey[thumbKey] ??
              'loading';

            return (
              <button
                key={`${imgUrl}-${idx}`}
                ref={(el) => {
                  thumbnailRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => selectThumbnail(idx)}
                aria-label={`Ver foto ${idx + 1} de ${photos.length}`}
                aria-current={isActive ? 'true' : undefined}
                className="amex-focus-ring"
                style={{
                  position: 'relative',
                  flexShrink: 0,
                  width: '76px',
                  height: '56px',
                  padding: '2px',
                  borderRadius: '6px',
                  backgroundColor: '#0f172a',
                  border: isActive ? '2px solid #ff5722' : '1px solid #cbd5e1',
                  boxShadow: isActive ? '0 0 0 2px rgba(255, 87, 34, 0.22)' : 'none',
                  opacity: isActive ? 1 : 0.85,
                  overflow: 'hidden',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {thumbStatus === 'loading' && (
                  <span
                    aria-hidden="true"
                    className="amex-skeleton amex-skeleton-dark"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 0,
                      pointerEvents: 'none',
                    }}
                  />
                )}

                {thumbStatus === 'error' ? (
                  <ImageOff
                    style={{ width: '16px', height: '16px', color: '#94a3b8' }}
                    aria-hidden="true"
                  />
                ) : shouldLoadThumb ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    key={thumbKey}
                    ref={(el) => {
                      if (el && el.complete && el.naturalWidth > 0 && thumbStatus === 'loading') {
                        handleThumbImageLoad(el, thumbKey);
                      }
                    }}
                    src={withRetryParam(imgUrl, retry)}
                    alt={`Miniatura ${idx + 1}`}
                    loading="eager"
                    fetchPriority={idx === safeIndex ? 'high' : 'low'}
                    decoding="async"
                    onLoad={(e) => handleThumbImageLoad(e.currentTarget, thumbKey)}
                    onError={() => markThumbResult(thumbKey, 'error')}
                    className="amex-photo-fade"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                      display: 'block',
                      opacity: thumbStatus === 'loaded' ? 1 : 0,
                    }}
                  />
                ) : null}

                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    bottom: '2px',
                    right: '3px',
                    zIndex: 2,
                    padding: '1px 4px',
                    borderRadius: '4px',
                    backgroundColor: isActive ? '#ff5722' : 'rgba(15, 23, 42, 0.82)',
                    color: '#ffffff',
                    fontSize: '9.5px',
                    fontWeight: 700,
                    lineHeight: 1.1,
                  }}
                >
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {!isZoomed && (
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
            <dt
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '10px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                color: '#64748b',
                marginBottom: '2px',
              }}
            >
              <User style={{ width: '11px', height: '11px', color: '#ff5722', flexShrink: 0 }} aria-hidden="true" />
              <span>Consignatario</span>
            </dt>
            <dd style={{ margin: 0, fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3, overflowWrap: 'anywhere' }}>
              {consignatarioLabel}
            </dd>
          </div>

          <div className="min-w-0">
            <dt
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '10px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                color: '#64748b',
                marginBottom: '2px',
              }}
            >
              <Scale style={{ width: '11px', height: '11px', color: '#ff5722', flexShrink: 0 }} aria-hidden="true" />
              <span>Peso</span>
            </dt>
            <dd style={{ margin: 0, fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3, whiteSpace: 'nowrap' }}>
              {pesoLabel}
            </dd>
          </div>

          <div className="min-w-0">
            <dt
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '10px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                color: '#64748b',
                marginBottom: '2px',
              }}
            >
              <Package style={{ width: '11px', height: '11px', color: '#ff5722', flexShrink: 0 }} aria-hidden="true" />
              <span>Tipo de bulto</span>
            </dt>
            <dd style={{ margin: 0, fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3, textTransform: 'uppercase' }}>
              {tipoBultoLabel}
            </dd>
          </div>

          <div className="col-span-2 sm:col-span-1 min-w-0">
            <dt
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '10px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                color: '#64748b',
                marginBottom: '2px',
              }}
            >
              <Hash style={{ width: '11px', height: '11px', color: '#ff5722', flexShrink: 0 }} aria-hidden="true" />
              <span>Tracking</span>
            </dt>
            <dd style={{ margin: 0, fontSize: '12px', fontWeight: 700, color: '#0f172a', fontFamily: 'var(--font-mono), monospace', lineHeight: 1.3, wordBreak: 'break-all' }}>
              {trackingLabel}
            </dd>
          </div>
        </dl>
      )}

      {(photoOpenError || fallbackPhotoUrl) && (
        <div
          role="alert"
          style={{
            marginTop: '12px',
            padding: '10px 12px',
            borderRadius: '6px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            fontSize: '12px',
            fontWeight: 600,
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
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

      <div
        style={{
          marginTop: '14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <span style={{ fontSize: '12px', color: '#6b7280' }}>
          Presiona <kbd style={{ padding: '2px 6px', background: '#e2e8f0', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>ESC</kbd> o haz clic afuera para cerrar
          {hasMultiple ? ' · ← / → para cambiar foto' : ''}
        </span>
        <button
          type="button"
          onClick={() => onOpenOriginalPhoto(selectedPhoto.wr, safeIndex)}
          disabled={openingPhotoIndex !== null || !activeUrl}
          className="amex-focus-ring"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            minHeight: '42px',
            padding: '8px 16px',
            backgroundColor: '#ff5722',
            color: '#ffffff',
            fontWeight: 700,
            borderRadius: '6px',
            border: 'none',
            fontSize: '12.5px',
            cursor: openingPhotoIndex !== null ? 'wait' : !activeUrl ? 'not-allowed' : 'pointer',
            opacity: openingPhotoIndex !== null || !activeUrl ? 0.75 : 1,
            boxShadow: '0 2px 6px rgba(255,87,34,0.3)',
          }}
        >
          <span>{isOpeningCurrent ? 'Abriendo...' : 'Ver tamaño original'}</span>
          <ExternalLink style={{ width: '14px', height: '14px' }} aria-hidden="true" />
        </button>
      </div>
    </>
  );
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
  const [zoomedForKey, setZoomedForKey] = useState<string | null>(null);
  const photoKey = selectedPhoto ? `${selectedPhoto.wr}::${selectedPhoto.url}` : null;
  const isZoomed = Boolean(photoKey && zoomedForKey === photoKey);

  const handleClose = useCallback(() => {
    setZoomedForKey(null);
    onClose();
  }, [onClose]);

  const handleToggleZoom = useCallback(() => {
    if (!photoKey) return;
    setZoomedForKey((prev) => (prev === photoKey ? null : photoKey));
  }, [photoKey]);

  return (
    <NativeModalDialog
      open={Boolean(selectedPhoto)}
      onClose={handleClose}
      ariaLabelledBy="photo-lightbox-title"
      maxWidth={isZoomed ? '1120px' : '780px'}
      padding="16px"
      borderRadius="10px"
      backdropVariant="dark"
      panelStyle={{ overflowY: 'auto' }}
    >
      {selectedPhoto && photoKey && (
        <PhotoLightboxContent
          key={photoKey}
          selectedPhoto={selectedPhoto}
          photos={photos}
          openingPhotoIndex={openingPhotoIndex}
          photoOpenError={photoOpenError}
          fallbackPhotoUrl={fallbackPhotoUrl}
          isZoomed={isZoomed}
          onToggleZoom={handleToggleZoom}
          onClose={handleClose}
          onOpenOriginalPhoto={onOpenOriginalPhoto}
        />
      )}
    </NativeModalDialog>
  );
}
