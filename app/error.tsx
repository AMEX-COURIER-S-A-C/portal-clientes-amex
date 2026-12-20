'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, Home, MessageCircle, RefreshCw } from 'lucide-react';

interface ErrorPageProps {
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

export default function AppErrorPage({ error, retry, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error('[AMEX Portal Error Boundary]', error);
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
    <main className="min-h-dvh bg-[#0b1329] text-slate-100 flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900/95 border border-slate-800 shadow-2xl overflow-hidden">
        <div
          className="px-6 py-7 text-center border-b-[3px] border-[#ff5722]"
          style={{
            background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #991b1b 100%)',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo-amex-clean.png"
            alt="AMEX Courier"
            width={770}
            height={196}
            className="h-9 w-auto mx-auto mb-3 object-contain"
          />
          <div className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 border border-red-400/40 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-red-100">
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            Incidencia Temporal
          </div>
          <h1 className="mt-3 text-xl sm:text-2xl font-extrabold tracking-tight text-white">
            Ocurrió un problema inesperado
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-200">
            Tu información y tus paquetes siguen protegidos. Puedes reintentar ahora mismo.
          </p>
        </div>

        <div className="p-6 sm:p-7 space-y-5">
          {digest && (
            <div className="rounded-xl bg-slate-800/70 border border-slate-700/80 px-4 py-3 text-xs text-slate-300 flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-400">Código de referencia:</span>
              <code className="font-mono text-amber-300 font-bold">{digest}</code>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={handleRecover}
              className="w-full h-11 rounded-xl bg-[#ff5722] hover:bg-[#ea580c] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-lg shadow-orange-950/30"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Reintentar</span>
            </button>

            <Link
              href="/warehouse"
              className="w-full h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Ir a mi Casillero</span>
            </Link>

            <a
              href={`https://wa.me/51924811106?text=${encodeURIComponent(
                digest
                  ? `Hola AMEX Courier, ocurrió un error en el portal (Ref: ${digest}).`
                  : 'Hola AMEX Courier, ocurrió un error al cargar el Portal de Clientes.'
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-10 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>Reportar por WhatsApp Soporte</span>
            </a>
          </div>
        </div>

        <footer className="px-6 py-3.5 bg-slate-950/60 border-t border-slate-800 text-center text-[11px] text-slate-400">
          AMEX Courier S.A.C. • Portal de Clientes Oficial
        </footer>
      </div>
    </main>
  );
}
