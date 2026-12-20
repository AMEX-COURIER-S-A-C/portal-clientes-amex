import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Lock, Mail, MessageCircle, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Activación de Casillero • AMEX Courier',
  description:
    'El alta de cuentas en el Portal de Clientes de AMEX Courier es gestionada exclusivamente por administración para proteger tus paquetes y consignatarios.',
  robots: {
    index: false,
    follow: false,
  },
};

const WHATSAPP_ALTA_URL =
  'https://wa.me/51924811106?text=Hola%20AMEX%20Courier,%20deseo%20solicitar%20la%20activaci%C3%B3n%20de%20mi%20cuenta%20en%20el%20Portal%20de%20Clientes';

export default function RegistroCerradoPage() {
  return (
    <main className="min-h-dvh bg-[#0b1329] text-slate-100 flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900/95 border border-slate-800 shadow-2xl overflow-hidden">
        {/* Encabezado institucional */}
        <div
          className="px-6 py-7 text-center border-b-[3px] border-[#ff5722]"
          style={{
            background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #c2410c 100%)',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo-amex-clean.png"
            alt="AMEX Courier"
            width={770}
            height={196}
            className="h-10 w-auto mx-auto mb-3 object-contain"
          />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 border border-orange-400/40 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-orange-100">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Acceso Controlado • Seguridad AMEX
          </span>
          <h1 className="mt-3 text-xl sm:text-2xl font-extrabold tracking-tight text-white">
            Alta de Casillero por Invitación
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-200">
            El autorregistro público está deshabilitado para proteger la privacidad de tu inventario.
          </p>
        </div>

        {/* Contenido */}
        <div className="p-6 sm:p-7 space-y-5">
          <div className="rounded-xl bg-slate-800/70 border border-slate-700/80 p-4 flex items-start gap-3">
            <Lock
              className="w-5 h-5 text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-xs sm:text-sm text-slate-300 leading-relaxed space-y-1.5">
              <p className="font-semibold text-white">
                ¿Cómo obtengo acceso al Portal de Clientes?
              </p>
              <p>
                Nuestro equipo verifica tu titularidad, vincula tus consignatarios oficiales de
                Miami y te envía un enlace personal de activación a tu correo electrónico.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <Link
              href="/login"
              className="w-full h-11 rounded-xl bg-[#ff5722] hover:bg-[#ea580c] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-lg shadow-orange-950/30"
            >
              <span>Ya tengo cuenta — Iniciar Sesión</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>

            <a
              href={WHATSAPP_ALTA_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-11 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-emerald-300 text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>Solicitar activación por WhatsApp</span>
            </a>

            <a
              href="mailto:soporte@sistemaamexcourier.online?subject=Solicitud%20de%20acceso%20al%20Portal%20de%20Clientes"
              className="w-full h-10 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Mail className="w-4 h-4 text-slate-400" aria-hidden="true" />
              <span>soporte@sistemaamexcourier.online</span>
            </a>
          </div>
        </div>

        <footer className="px-6 py-3.5 bg-slate-950/60 border-t border-slate-800 text-center text-[11px] text-slate-400">
          AMEX Courier S.A.C. • RUC 20607649082 • Lima, Perú
        </footer>
      </div>
    </main>
  );
}
