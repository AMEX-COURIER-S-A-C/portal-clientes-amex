'use client';

import React, { useEffect } from 'react';

interface GlobalErrorProps {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}

function getErrorDigest(error: unknown): string | null {
  if (error && typeof error === 'object' && 'digest' in error) {
    const digest = (error as { digest?: unknown }).digest;
    if (typeof digest === 'string' && digest.trim()) {
      return digest.trim();
    }
  }
  return null;
}

export default function GlobalErrorPage({ error, retry, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error('[AMEX Portal Global Error]', error);
  }, [error]);

  const digest = getErrorDigest(error);
  const handleRecover = () => {
    if (typeof retry === 'function') {
      retry();
    } else if (typeof reset === 'function') {
      reset();
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  return (
    <html lang="es">
      <head>
        <title>Error inesperado • AMEX Courier</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          backgroundColor: '#0b1329',
          color: '#f8fafc',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 16px',
          boxSizing: 'border-box',
        }}
      >
        <main
          style={{
            width: '100%',
            maxWidth: '480px',
            backgroundColor: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: '16px',
            overflow: 'hidden',
            boxShadow: '0 20px 45px rgba(0, 0, 0, 0.45)',
          }}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #c2410c 100%)',
              padding: '28px 24px',
              textAlign: 'center',
              borderBottom: '3px solid #ff5722',
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-amex-clean.png"
              alt="AMEX Courier"
              width={770}
              height={196}
              style={{ height: '36px', width: 'auto', margin: '0 auto 12px auto', display: 'block' }}
            />
            <h1 style={{ margin: '0 0 6px 0', fontSize: '20px', fontWeight: 800, color: '#ffffff' }}>
              No pudimos cargar el portal
            </h1>
            <p style={{ margin: 0, fontSize: '13px', color: '#cbd5e1' }}>
              Ocurrió un fallo inesperado al iniciar la aplicación. Intenta recargar la página.
            </p>
          </div>

          <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {digest && (
              <div
                style={{
                  backgroundColor: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: '10px',
                  padding: '10px 14px',
                  fontSize: '12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ color: '#94a3b8' }}>Código de referencia:</span>
                <code style={{ color: '#fbbf24', fontWeight: 700 }}>{digest}</code>
              </div>
            )}

            <button
              type="button"
              onClick={handleRecover}
              style={{
                width: '100%',
                height: '44px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#ff5722',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Reintentar ahora
            </button>

            <a
              href="/login"
              style={{
                width: '100%',
                height: '42px',
                borderRadius: '10px',
                border: '1px solid #334155',
                backgroundColor: '#1e293b',
                color: '#f8fafc',
                fontSize: '13px',
                fontWeight: 700,
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxSizing: 'border-box',
              }}
            >
              Ir a Iniciar Sesión
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
