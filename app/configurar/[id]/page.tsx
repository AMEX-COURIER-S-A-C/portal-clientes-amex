'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabasePortal } from '@/lib/supabase/portal-client';
import { authFetch } from '@/lib/portal/authFetch';
import { isSuperadminEmail } from '@/lib/portal/superadmin';
import { cleanExactString } from '@/lib/portal/keywords';
import { isImeComposingEvent } from '@/lib/portal/keyboard';
import { BLOCKED_GROUP_KEYWORDS } from '@/lib/portal/matching';
import {
  DEFAULT_CLIENT_EMAIL_NOTIF_PREFS,
  DEFAULT_NIGHTLY_DIGEST_CONFIG,
  formatPeruTimeLabel,
} from '@/lib/portal/emailNotifications';
import { ConfigurarClientePageSkeleton } from '@/components/ui/PortalSkeletons';
import { useIsScrolled } from '@/components/portal/useIsScrolled';
import { ToastBanner, useToastNotice } from '@/components/ui/ToastBanner';
import MatchingPreviewBox from '@/components/admin/MatchingPreviewBox';
import {
  ArrowLeft,
  Settings,
  Tag,
  CheckCircle2,
  AlertCircle,
  Package,
  Plus,
  Trash2,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  User,
  Users,
  ChevronDown,
  X,
  Mail,
  Phone,
  FileText,
  Lock,
  KeyRound,
  Ban,
} from 'lucide-react';

