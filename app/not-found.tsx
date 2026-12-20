import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Compass, LogIn, Package } from 'lucide-react';

export const metadata: Metadata = {
  title: '404 • Página no encontrada — AMEX Courier',
  description: 'La ruta solicitada no existe en el Portal de Clientes de AMEX Courier.',
};

export default function NotFoundPage() {
  return (
    <main className="min-h-dvh bg-[#0b1329] text-slate-100 flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900/95 border border-slate-800 shadow-2xl overflow-hidden">
        <div
          className="px-6 py-7 text-center border-b-[3px] border-[#ff5722]"
          style={{
            background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #ea580c 100%)',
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
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-orange-100">
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            Error 404 • Ruta no encontrada
          </span>
          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Esta página no existe
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-200">
            El enlace que abriste puede estar desactualizado o haberse escrito incorrectamente.
          </p>
        </div>

        <div className="p-6 sm:p-7 space-y-4">
          <div className="flex flex-col gap-3">
            <Link
              href="/warehouse"
              className="w-full h-11 rounded-xl bg-[#ff5722] hover:bg-[#ea580c] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-lg shadow-orange-950/30"
            >
              <Package className="w-4 h-4" aria-hidden="true" />
              <span>Ir a mi Casillero (Warehouse)</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>

            <Link
              href="/login"
              className="w-full h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Iniciar Sesión</span>
            </Link>
          </div>
        </div>

        <footer className="px-6 py-3.5 bg-slate-950/60 border-t border-slate-800 text-center text-[11px] text-slate-400">
          AMEX Courier S.A.C. • RUC 20607649082 • Lima, Perú
        </footer>
      </div>
    </main>
  );
}
