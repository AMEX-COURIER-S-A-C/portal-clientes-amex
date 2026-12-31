'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabasePortal } from '@/lib/supabase/portal-client';
import { authFetch } from '@/lib/portal/authFetch';
import { isSuperadminEmail } from '@/lib/portal/superadmin';
import { cleanExactString } from '@/lib/portal/keywords';
import { BLOCKED_GROUP_KEYWORDS } from '@/lib/portal/matching';
import {
  DEFAULT_CLIENT_EMAIL_NOTIF_PREFS,
  DEFAULT_NIGHTLY_DIGEST_CONFIG,
  formatPeruTimeLabel,
} from '@/lib/portal/emailNotifications';
import { ConfigurarClientePageSkeleton } from '@/components/ui/PortalSkeletons';
import { useIsScrolled } from '@/components/portal/useIsScrolled';
import { ToastBanner, useToastNotice } from '@/components/ui/ToastBanner';
import MatchingRulesEditor from '@/components/admin/MatchingRulesEditor';
import {
  ArrowLeft,
  Settings,
  Tag,
  CheckCircle2,
  AlertCircle,
  Package,
  RefreshCw,
  ShieldCheck,
  Mail,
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
  const [groupKeywords, setGroupKeywords] = useState<string[]>([]);
  const [groupKeywordInput, setGroupKeywordInput] = useState('');
  const [paquetesVinculados, setPaquetesVinculados] = useState(0);
  const [assignedConsignees, setAssignedConsignees] = useState<
    Record<string, { email: string; nombre_completo: string }>
  >({});
  const [tibTotal, setTibTotal] = useState(0);
  const [isTibDropdownOpen, setIsTibDropdownOpen] = useState(false);

  // Estados de carga y guardado
  const [isLoadingClient, setIsLoadingClient] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadErrorMessage, setLoadErrorMessage] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const { toast, showToast, clearToast } = useToastNotice();
  const isScrolled = useIsScrolled();

  const assignedConsigneeMap = useMemo(
    () => new Map(Object.entries(assignedConsignees)),
    [assignedConsignees]
  );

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
      authFetch('/api/listado-amex?limit=1')
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (typeof json?.total === 'number' && json.total > 0) {
            setTibTotal(json.total);
          }
        })
        .catch(() => {});
    }
  }, [isLoadingAuth, clientId, loadClientData]);

  // 4. Guardar cambios
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    const pendingGroup = groupKeywordInput
      .split(',')
      .map((k) => cleanExactString(k))
      .filter((k) => k.length >= 3 && !BLOCKED_GROUP_KEYWORDS.has(k));
    const mergedGroupKeywords = [...groupKeywords];
    for (const kw of pendingGroup) {
      if (!mergedGroupKeywords.includes(kw)) mergedGroupKeywords.push(kw);
    }
    if (pendingGroup.length > 0) {
      setGroupKeywords(mergedGroupKeywords);
      setGroupKeywordInput('');
    }

    try {
      const res = await authFetch('/api/actualizar-usuario', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: clientId,
          nombre_completo: nombreCompleto,
          alias_palabras_clave: keywords,
          palabras_clave_grupo: mergedGroupKeywords,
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
          
          {/* SECCIÓN 1: MÓDULO UNIFICADO DE MATCHING (2 OPCIONES: CATÁLOGO TIB + SIGLAS DE AGENCIA) */}
          <MatchingRulesEditor
            variant="page"
            exactConsignees={keywords}
            onChangeExactConsignees={setKeywords}
            groupKeywords={groupKeywords}
            onChangeGroupKeywords={setGroupKeywords}
            groupKeywordInput={groupKeywordInput}
            onGroupKeywordInputChange={setGroupKeywordInput}
            assignedConsigneeMap={assignedConsigneeMap}
            tibCatalogTotal={tibTotal}
            onTibCatalogTotalUpdate={(total) => {
              if (total > 0) setTibTotal(total);
            }}
            isTibDropdownOpen={isTibDropdownOpen}
            setIsTibDropdownOpen={setIsTibDropdownOpen}
            excludeClientId={clientId}
            disabled={isSaving}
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