export default function ConfigurarClientePage() {
  const params = useParams();
  const router = useRouter();
  const clientId = params?.id as string;

  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  // Datos del cliente a editar
  const [client, setClient] = useState<any | null>(null);
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [email, setEmail] = useState('');
  const [activo, setActivo] = useState(true);
  const [accesoRotulos, setAccesoRotulos] = useState(false);
  const [notifEmailRecibido, setNotifEmailRecibido] = useState<boolean>(
    DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_recibido
  );
  const [notifEmailEnviado, setNotifEmailEnviado] = useState<boolean>(
    DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_enviado
  );
  const [notifEmailEntregado, setNotifEmailEntregado] = useState<boolean>(
    DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_entregado
  );
  const [nightlyDigestLabel, setNightlyDigestLabel] = useState<string>(
    formatPeruTimeLabel(
      DEFAULT_NIGHTLY_DIGEST_CONFIG.hora_resumen_nocturno_pe,
      DEFAULT_NIGHTLY_DIGEST_CONFIG.minuto_resumen_nocturno_pe
    )
  );
  const [keywords, setKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState('');
  const [groupKeywords, setGroupKeywords] = useState<string[]>([]);
  const [groupKeywordInput, setGroupKeywordInput] = useState('');
  const [groupKeywordHint, setGroupKeywordHint] = useState<string | null>(null);
  const [paquetesVinculados, setPaquetesVinculados] = useState(0);
  const [assignedConsignees, setAssignedConsignees] = useState<
    Record<string, { email: string; nombre_completo: string }>
  >({});

  // Estados de carga y guardado
  const [isLoadingClient, setIsLoadingClient] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadErrorMessage, setLoadErrorMessage] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const { toast, showToast, clearToast } = useToastNotice();
  const isScrolled = useIsScrolled();

  const handleResendActivation = async () => {
    if (!email || isResending) return;
    setIsResending(true);
    try {
      const res = await authFetch('/api/restablecer-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al enviar enlace');
      showToast('success', data.message || `Enlace enviado exitosamente a ${email}`);
    } catch (err: any) {
      showToast('error', err.message || 'Error al reenviar enlace');
    } finally {
      setIsResending(false);
    }
  };

  // Selector Desplegable Inteligente de Consignatarios TIB (3,360)
  const [tibQuery, setTibQuery] = useState('');
  const [tibResults, setTibResults] = useState<any[]>([]);
  const [tibTotal, setTibTotal] = useState(0);
  const [isSearchingTib, setIsSearchingTib] = useState(false);
  const [isTibDropdownOpen, setIsTibDropdownOpen] = useState(false);
  const tibSearchRef = useRef<HTMLDivElement>(null);
  const tibInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (tibSearchRef.current && !tibSearchRef.current.contains(event.target as Node)) {
        setIsTibDropdownOpen(false);
        setTibQuery('');
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Cargar opciones del Catálogo Oficial TIB (3,360) al abrir el desplegable o filtrar internamente
  useEffect(() => {
    if (!isTibDropdownOpen) return;
    let cancelled = false;
    setIsSearchingTib(true);

    const timer = setTimeout(async () => {
      try {
        const res = await authFetch(
          `/api/listado-amex?search=${encodeURIComponent(tibQuery.trim())}&limit=40`
        );
        const data = await res.json();
        if (!cancelled && res.ok) {
          setTibResults(data.clientes || []);
          setTibTotal(data.total || 0);
        }
      } catch (err) {
        console.error('Error buscando en catálogo TIB:', err);
        if (!cancelled) setTibResults([]);
      } finally {
        if (!cancelled) setIsSearchingTib(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isTibDropdownOpen, tibQuery]);

  // 1. Verificar autenticación de Superadmin
  useEffect(() => {
    async function checkAuth() {
      const { data: { session } } = await supabasePortal.auth.getSession();
      if (!session) {
        router.push('/login');
        return;
      }
      if (!isSuperadminEmail(session.user.email)) {
        router.push('/');
        return;
      }
      setCurrentUser(session.user);
      setIsLoadingAuth(false);
    }
    checkAuth();
  }, [router]);

  // 2. Cargar datos del cliente
  const loadClientData = useCallback(async () => {
    if (!clientId) return;
    setIsLoadingClient(true);
    setLoadErrorMessage(null);
    try {
      const res = await authFetch(`/api/actualizar-usuario?id=${encodeURIComponent(clientId)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo cargar la información del cliente');

      const c = data.client;
      setClient(c);
      setNombreCompleto(c.nombre_completo || '');
      setEmail(c.email || '');
      setActivo(c.activo !== false);
      setAccesoRotulos(c.acceso_rotulos === true);
      setNotifEmailRecibido(c.notif_email_recibido !== false);
      setNotifEmailEnviado(c.notif_email_enviado === true);
      setNotifEmailEntregado(c.notif_email_entregado === true);
      setKeywords(Array.isArray(c.alias_palabras_clave) ? c.alias_palabras_clave : []);

      authFetch('/api/configuracion-notificaciones')
        .then((r) => (r.ok ? r.json() : null))
        .then((cfgJson) => {
          if (cfgJson?.config && typeof cfgJson.config.hora_resumen_nocturno_pe === 'number') {
            setNightlyDigestLabel(
              formatPeruTimeLabel(
                cfgJson.config.hora_resumen_nocturno_pe,
                cfgJson.config.minuto_resumen_nocturno_pe === 30 ? 30 : 0
              )
            );
          }
        })
        .catch(() => {});
      setGroupKeywords(Array.isArray(c.palabras_clave_grupo) ? c.palabras_clave_grupo : []);
      setPaquetesVinculados(data.paquetes_vinculados || 0);
      setAssignedConsignees(
        data.assigned_consignees && typeof data.assigned_consignees === 'object'
          ? data.assigned_consignees
          : {}
      );
    } catch (err: any) {
      setLoadErrorMessage(err.message || 'Error al cargar el cliente');
    } finally {
      setIsLoadingClient(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (!isLoadingAuth && clientId) {
      loadClientData();
    }
  }, [isLoadingAuth, clientId, loadClientData]);

  // 3. Buscador de Consignatarios TIB (3,360) - Ejecución exclusiva con Enter
  const searchTib = useCallback(async (q: string) => {
    const trimmed = (q || '').trim();
    if (!trimmed || trimmed.length < 2) {
      setTibResults([]);
      setIsTibDropdownOpen(false);
      return;
    }
    setIsSearchingTib(true);
    setIsTibDropdownOpen(true);
    try {
      const res = await authFetch(`/api/listado-amex?search=${encodeURIComponent(trimmed)}&limit=50`);
      const data = await res.json();
      setTibResults(data.clientes || []);
    } catch (err) {
      console.error('Error buscando en catálogo TIB:', err);
      setTibResults([]);
    } finally {
      setIsSearchingTib(false);
    }
  }, []);

  const handleAddKeywordExact = (word: string) => {
    const trimmed = word.trim().toUpperCase();
    if (!trimmed) return;
    if (!keywords.includes(trimmed)) {
      setKeywords([...keywords, trimmed]);
    }
    setKeywordInput('');
    setTibQuery('');
    setTibResults([]);
    setIsTibDropdownOpen(false);
  };

  const handleRemoveKeyword = (index: number) => {
    setKeywords(keywords.filter((_, i) => i !== index));
  };

  const handleAddGroupKeyword = (rawWord: string) => {
    const cleaned = cleanExactString(rawWord);
    if (!cleaned) return;
    if (cleaned.length < 3 || BLOCKED_GROUP_KEYWORDS.has(cleaned)) {
      setGroupKeywordHint(
        `No permitido ("${cleaned}"): las siglas de agencia requieren mínimo 3 letras y no pueden ser palabras genéricas como AMEX.`
      );
      return;
    }
    setGroupKeywordHint(null);
    if (!groupKeywords.includes(cleaned)) {
      setGroupKeywords([...groupKeywords, cleaned]);
    }
    setGroupKeywordInput('');
  };

  const handleRemoveGroupKeyword = (index: number) => {
    setGroupKeywords(groupKeywords.filter((_, i) => i !== index));
  };

  // 4. Guardar cambios
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      const res = await authFetch('/api/actualizar-usuario', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: clientId,
          nombre_completo: nombreCompleto,
          alias_palabras_clave: keywords,
          palabras_clave_grupo: groupKeywords,
          activo: activo,
          acceso_rotulos: accesoRotulos,
          notif_email_recibido: notifEmailRecibido,
          notif_email_enviado: notifEmailEnviado,
          notif_email_entregado: notifEmailEntregado,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al guardar los cambios');

      setPaquetesVinculados(data.paquetes_vinculados || 0);
      showToast(
        'success',
        `¡Configuración guardada exitosamente! Se vincularon ${(data.paquetes_vinculados || 0).toLocaleString()} paquetes al portal de este cliente.`,
        {
          actionHref: '/configuracion',
          actionLabel: '← Volver al Directorio de Clientes',
        }
      );
    } catch (err: any) {
      showToast('error', err.message || 'Error al actualizar');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoadingAuth || isLoadingClient) {
    return <ConfigurarClientePageSkeleton />;
  }

  return (
    <div style={{ minHeight: '100dvh', backgroundColor: '#f1f5f9', display: 'flex', flexDirection: 'column', paddingBottom: 'env(safe-area-inset-bottom)', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      {/* 1. Header Superior */}
      <header
        className="amex-sticky-header"
        data-scrolled={isScrolled ? 'true' : 'false'}
        style={{
          backgroundColor: '#111827',
          color: '#ffffff',
          padding: 'calc(10px + env(safe-area-inset-top)) 16px 10px 16px',
          minHeight: 'calc(62px + env(safe-area-inset-top))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', minWidth: 0 }}>
          <img
            src="/images/logo-amex-clean.png"
            alt="AMEX Courier"
            width={770}
            height={196}
            style={{ height: '30px', width: 'auto', objectFit: 'contain' }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '15px', fontWeight: 800, letterSpacing: '-0.2px', color: '#f3f4f6' }}>
              Portal de Clientes
            </span>
            <span style={{ backgroundColor: '#ff5722', color: '#ffffff', padding: '2px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Superadmin
            </span>
          </div>
        </div>

        <Link
          href="/configuracion"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            backgroundColor: 'rgba(255,255,255,0.08)',
            color: '#f8fafc',
            border: '1px solid rgba(255,255,255,0.15)',
            padding: '7px 14px',
            borderRadius: '6px',
            fontSize: '12.5px',
            fontWeight: 700,
            textDecoration: 'none',
            transition: 'all 0.15s ease',
          }}
        >
          <ArrowLeft style={{ width: '14px', height: '14px' }} aria-hidden="true" />
          <span>Volver al Directorio de Clientes</span>
        </Link>
      </header>

      {/* 2. Contenedor Principal */}
      <main id="main-content" style={{ maxWidth: '960px', width: '100%', margin: '0 auto', padding: '32px 20px', flex: 1, display: 'flex', flexDirection: 'column', gap: '22px' }}>
        
        {/* Banner de Título */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
              <Settings style={{ width: '13px', height: '13px' }} aria-hidden="true" />
              <span>Configuración Exclusiva</span>
            </div>
            <h1 style={{ fontSize: '24px', fontWeight: 900, color: '#0f172a', margin: 0 }}>
              Configurar Palabras Clave y Matching
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
              Página dedicada para el cliente <strong>{client?.nombre_completo}</strong> ({client?.email})
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
              <Package style={{ width: '20px', height: '20px', color: '#0284c7' }} aria-hidden="true" />
              <div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Paquetes en Cuenta</div>
                <div style={{ fontSize: '16px', fontWeight: 900, color: '#0f172a' }}>{paquetesVinculados} paquetes</div>
              </div>
            </div>
          </div>
        </div>

        {/* Error de carga inicial */}
        {loadErrorMessage && (
          <div role="alert" style={{ padding: '14px 18px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertCircle style={{ width: '20px', height: '20px', flexShrink: 0, color: '#dc2626' }} aria-hidden="true" />
            <span>{loadErrorMessage}</span>
          </div>
        )}

        {/* Tarjeta de Formulario Principal */}
        <form onSubmit={handleSave} style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)', padding: '28px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* SECCIÓN 1: CONSIGNATARIOS EXACTOS (MATCHING OFICIAL TIB) */}
          <div style={{ backgroundColor: '#f0f9ff', border: '1.5px solid #0284c7', borderRadius: '10px', padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Tag style={{ width: '18px', height: '18px', color: '#0284c7' }} aria-hidden="true" />
                <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0369a1', margin: 0 }}>
                  Consignatarios Exactos (Matching Oficial TIB)
                </h3>
              </div>
              <span style={{ fontSize: '11px', fontWeight: 700, backgroundColor: '#0284c7', color: '#ffffff', padding: '2px 8px', borderRadius: '12px' }}>
                Coincidencia Exacta Segura
              </span>
            </div>
            
            <p style={{ margin: '0 0 14px', fontSize: '12.5px', color: '#0c4a6e', lineHeight: 1.5 }}>
              Se asignarán únicamente los paquetes cuyo consignatario coincida de forma <strong>exacta</strong> (tolerando mayúsculas y espacios extra) con esta lista. Evita fugas hacia homónimos como <em>AMEX BRIGITTE → AMEX BRIGITTE CORDOVA</em>. Para agencias o couriers usa el bloque de <strong>Siglas de Agencia</strong> abajo.
            </p>

            {/* Lista Visual de Palabras Clave Activas */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px', minHeight: '38px', padding: '10px', backgroundColor: '#ffffff', border: '1px solid #bae6fd', borderRadius: '8px' }}>
              {keywords.length === 0 ? (
                <span style={{ fontSize: '12px', color: '#94a3b8', fontStyle: 'italic' }}>
                  No hay palabras clave configuradas. El usuario no verá paquetes hasta que agregues al menos una.
                </span>
              ) : (
                keywords.map((kw, i) => (
                  <span
                    key={i}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      backgroundColor: '#e0f2fe',
                      color: '#0369a1',
                      border: '1px solid #7dd3fc',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: 700,
                      fontFamily: 'monospace',
                    }}
                  >
                    <span>{kw}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveKeyword(i)}
                      style={{ background: 'none', border: 'none', color: '#0369a1', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}
                      title="Eliminar palabra clave"
                      aria-label={`Eliminar palabra clave ${kw}`}
                    >
                      <Trash2 style={{ width: '13px', height: '13px' }} aria-hidden="true" />
                    </button>
                  </span>
                ))
              )}
            </div>

            {/* Selector Desplegable Inteligente de Consignatarios TIB (3,360) para Añadir al Matching */}
            <div ref={tibSearchRef} style={{ position: 'relative' }}>
              <label htmlFor="cfg-tib-combobox" style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#0c4a6e', marginBottom: '6px' }}>
                Seleccionar del Catálogo Oficial TIB{tibTotal > 0 ? ` (${tibTotal.toLocaleString()} consignatarios)` : ''} para añadir:
              </label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {/* Buscador Integrado en Campo — Catálogo de Consignatarios */}
                <div style={{ position: 'relative', flex: '1 1 260px', minWidth: 0, display: 'flex', alignItems: 'center' }}>
                  <Users
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: '12px',
                      width: '16px',
                      height: '16px',
                      color: isTibDropdownOpen ? '#2563eb' : '#0284c7',
                      pointerEvents: 'none',
                      zIndex: 1,
                    }}
                  />
                  <input
                    id="cfg-tib-combobox"
                    ref={tibInputRef}
                    type="text"
                    role="combobox"
                    aria-expanded={isTibDropdownOpen}
                    aria-autocomplete="list"
                    aria-label="Buscar consignatario para añadir"
                    autoComplete="off"
                    spellCheck={false}
                    autoCorrect="off"
                    value={tibQuery}
                    onFocus={() => setIsTibDropdownOpen(true)}
                    onClick={() => {
                      if (!isTibDropdownOpen) setIsTibDropdownOpen(true);
                    }}
                    onChange={(e) => {
                      setTibQuery(e.target.value);
                      if (!isTibDropdownOpen) setIsTibDropdownOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (isImeComposingEvent(e)) return;
                      if (e.key === 'Enter') {
                        e.preventDefault();
                      } else if (e.key === 'Escape') {
                        setIsTibDropdownOpen(false);
                        setTibQuery('');
                        e.currentTarget.blur();
                      }
                    }}
                    placeholder="Buscar consignatario para añadir..."
                    className="amex-input"
                    style={{
                      width: '100%',
                      height: '42px',
                      paddingLeft: '38px',
                      paddingRight: tibQuery ? '60px' : '36px',
                      borderRadius: '6px',
                      border: isTibDropdownOpen ? '1.5px solid #2563eb' : '1px solid #7dd3fc',
                      fontSize: '13px',
                      fontWeight: 500,
                      color: '#0f172a',
                      backgroundColor: '#ffffff',
                      boxShadow: isTibDropdownOpen ? '0 0 0 3px rgba(37, 99, 235, 0.14)' : 'none',
                    }}
                  />

                  {tibQuery && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setTibQuery('');
                        tibInputRef.current?.focus();
                      }}
                      title="Limpiar texto de búsqueda"
                      aria-label="Limpiar texto de búsqueda"
                      style={{
                        position: 'absolute',
                        right: '32px',
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        border: 'none',
                        backgroundColor: '#f1f5f9',
                        color: '#64748b',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      if (isTibDropdownOpen) {
                        setIsTibDropdownOpen(false);
                        setTibQuery('');
                        tibInputRef.current?.blur();
                      } else {
                        setIsTibDropdownOpen(true);
                        tibInputRef.current?.focus();
                      }
                    }}
                    aria-label={isTibDropdownOpen ? 'Cerrar lista de consignatarios' : 'Abrir lista de consignatarios'}
                    style={{
                      position: 'absolute',
                      right: '6px',
                      width: '24px',
                      height: '28px',
                      border: 'none',
                      background: 'transparent',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      padding: 0,
                      color: isTibDropdownOpen ? '#2563eb' : '#64748b',
                    }}
                  >
                    <ChevronDown
                      aria-hidden="true"
                      style={{
                        width: '16px',
                        height: '16px',
                        transform: isTibDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.15s ease',
                      }}
                    />
                  </button>

                  {/* Panel Flotante Desplegable (sin buscador interno duplicado) */}
                  {isTibDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '46px',
                        left: 0,
                        right: 0,
                        backgroundColor: '#ffffff',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        boxShadow: '0 14px 32px rgba(15, 23, 42, 0.18)',
                        zIndex: 80,
                        overflow: 'hidden',
                      }}
                    >
                      {/* Cabecera compacta del catálogo */}
                      <div
                        style={{
                          padding: '9px 12px',
                          backgroundColor: '#f8fafc',
                          borderBottom: '1px solid #e2e8f0',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 800,
                            color: '#334155',
                            textTransform: 'uppercase',
                            letterSpacing: '0.4px',
                          }}
                        >
                          Catálogo de Consignatarios
                        </span>
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 700,
                            color: '#1d4ed8',
                            backgroundColor: '#dbeafe',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {tibTotal.toLocaleString()} disp.
                        </span>
                      </div>

                      {/* Lista de consignatarios para añadir con 1 clic */}
                      <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                        {isSearchingTib ? (
                          <div
                            style={{
                              padding: '18px 12px',
                              textAlign: 'center',
                              fontSize: '12px',
                              color: '#64748b',
                            }}
                          >
                            Cargando consignatarios...
                          </div>
                        ) : tibResults.length === 0 ? (
                          <div
                            style={{
                              padding: '18px 12px',
                              textAlign: 'center',
                              fontSize: '12px',
                              color: '#64748b',
                            }}
                          >
                            No se encontraron consignatarios con ese nombre. Puedes agregarlo manualmente a la derecha.
                          </div>
                        ) : (
                          tibResults.map((t, idx) => {
                            const normalizedName = cleanExactString(t.nombre);
                            const alreadyAdded = keywords.some(
                              (k) => cleanExactString(k) === normalizedName
                            );
                            const otherPortalOwner = assignedConsignees[normalizedName];
                            return (
                              <div
                                key={t.id || idx}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  handleAddKeywordExact(t.nombre);
                                  tibInputRef.current?.blur();
                                }}
                                style={{
                                  padding: '10px 12px',
                                  borderBottom: '1px solid #f1f5f9',
                                  cursor: 'pointer',
                                  backgroundColor: alreadyAdded ? '#f0fdf4' : '#ffffff',
                                  transition: 'background-color 0.1s ease',
                                }}
                                onMouseEnter={(e) => {
                                  if (!alreadyAdded) e.currentTarget.style.backgroundColor = '#f0f9ff';
                                }}
                                onMouseLeave={(e) => {
                                  if (!alreadyAdded) e.currentTarget.style.backgroundColor = '#ffffff';
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '8px',
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0 }}>
                                    <span
                                      style={{
                                        fontSize: '12.5px',
                                        fontWeight: 700,
                                        color: alreadyAdded ? '#166534' : '#0f172a',
                                        wordBreak: 'break-word',
                                      }}
                                    >
                                      {t.nombre}
                                    </span>
                                    {otherPortalOwner && !alreadyAdded && (
                                      <span
                                        title={`Consignatario ya vinculado a ${otherPortalOwner.email}${otherPortalOwner.nombre_completo ? ` (${otherPortalOwner.nombre_completo})` : ''}`}
                                        style={{
                                          backgroundColor: '#fef3c7',
                                          color: '#92400e',
                                          border: '1px solid #fde68a',
                                          padding: '1px 6px',
                                          borderRadius: '4px',
                                          fontSize: '10px',
                                          fontWeight: 700,
                                          maxWidth: '210px',
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          whiteSpace: 'nowrap',
                                        }}
                                      >
                                        En portal: {otherPortalOwner.email}
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                    <span
                                      style={{
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        color: '#0369a1',
                                        backgroundColor: '#e0f2fe',
                                        padding: '2px 8px',
                                        borderRadius: '999px',
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      {Number(t.total_paquetes || 0).toLocaleString()} paq.
                                    </span>
                                    <span
                                      style={{
                                        fontSize: '10.5px',
                                        fontWeight: 800,
                                        color: alreadyAdded ? '#15803d' : '#0284c7',
                                        backgroundColor: alreadyAdded ? '#dcfce7' : '#f0f9ff',
                                        border: `1px solid ${alreadyAdded ? '#bbf7d0' : '#bae6fd'}`,
                                        padding: '2px 7px',
                                        borderRadius: '6px',
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      {alreadyAdded ? '✓ Añadido' : '+ Añadir'}
                                    </span>
                                  </div>
                                </div>
                                <div
                                  style={{
                                    fontSize: '11px',
                                    color: '#64748b',
                                    marginTop: '3px',
                                    display: 'flex',
                                    gap: '8px',
                                  }}
                                >
                                  <span>Recibidos: {t.recibidos || 0}</span>
                                  <span>•</span>
                                  <span>Enviados: {t.enviados || 0}</span>
                                  <span>•</span>
                                  <span>Entregados: {t.entregados || 0}</span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Campo opcional de texto manual */}
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', maxWidth: '100%' }}>
                  <input
                    type="text"
                    aria-label="Escribir consignatario exacto manualmente"
                    autoComplete="off"
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="none"
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    placeholder="O escribe texto manual..."
                    className="amex-input"
                    style={{
                      width: '210px',
                      maxWidth: '100%',
                      flex: '1 1 160px',
                      height: '42px',
                      padding: '0 10px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                      backgroundColor: '#ffffff',
                    }}
                    onKeyDown={(e) => {
                      if (isImeComposingEvent(e)) return;
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddKeywordExact(keywordInput);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleAddKeywordExact(keywordInput)}
                    disabled={!keywordInput.trim()}
                    style={{
                      height: '42px',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '0 14px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: keywordInput.trim() ? 'pointer' : 'not-allowed',
                      opacity: keywordInput.trim() ? 1 : 0.6,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <Plus style={{ width: '14px', height: '14px' }} aria-hidden="true" />
                    <span>Agregar exacto</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* SECCIÓN 1.B: SIGLAS / PREFIJOS DE AGENCIA (SOLO PALABRA COMPLETA) */}
          <div style={{ backgroundColor: '#faf5ff', border: '1.5px solid #a855f7', borderRadius: '10px', padding: '18px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Tag style={{ width: '17px', height: '17px', color: '#7c3aed' }} aria-hidden="true" />
                <h3 style={{ fontSize: '14.5px', fontWeight: 800, color: '#5b21b6', margin: 0 }}>
                  Siglas / Prefijos de Agencia o Courier (Palabra Completa)
                </h3>
              </div>
              <span style={{ fontSize: '11px', fontWeight: 700, backgroundColor: '#7c3aed', color: '#ffffff', padding: '2px 8px', borderRadius: '12px' }}>
                Opcional · Solo Couriers
              </span>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: '12px', color: '#6b21a8', lineHeight: 1.5 }}>
              Úsalo solo cuando esta cuenta sea una agencia/courier (ej. <strong>RUTA</strong>, <strong>AMC</strong>, <strong>MDS</strong>). Evalúa estrictamente por <strong>palabra completa</strong> (nunca subcadenas parciales como <em>AURA → LAURA</em>). El campo <em>Nombre Completo</em> ya no se inyecta de forma oculta.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px', minHeight: '36px', padding: '9px', backgroundColor: '#ffffff', border: '1px solid #e9d5ff', borderRadius: '8px' }}>
              {groupKeywords.length === 0 ? (
                <span style={{ fontSize: '12px', color: '#94a3b8', fontStyle: 'italic' }}>
                  Sin siglas de grupo. Ideal para clientes individuales (usa únicamente los Consignatarios Exactos de arriba).
                </span>
              ) : (
                groupKeywords.map((gk, idx) => (
                  <span
                    key={gk}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      backgroundColor: '#f3e8ff',
                      color: '#6b21a8',
                      border: '1px solid #d8b4fe',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: 700,
                      fontFamily: 'monospace',
                    }}
                  >
                    <span>Sigla: {gk}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveGroupKeyword(idx)}
                      style={{ background: 'none', border: 'none', color: '#6b21a8', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}
                      title="Eliminar sigla de grupo"
                      aria-label={`Eliminar sigla de grupo ${gk}`}
                    >
                      <Trash2 style={{ width: '13px', height: '13px' }} aria-hidden="true" />
                    </button>
                  </span>
                ))
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                aria-label="Escribir sigla o prefijo de agencia"
                autoComplete="off"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="none"
                value={groupKeywordInput}
                onChange={(e) => setGroupKeywordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (isImeComposingEvent(e)) return;
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    handleAddGroupKeyword(groupKeywordInput);
                  }
                }}
                placeholder="Ej: RUTA, AMC, MDS (mín. 3 letras)..."
                className="amex-input"
                style={{
                  flex: '1 1 220px',
                  height: '40px',
                  padding: '0 12px',
                  borderRadius: '6px',
                  border: '1px solid #d8b4fe',
                  fontSize: '12.5px',
                  backgroundColor: '#ffffff',
                }}
              />
              <button
                type="button"
                onClick={() => handleAddGroupKeyword(groupKeywordInput)}
                disabled={!groupKeywordInput.trim()}
                style={{
                  height: '40px',
                  backgroundColor: '#7c3aed',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0 14px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: groupKeywordInput.trim() ? 'pointer' : 'not-allowed',
                  opacity: groupKeywordInput.trim() ? 1 : 0.6,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <Plus style={{ width: '14px', height: '14px' }} aria-hidden="true" />
                <span>Agregar sigla</span>
              </button>
            </div>

            {groupKeywordHint && (
              <div style={{ marginTop: '8px', fontSize: '11.5px', fontWeight: 600, color: '#b45309' }}>
                {groupKeywordHint}
              </div>
            )}
          </div>

          {/* SIMULADOR DE IMPACTO EN VIVO */}
          <MatchingPreviewBox
            exactConsignees={keywords}
            groupKeywords={groupKeywords}
            excludeClientId={clientId}
          />

          {/* SECCIÓN 2: INFORMACIÓN GENERAL DEL CLIENTE */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '18px' }}>
            <div>
              <label htmlFor="cfg-nombre" style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                Consignatario / Nombre Completo
              </label>
              <input
                id="cfg-nombre"
                type="text"
                required
                autoComplete="name"
                value={nombreCompleto}
                onChange={(e) => setNombreCompleto(e.target.value)}
                className="amex-input"
                style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
              />
            </div>

            <div>
              <label htmlFor="cfg-email" style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                Correo de Acceso (Login)
              </label>
              <input
                id="cfg-email"
                type="email"
                disabled
                value={email}
                style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#64748b', fontSize: '13px', fontFamily: 'monospace' }}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginTop: '6px' }}>
                <span style={{ fontSize: '11px', color: '#94a3b8' }}>Enlazado a la cuenta de autenticación.</span>
                <button
                  type="button"
                  onClick={handleResendActivation}
                  disabled={isResending}
                  title="Enviar correo para restablecer contraseña a esta cuenta"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '5px 12px',
                    backgroundColor: '#fff7ed',
                    border: '1px solid #fed7aa',
                    borderRadius: '6px',
                    color: '#c2410c',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: isResending ? 'not-allowed' : 'pointer',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                  }}
                >
                  <KeyRound style={{ width: '12px', height: '12px', color: '#ea580c' }} aria-hidden="true" />
                  <span>{isResending ? 'Enviando enlace...' : 'Enviar Enlace para Restablecer Contraseña'}</span>
                </button>
              </div>
            </div>

            {/* Control de Estado de Cuenta (Activar / Desactivar) */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              padding: '12px 16px',
              borderRadius: '8px',
              backgroundColor: activo ? '#f0fdf4' : '#fef2f2',
              border: `1px solid ${activo ? '#bbf7d0' : '#fecaca'}`,
              marginTop: '4px',
            }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: activo ? '#166534' : '#991b1b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {activo ? (
                    <CheckCircle2 style={{ width: '16px', height: '16px', color: '#16a34a' }} aria-hidden="true" />
                  ) : (
                    <Ban style={{ width: '16px', height: '16px', color: '#dc2626' }} aria-hidden="true" />
                  )}
                  <span>{activo ? 'Cuenta Habilitada y Activa' : 'Cuenta Desactivada / Bloqueada'}</span>
                </div>
                <div style={{ fontSize: '11.5px', color: activo ? '#15803d' : '#b91c1c', marginTop: '2px' }}>
                  {activo
                    ? 'El cliente puede iniciar sesión en el portal y gestionar sus paquetes.'
                    : 'El acceso al portal está suspendido. El cliente no podrá iniciar sesión.'}
                </div>
              </div>

              <button
                type="button"
                onClick={() => { if (!isSuperadminEmail(email)) setActivo(!activo); }}
                disabled={isSuperadminEmail(email)}
                title={isSuperadminEmail(email) ? 'Las cuentas Superadmin están protegidas y no pueden ser desactivadas' : undefined}
                style={{
                  padding: '6px 14px',
                  borderRadius: '6px',
                  border: `1px solid ${activo ? '#fecaca' : '#bbf7d0'}`,
                  backgroundColor: activo ? '#ffffff' : '#16a34a',
                  color: activo ? '#dc2626' : '#ffffff',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: isSuperadminEmail(email) ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                  transition: 'all 0.15s ease',
                }}
              >
                {activo ? (
                  <>
                    <Ban style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                    <span>Desactivar Cuenta</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                    <span>Activar Cuenta</span>
                  </>
                )}
              </button>
            </div>

            {/* Control de Acceso al Módulo Rótulos y Boletas */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              padding: '12px 16px',
              borderRadius: '8px',
              backgroundColor: isSuperadminEmail(email) || accesoRotulos ? '#ecfdf5' : '#f8fafc',
              border: `1px solid ${isSuperadminEmail(email) || accesoRotulos ? '#a7f3d0' : '#cbd5e1'}`,
            }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: isSuperadminEmail(email) || accesoRotulos ? '#065f46' : '#334155', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Tag style={{ width: '15px', height: '15px', color: isSuperadminEmail(email) || accesoRotulos ? '#059669' : '#64748b' }} aria-hidden="true" />
                  <span>
                    {isSuperadminEmail(email)
                      ? 'Módulo "Rótulos y Boletas" Siempre Activo (Superadmin)'
                      : accesoRotulos
                      ? 'Módulo "Rótulos y Boletas" Habilitado'
                      : 'Módulo "Rótulos y Boletas" Oculto'}
                  </span>
                </div>
                <div style={{ fontSize: '11.5px', color: isSuperadminEmail(email) || accesoRotulos ? '#047857' : '#64748b', marginTop: '2px' }}>
                  {isSuperadminEmail(email)
                    ? 'Las cuentas de Gerencia / Superadmin siempre tienen acceso completo.'
                    : accesoRotulos
                    ? 'El cliente puede ver "Rótulos y Boletas" en su menú, registrar avisos de despacho y ver sus boletas.'
                    : 'Oculto por defecto. El cliente solo verá su listado de Warehouse hasta que se habilite.'}
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={isSuperadminEmail(email) || accesoRotulos}
                onClick={() => { if (!isSuperadminEmail(email)) setAccesoRotulos(!accesoRotulos); }}
                disabled={isSuperadminEmail(email)}
                title={isSuperadminEmail(email) ? 'Las cuentas Superadmin siempre tienen acceso al módulo Rótulos y Boletas' : undefined}
                style={{
                  padding: '6px 14px',
                  borderRadius: '6px',
                  border: `1px solid ${accesoRotulos ? '#cbd5e1' : '#86efac'}`,
                  backgroundColor: isSuperadminEmail(email) ? '#f1f5f9' : accesoRotulos ? '#ffffff' : '#059669',
                  color: isSuperadminEmail(email) ? '#64748b' : accesoRotulos ? '#475569' : '#ffffff',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: isSuperadminEmail(email) ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                  transition: 'all 0.15s ease',
                }}
              >
                <Tag style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                <span>
                  {isSuperadminEmail(email)
                    ? 'Siempre Activo'
                    : accesoRotulos
                    ? 'Ocultar Rótulos'
                    : 'Activar Rótulos'}
                </span>
              </button>
            </div>

            {/* Control de Notificaciones Automáticas por Correo */}
            <div style={{
              padding: '14px 16px',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              border: '1px solid #cbd5e1',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Mail style={{ width: '15px', height: '15px', color: '#0284c7' }} aria-hidden="true" />
                  <span>Alertas Automáticas por Correo</span>
                </div>
                <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px', lineHeight: 1.4 }}>
                  {isSuperadminEmail(email)
                    ? 'Las cuentas Superadmin están excluidas de alertas automáticas de paquetes.'
                    : `Recibido se envía en tiempo real al llegar a Miami. Enviado y Entregado se envían en correos nocturnos separados a las ${nightlyDigestLabel} (Hora Perú).`}
                </div>
              </div>

              {!isSuperadminEmail(email) && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {(
                    [
                      {
                        label: 'Recibido (Tiempo real)',
                        active: notifEmailRecibido,
                        onToggle: () => setNotifEmailRecibido((v) => !v),
                        activeBg: '#fff7ed',
                        activeBorder: '#fdba74',
                        activeColor: '#c2410c',
                        activeDot: '#f97316',
                      },
                      {
                        label: 'Enviado (Resumen nocturno)',
                        active: notifEmailEnviado,
                        onToggle: () => setNotifEmailEnviado((v) => !v),
                        activeBg: '#eff6ff',
                        activeBorder: '#93c5fd',
                        activeColor: '#1d4ed8',
                        activeDot: '#2563eb',
                      },
                      {
                        label: 'Entregado (Resumen nocturno)',
                        active: notifEmailEntregado,
                        onToggle: () => setNotifEmailEntregado((v) => !v),
                        activeBg: '#ecfdf5',
                        activeBorder: '#86efac',
                        activeColor: '#047857',
                        activeDot: '#10b981',
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      role="switch"
                      aria-checked={item.active}
                      onClick={item.onToggle}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 12px',
                        borderRadius: '999px',
                        border: `1px solid ${item.active ? item.activeBorder : '#cbd5e1'}`,
                        backgroundColor: item.active ? item.activeBg : '#ffffff',
                        color: item.active ? item.activeColor : '#475569',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          backgroundColor: item.active ? item.activeDot : '#94a3b8',
                        }}
                      />
                      <span>{item.label}</span>
                      <span style={{ fontSize: '10.5px', opacity: 0.85 }}>
                        ({item.active ? 'ON' : 'OFF'})
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Botones de Acción */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', paddingTop: '18px', borderTop: '1px solid #e2e8f0', marginTop: '10px' }}>
            <Link
              href="/configuracion"
              style={{ padding: '10px 18px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#475569', fontSize: '13px', fontWeight: 700, textDecoration: 'none' }}
            >
              Cancelar
            </Link>

            <button
              type="submit"
              disabled={isSaving}
              style={{
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                padding: '11px 26px',
                fontSize: '13.5px',
                fontWeight: 800,
                cursor: isSaving ? 'not-allowed' : 'pointer',
                opacity: isSaving ? 0.7 : 1,
                boxShadow: '0 2px 4px rgba(2,132,199,0.3)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              {isSaving ? (
                <>
                  <div aria-hidden="true" style={{ width: '16px', height: '16px', border: '2px solid #ffffff', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                  <span>Guardando y Consultando TIB...</span>
                </>
              ) : (
                <>
                  <RefreshCw style={{ width: '15px', height: '15px' }} aria-hidden="true" />
                  <span>Guardar Cambios y Re-vincular TIB</span>
                </>
              )}
            </button>
          </div>
        </form>
      </main>

      <ToastBanner toast={toast} onClose={clearToast} position="top-right" />
    </div>
  );
}
