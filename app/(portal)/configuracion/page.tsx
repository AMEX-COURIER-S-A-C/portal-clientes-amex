'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabasePortal } from '@/lib/supabase/portal-client';
import { authFetch } from '@/lib/portal/authFetch';
import { isSuperadminEmail } from '@/lib/portal/superadmin';
import { cleanExactString, normalizeSearchText } from '@/lib/portal/keywords';
import { usePortalSession } from '@/components/portal/PortalShell';
import AdminConfigView from '@/components/admin/AdminConfigView';
import AdminClientModals from '@/components/admin/AdminClientModals';
import {
  ClientePortalItem,
  KeywordsPopoverStyle,
  TibCatalogClient,
  UsuarioInternoItem,
} from '@/lib/portal/types';
import {
  DEFAULT_CLIENT_EMAIL_NOTIF_PREFS,
  DEFAULT_NIGHTLY_DIGEST_CONFIG,
  type ClientEmailNotifPrefs,
} from '@/lib/portal/emailNotifications';
import {
  applyCreationStreamEvent,
  createInitialCreationJob,
  doesSearchQueryHideClient,
  parseNdjsonLines,
  validateClientCreationDraft,
  type ClientCreationDraft,
  type ClientCreationJobState,
  type ClientCreationStreamEvent,
} from '@/lib/portal/clientCreation';

export default function ConfiguracionPage() {
  const router = useRouter();
  const { user, isSuperadmin, totalSystemCount, setTotalSystemCount, showToast } = usePortalSession();

  const [clientsList, setClientsList] = useState<ClientePortalItem[]>([]);
  const [isLoadingClients, setIsLoadingClients] = useState(true);
  const [clientSearchQuery, setClientSearchQuery] = useState('');

  // Equipo interno AMEX
  const [staffList, setStaffList] = useState<UsuarioInternoItem[]>([]);
  const [isLoadingStaff, setIsLoadingStaff] = useState(true);

  // Formulario de nuevo cliente
  const [isAddClientOpen, setIsAddClientOpen] = useState(false);
  const [newClientNombre, setNewClientNombre] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientKeywordsList, setNewClientKeywordsList] = useState<string[]>([]);
  const [newClientGroupKeywordsList, setNewClientGroupKeywordsList] = useState<string[]>([]);
  const [newClientAccesoRotulos, setNewClientAccesoRotulos] = useState(false);
  const [newClientNotifRecibido, setNewClientNotifRecibido] = useState<boolean>(
    DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_recibido
  );
  const [newClientNotifEnviado, setNewClientNotifEnviado] = useState<boolean>(
    DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_enviado
  );
  const [newClientNotifEntregado, setNewClientNotifEntregado] = useState<boolean>(
    DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_entregado
  );
  const [isCreatingClient, setIsCreatingClient] = useState(false);
  const [createClientError, setCreateClientError] = useState<string | null>(null);
  const [creationJob, setCreationJob] = useState<ClientCreationJobState | null>(null);
  const [highlightedClientId, setHighlightedClientId] = useState<string | null>(null);
  const [isResendingCreatedEmail, setIsResendingCreatedEmail] = useState(false);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reenvío y restablecimiento
  const [resendingEmail, setResendingEmail] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Activar / Desactivar / Popover keywords
  const [clientToDeactivate, setClientToDeactivate] = useState<ClientePortalItem | null>(null);
  const [clientToReset, setClientToReset] = useState<ClientePortalItem | null>(null);
  const [isTogglingActiveId, setIsTogglingActiveId] = useState<string | null>(null);
  const [isTogglingRotulosId, setIsTogglingRotulosId] = useState<string | null>(null);
  const [togglingNotifKey, setTogglingNotifKey] = useState<string | null>(null);
  const [nightlyDigestHora, setNightlyDigestHora] = useState<number>(
    DEFAULT_NIGHTLY_DIGEST_CONFIG.hora_resumen_nocturno_pe
  );
  const [nightlyDigestMinuto, setNightlyDigestMinuto] = useState<0 | 30>(
    DEFAULT_NIGHTLY_DIGEST_CONFIG.minuto_resumen_nocturno_pe
  );
  const [isSavingDigestSchedule, setIsSavingDigestSchedule] = useState(false);
  const [openKeywordsClientId, setOpenKeywordsClientId] = useState<string | null>(null);
  const [keywordsPopoverStyle, setKeywordsPopoverStyle] = useState<KeywordsPopoverStyle | null>(null);
  const keywordsPopoverRef = useRef<HTMLDivElement>(null);

  // Estado del desplegable buscador TIB en el modal
  const [isTibDropdownOpen, setIsTibDropdownOpen] = useState(false);

  // Catálogo TIB y sub-pestañas
  const [configSubTab, setConfigSubTab] = useState<'usuarios' | 'internos' | 'tib'>('usuarios');
  const [tibCatalogSearch, setTibCatalogSearch] = useState('');
  const [tibCatalogList, setTibCatalogList] = useState<TibCatalogClient[]>([]);
  const [tibCatalogTotal, setTibCatalogTotal] = useState(0);
  const [isLoadingTibCatalog, setIsLoadingTibCatalog] = useState(false);
  const [tibCatalogPage, setTibCatalogPage] = useState(1);
  const tibCatalogAbortRef = useRef<AbortController | null>(null);
  const tibCatalogLastSearchRef = useRef<string>('');

  const [isSyncingAll, setIsSyncingAll] = useState(false);

  // Proteger ruta exclusiva de superadmin
  useEffect(() => {
    if (user && !isSuperadmin) {
      router.replace('/warehouse');
    }
  }, [user, isSuperadmin, router]);

  const fetchClientsList = useCallback(async () => {
    setIsLoadingClients(true);
    try {
      const res = await authFetch('/api/listar-portal').catch(() => null);
      if (res && res.ok) {
        const json = await res.json().catch(() => null);
        if (json?.clientes) {
          setClientsList(json.clientes);
          return;
        }
      }
      const { data, error } = await supabasePortal
        .from('clientes_portal')
        .select('*')
        .order('creado_en', { ascending: false });

      if (error) throw error;
      setClientsList(data || []);
    } catch (err) {
      console.warn('Aviso al cargar clientes_portal:', err);
    } finally {
      setIsLoadingClients(false);
    }
  }, []);

  const refreshSystemCount = useCallback(async () => {
    if (!user?.email) return;
    try {
      const res = await authFetch('/api/paquetes-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, onlySystemCount: true }),
      });
      if (!res.ok) return;
      const json = await res.json().catch(() => null);
      if (typeof json?.systemCount === 'number') {
        setTotalSystemCount(json.systemCount);
      }
    } catch {
      // Silencioso en recarga auxiliar
    }
  }, [user?.email, setTotalSystemCount]);

  const fetchStaffList = useCallback(async () => {
    setIsLoadingStaff(true);
    try {
      const res = await authFetch('/api/usuarios-internos');
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (Array.isArray(json?.usuarios)) {
          setStaffList(json.usuarios);
        }
      }
    } catch (err) {
      console.warn('Aviso al cargar usuarios_internos:', err);
    } finally {
      setIsLoadingStaff(false);
    }
  }, []);

  // Carga inicial de clientes, equipo interno, conteo del sistema y total real del catálogo TIB
  const initializedRef = useRef(false);
  useEffect(() => {
    if (!isSuperadmin || initializedRef.current) return;
    initializedRef.current = true;
    fetchClientsList();
    fetchStaffList();

    authFetch('/api/configuracion-notificaciones')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.config) {
          if (typeof json.config.hora_resumen_nocturno_pe === 'number') {
            setNightlyDigestHora(json.config.hora_resumen_nocturno_pe);
          }
          setNightlyDigestMinuto(json.config.minuto_resumen_nocturno_pe === 30 ? 30 : 0);
        }
      })
      .catch(() => {});

    if (totalSystemCount === 0) {
      refreshSystemCount();
    }

    if (tibCatalogTotal === 0) {
      authFetch('/api/listado-amex?limit=1')
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (typeof json?.total === 'number' && json.total > 0) {
            setTibCatalogTotal(json.total);
          }
        })
        .catch(() => {});
    }
  }, [isSuperadmin, totalSystemCount, tibCatalogTotal, fetchClientsList, fetchStaffList, refreshSystemCount]);

  const resetAddClientModalState = useCallback(() => {
    setNewClientNombre('');
    setNewClientEmail('');
    setNewClientKeywordsList([]);
    setNewClientGroupKeywordsList([]);
    setNewClientAccesoRotulos(false);
    setNewClientNotifRecibido(DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_recibido);
    setNewClientNotifEnviado(DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_enviado);
    setNewClientNotifEntregado(DEFAULT_CLIENT_EMAIL_NOTIF_PREFS.notif_email_entregado);
    setCreateClientError(null);
    setIsTibDropdownOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const triggerRowHighlight = useCallback((clientId: string) => {
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
    }
    setHighlightedClientId(clientId);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedClientId(null);
      highlightTimerRef.current = null;
    }, 6800);
  }, []);

  const handleCloseAddClientModal = useCallback(() => {
    if (isCreatingClient) return;
    setIsAddClientOpen(false);
    resetAddClientModalState();
  }, [isCreatingClient, resetAddClientModalState]);

  // Escape respeta prioridad de capas: primero popovers/confirmaciones/dropdown y por último el modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (clientToDeactivate) {
        if (isTogglingActiveId !== clientToDeactivate.id) setClientToDeactivate(null);
        return;
      }
      if (clientToReset) {
        if (resendingEmail !== clientToReset.email) setClientToReset(null);
        return;
      }
      if (openKeywordsClientId) {
        setOpenKeywordsClientId(null);
        setKeywordsPopoverStyle(null);
        return;
      }
      if (isTibDropdownOpen) {
        setIsTibDropdownOpen(false);
        return;
      }
      if (isAddClientOpen) {
        handleCloseAddClientModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    clientToDeactivate,
    isTogglingActiveId,
    clientToReset,
    resendingEmail,
    openKeywordsClientId,
    isTibDropdownOpen,
    isAddClientOpen,
    handleCloseAddClientModal,
  ]);

  useEffect(() => {
    if (!openKeywordsClientId) return;
    const handleViewportScroll = (e: Event) => {
      if (keywordsPopoverRef.current && e.target instanceof Node && keywordsPopoverRef.current.contains(e.target)) {
        return;
      }
      setOpenKeywordsClientId(null);
      setKeywordsPopoverStyle(null);
    };
    const handleResize = () => {
      setOpenKeywordsClientId(null);
      setKeywordsPopoverStyle(null);
    };
    window.addEventListener('scroll', handleViewportScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('scroll', handleViewportScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [openKeywordsClientId]);

  const handleToggleKeywordsPopover = useCallback(
    (clientId: string, anchorEl: HTMLElement) => {
      if (openKeywordsClientId === clientId) {
        setOpenKeywordsClientId(null);
        setKeywordsPopoverStyle(null);
        return;
      }
      const rect = anchorEl.getBoundingClientRect();
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
      const width = Math.min(380, Math.max(240, vw - 24));
      const left = Math.min(Math.max(12, rect.left), vw - width - 12);
      const spaceBelow = vh - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;
      const availableSpace = openUp ? spaceAbove : spaceBelow;
      const maxHeight = Math.max(110, Math.min(220, availableSpace - 68));

      setKeywordsPopoverStyle({
        top: openUp ? undefined : rect.bottom + 6,
        bottom: openUp ? vh - rect.top + 6 : undefined,
        left,
        width,
        maxHeight,
      });
      setOpenKeywordsClientId(clientId);
    },
    [openKeywordsClientId]
  );

  const handleSyncAllFromTib = async () => {
    if (!user?.email) return;
    setIsSyncingAll(true);
    try {
      const res = await authFetch('/api/sync-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al sincronizar');

      showToast(
        'success',
        data.message ||
          `Sincronización TIB completa: ${data.sincronizados} paquetes asignados a sus clientes con coincidencia exacta.`
      );
    } catch (err: any) {
      showToast('error', `Error en sincronización: ${err.message}`);
    } finally {
      setIsSyncingAll(false);
    }
  };

  const existingClientEmails = useMemo(
    () => clientsList.map((c) => c.email).filter(Boolean),
    [clientsList]
  );

  const runClientCreationStream = useCallback(
    async (draft: ClientCreationDraft) => {
      setIsCreatingClient(true);
      setCreateClientError(null);
      setConfigSubTab('usuarios');
      setClientSearchQuery((prev) => (doesSearchQueryHideClient(prev, draft) ? '' : prev));

      const initialJob = createInitialCreationJob(draft);
      setCreationJob(initialJob);

      let latestJob = initialJob;
      const dispatchEvent = (event: ClientCreationStreamEvent) => {
        latestJob = applyCreationStreamEvent(latestJob, event);
        setCreationJob(latestJob);
      };

      try {
        const res = await authFetch('/api/crear-usuario', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/x-ndjson, application/json',
          },
          body: JSON.stringify(draft),
        });

        const contentType = (res.headers.get('content-type') || '').toLowerCase();

        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          const errMsg = errJson?.error || 'Error al crear el usuario cliente';
          dispatchEvent({ type: 'error', error: errMsg, status: res.status, stage: 'account' });
          showToast('error', errMsg);
          return;
        }

        if (contentType.includes('application/x-ndjson') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          while (true) {
            const { value, done } = await reader.read();
            if (value) {
              buffer += decoder.decode(value, { stream: !done });
              const { events, remaining } = parseNdjsonLines(buffer);
              buffer = remaining;
              for (const ev of events) {
                dispatchEvent(ev);
              }
            }
            if (done) break;
          }

          if (buffer.trim()) {
            const { events } = parseNdjsonLines(`${buffer}\n`);
            for (const ev of events) {
              dispatchEvent(ev);
            }
          }
        } else {
          // Fallback para respuestas JSON estándar
          const data = await res.json();
          dispatchEvent({
            type: 'done',
            success: true,
            user: data.user,
            email_enviado: Boolean(data.email_enviado),
            email_error: data.email_error ?? null,
            paquetes_vinculados: typeof data.paquetes_vinculados === 'number' ? data.paquetes_vinculados : 0,
            mensaje:
              data.mensaje ||
              `¡Cliente ${data.user?.nombre_completo || draft.nombre_completo} registrado con éxito!`,
          });
        }

        if (latestJob.status === 'running') {
          const fallbackErr = 'La conexión se interrumpió antes de confirmar el registro. Verifica el directorio o reintenta.';
          dispatchEvent({ type: 'error', error: fallbackErr });
          showToast('error', fallbackErr);
          return;
        }

        if (latestJob.status === 'error') {
          showToast('error', latestJob.errorMessage || 'Error al crear el usuario cliente');
          return;
        }

        const createdId = latestJob.createdUser?.id;
        await fetchClientsList();
        refreshSystemCount();
        if (createdId) {
          triggerRowHighlight(createdId);
        }

        showToast(
          latestJob.status === 'completed_with_warning' ? 'info' : 'success',
          latestJob.summaryMessage || `Cliente ${draft.nombre_completo} creado correctamente.`
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error de conexión al crear el cliente';
        dispatchEvent({ type: 'error', error: msg });
        showToast('error', msg);
      } finally {
        setIsCreatingClient(false);
      }
    },
    [fetchClientsList, refreshSystemCount, showToast, triggerRowHighlight]
  );

  const handleCreateClientSubmit = async (
    exactKeywordsToSubmit: string[],
    groupKeywordsToSubmit: string[]
  ) => {
    if (isCreatingClient) return;

    const draft: ClientCreationDraft = {
      nombre_completo: newClientNombre.trim(),
      email: newClientEmail.trim().toLowerCase(),
      alias_palabras_clave: exactKeywordsToSubmit,
      palabras_clave_grupo: groupKeywordsToSubmit,
      acceso_rotulos: newClientAccesoRotulos,
      notif_email_recibido: newClientNotifRecibido,
      notif_email_enviado: newClientNotifEnviado,
      notif_email_entregado: newClientNotifEntregado,
    };

    const check = validateClientCreationDraft(draft, existingClientEmails);
    if (!check.valid) {
      setCreateClientError(check.nombreError || check.emailError);
      return;
    }

    // Cerrar el modal al instante y limpiar el formulario (el borrador queda respaldado en creationJob)
    setIsAddClientOpen(false);
    resetAddClientModalState();

    await runClientCreationStream(draft);
  };

  const handleRetryCreationJob = useCallback(() => {
    if (!creationJob || isCreatingClient) return;
    void runClientCreationStream(creationJob.draft);
  }, [creationJob, isCreatingClient, runClientCreationStream]);

  const handleEditCreationJobInModal = useCallback(() => {
    if (!creationJob || isCreatingClient) return;
    const { draft, errorMessage } = creationJob;
    setNewClientNombre(draft.nombre_completo);
    setNewClientEmail(draft.email);
    setNewClientKeywordsList(draft.alias_palabras_clave);
    setNewClientGroupKeywordsList(draft.palabras_clave_grupo);
    setNewClientAccesoRotulos(draft.acceso_rotulos);
    setNewClientNotifRecibido(draft.notif_email_recibido);
    setNewClientNotifEnviado(draft.notif_email_enviado);
    setNewClientNotifEntregado(draft.notif_email_entregado);
    setCreateClientError(errorMessage || null);
    setIsTibDropdownOpen(false);
    setCreationJob(null);
    setIsAddClientOpen(true);
  }, [creationJob, isCreatingClient]);

  const handleResendCreatedClientEmail = useCallback(
    async (targetEmail: string) => {
      if (isResendingCreatedEmail) return;
      setIsResendingCreatedEmail(true);
      try {
        const res = await authFetch('/api/restablecer-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: targetEmail }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || 'No se pudo reenviar el correo de activación');
        }
        setCreationJob((prev) =>
          prev
            ? {
                ...prev,
                status: 'completed',
                emailSent: true,
                emailError: null,
                summaryMessage: `Enlace de activación reenviado exitosamente a ${targetEmail}.`,
                stages: {
                  ...prev.stages,
                  email: {
                    status: 'done',
                    detail: `Enlace reenviado a ${targetEmail}`,
                  },
                },
              }
            : prev
        );
        showToast('success', data?.message || `Correo de activación reenviado a ${targetEmail}.`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error al reenviar correo de activación';
        showToast('error', msg);
      } finally {
        setIsResendingCreatedEmail(false);
      }
    },
    [isResendingCreatedEmail, showToast]
  );

  const handleResetPassword = async (clientEmail: string) => {
    if (resendingEmail) return;
    setResendingEmail(clientEmail);
    setResendNotice(null);

    try {
      const res = await authFetch('/api/restablecer-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clientEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al enviar enlace de restablecimiento');
      }
      const msg =
        data.message ||
        `Correo enviado exitosamente a ${clientEmail} con el enlace seguro para restablecer su contraseña.`;
      setResendNotice({ type: 'success', message: msg });
      showToast('success', msg);
      setClientToReset(null);
      setTimeout(() => setResendNotice(null), 6000);
    } catch (err: any) {
      const msg = err.message || 'Error al enviar correo para restablecer contraseña';
      setResendNotice({ type: 'error', message: msg });
      showToast('error', msg);
      setClientToReset(null);
      setTimeout(() => setResendNotice(null), 6000);
    } finally {
      setResendingEmail(null);
    }
  };

  const handleToggleClientActive = async (clientId: string, targetActive: boolean) => {
    setIsTogglingActiveId(clientId);
    try {
      const res = await authFetch('/api/toggle-estado-cliente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: clientId, activo: targetActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al actualizar estado de la cuenta');
      }

      setClientsList((prev) => prev.map((c) => (c.id === clientId ? { ...c, activo: targetActive } : c)));
      const msg = data.message || `Cuenta ${targetActive ? 'activada' : 'desactivada'} exitosamente.`;
      setResendNotice({
        type: 'success',
        message: msg,
      });
      showToast('success', msg);
      setTimeout(() => setResendNotice(null), 6000);
      setClientToDeactivate(null);
    } catch (err: any) {
      const msg = err.message || 'Error al cambiar estado de la cuenta';
      setResendNotice({
        type: 'error',
        message: msg,
      });
      showToast('error', msg);
      setTimeout(() => setResendNotice(null), 6000);
    } finally {
      setIsTogglingActiveId(null);
    }
  };

  const handleToggleClientRotulos = async (clientId: string, targetEnabled: boolean) => {
    setIsTogglingRotulosId(clientId);
    try {
      const res = await authFetch('/api/toggle-rotulos-cliente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: clientId, acceso_rotulos: targetEnabled }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al actualizar acceso a Rótulos y Boletas');
      }

      setClientsList((prev) =>
        prev.map((c) => (c.id === clientId ? { ...c, acceso_rotulos: targetEnabled } : c))
      );
      const msg =
        data.message ||
        (targetEnabled
          ? 'Módulo Rótulos y Boletas habilitado para el cliente.'
          : 'Módulo Rótulos y Boletas ocultado para el cliente.');
      showToast('success', msg);
    } catch (err: any) {
      const msg = err.message || 'Error al cambiar permiso de Rótulos y Boletas';
      showToast('error', msg);
    } finally {
      setIsTogglingRotulosId(null);
    }
  };

  const handleToggleClientEmailNotif = async (
    clientId: string,
    field: keyof ClientEmailNotifPrefs,
    targetEnabled: boolean
  ) => {
    const key = `${clientId}:${field}`;
    setTogglingNotifKey(key);
    try {
      const res = await authFetch('/api/actualizar-notificaciones-cliente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: clientId, [field]: targetEnabled }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al actualizar alertas de correo');
      }

      setClientsList((prev) =>
        prev.map((c) => (c.id === clientId ? { ...c, [field]: targetEnabled } : c))
      );
      showToast('success', data.message || 'Preferencia de alertas de correo actualizada.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al actualizar alertas de correo';
      showToast('error', msg);
    } finally {
      setTogglingNotifKey(null);
    }
  };

  const handleSaveNightlyDigestSchedule = async (hora: number, minuto: 0 | 30) => {
    const prevHora = nightlyDigestHora;
    const prevMinuto = nightlyDigestMinuto;
    setNightlyDigestHora(hora);
    setNightlyDigestMinuto(minuto);
    setIsSavingDigestSchedule(true);
    try {
      const res = await authFetch('/api/configuracion-notificaciones', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hora_resumen_nocturno_pe: hora,
          minuto_resumen_nocturno_pe: minuto,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo guardar el horario nocturno');
      }
      showToast('success', data.message || 'Horario de resumen nocturno actualizado.');
    } catch (err: unknown) {
      setNightlyDigestHora(prevHora);
      setNightlyDigestMinuto(prevMinuto);
      const msg = err instanceof Error ? err.message : 'Error al actualizar horario nocturno';
      showToast('error', msg);
    } finally {
      setIsSavingDigestSchedule(false);
    }
  };

  const handleToggleTibKeyword = useCallback(
    (client: TibCatalogClient) => {
      const raw = cleanExactString(client.nombre);
      if (!raw) return;

      const exists = newClientKeywordsList.some((k) => cleanExactString(k) === raw);
      if (exists) {
        setNewClientKeywordsList((prev) => prev.filter((k) => cleanExactString(k) !== raw));
        return;
      }

      setNewClientKeywordsList((prev) => [...prev, raw]);
      if (!newClientNombre.trim()) {
        setNewClientNombre(raw);
      }
      if (client.email && !newClientEmail.trim()) {
        setNewClientEmail(client.email.trim());
      }
    },
    [newClientKeywordsList, newClientNombre, newClientEmail]
  );

  const handleAssignTibClientToPortal = useCallback(
    (client: TibCatalogClient) => {
      if (isCreatingClient) return;
      const raw = cleanExactString(client.nombre);
      resetAddClientModalState();
      if (raw) {
        setNewClientNombre(raw);
        setNewClientKeywordsList([raw]);
      }
      if (client.email) {
        setNewClientEmail(client.email.trim());
      }
      setIsAddClientOpen(true);
    },
    [isCreatingClient, resetAddClientModalState]
  );

  const fetchTibCatalog = useCallback(async (searchQuery = '', page = 1) => {
    if (tibCatalogAbortRef.current) {
      tibCatalogAbortRef.current.abort();
    }
    const controller = new AbortController();
    tibCatalogAbortRef.current = controller;

    setIsLoadingTibCatalog(true);
    try {
      const limit = 15;
      const offset = (page - 1) * limit;
      const res = await authFetch(
        `/api/listado-amex?search=${encodeURIComponent(searchQuery.trim())}&limit=${limit}&offset=${offset}`,
        { signal: controller.signal }
      );
      const json = await res.json();
      if (res.ok) {
        setTibCatalogList(json.clientes || []);
        setTibCatalogTotal(json.total || 0);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.warn('Error al cargar catálogo TIB:', err);
    } finally {
      if (tibCatalogAbortRef.current === controller) {
        setIsLoadingTibCatalog(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!(isSuperadmin && configSubTab === 'tib')) {
      return;
    }
    const searchChanged = tibCatalogLastSearchRef.current !== tibCatalogSearch;
    const delay = searchChanged ? 280 : 0;

    const timer = setTimeout(() => {
      tibCatalogLastSearchRef.current = tibCatalogSearch;
      fetchTibCatalog(tibCatalogSearch, tibCatalogPage);
    }, delay);

    return () => clearTimeout(timer);
  }, [isSuperadmin, configSubTab, tibCatalogSearch, tibCatalogPage, fetchTibCatalog]);

  const assignedConsigneeMap = useMemo(() => {
    const map = new Map<string, { email: string; nombre_completo: string }>();
    for (const c of clientsList) {
      if (isSuperadminEmail(c.email) || c.activo === false) continue;
      const info = { email: c.email, nombre_completo: c.nombre_completo };
      if (Array.isArray(c.alias_palabras_clave)) {
        for (const alias of c.alias_palabras_clave) {
          const cleanAlias = cleanExactString(alias);
          if (cleanAlias && cleanAlias !== 'AMEX' && !map.has(cleanAlias)) {
            map.set(cleanAlias, info);
          }
        }
      }
    }
    return map;
  }, [clientsList]);

  const filteredClientsList = useMemo(() => {
    const normalizedQuery = normalizeSearchText(clientSearchQuery);
    if (!normalizedQuery) return clientsList;
    const terms = normalizedQuery.split(' ').filter(Boolean);

    return clientsList.filter((c) => {
      const searchable = normalizeSearchText(
        [
          c.nombre_completo,
          c.email,
          ...(Array.isArray(c.alias_palabras_clave) ? c.alias_palabras_clave : []),
          ...(Array.isArray(c.palabras_clave_grupo) ? c.palabras_clave_grupo : []),
        ].join(' ')
      );
      return terms.every((term) => searchable.includes(term));
    });
  }, [clientsList, clientSearchQuery]);

  const activeKeywordsClient = useMemo(
    () => (openKeywordsClientId ? clientsList.find((c) => c.id === openKeywordsClientId) || null : null),
    [openKeywordsClientId, clientsList]
  );

  if (!isSuperadmin) {
    return null;
  }

  return (
    <>
      <AdminConfigView
        clientsList={clientsList}
        filteredClientsList={filteredClientsList}
        isLoadingClients={isLoadingClients}
        staffList={staffList}
        isLoadingStaff={isLoadingStaff}
        onRefreshStaff={fetchStaffList}
        showToast={showToast}
        totalSystemCount={totalSystemCount}
        totalFilteredCount={totalSystemCount}
        isSyncingAll={isSyncingAll}
        configSubTab={configSubTab}
        setConfigSubTab={setConfigSubTab}
        clientSearchQuery={clientSearchQuery}
        setClientSearchQuery={setClientSearchQuery}
        resendNotice={resendNotice}
        setResendNotice={setResendNotice}
        resendingEmail={resendingEmail}
        isTogglingActiveId={isTogglingActiveId}
        isTogglingRotulosId={isTogglingRotulosId}
        togglingNotifKey={togglingNotifKey}
        nightlyDigestHora={nightlyDigestHora}
        nightlyDigestMinuto={nightlyDigestMinuto}
        isSavingDigestSchedule={isSavingDigestSchedule}
        openKeywordsClientId={openKeywordsClientId}
        tibCatalogSearch={tibCatalogSearch}
        setTibCatalogSearch={setTibCatalogSearch}
        tibCatalogList={tibCatalogList}
        tibCatalogTotal={tibCatalogTotal}
        isLoadingTibCatalog={isLoadingTibCatalog}
        tibCatalogPage={tibCatalogPage}
        setTibCatalogPage={setTibCatalogPage}
        assignedConsigneeMap={assignedConsigneeMap}
        onSelectTab={(tab) => {
          if (tab === 'warehouse') router.push('/warehouse');
          else if (tab === 'analiticas') router.push('/analiticas');
        }}
        onSyncAllFromTib={handleSyncAllFromTib}
        onOpenAddClientModal={() => {
          if (isCreatingClient) return;
          resetAddClientModalState();
          setIsAddClientOpen(true);
        }}
        onToggleKeywordsPopover={handleToggleKeywordsPopover}
        onRequestResetPassword={(c) => setClientToReset(c)}
        onToggleClientActive={handleToggleClientActive}
        onToggleClientRotulos={handleToggleClientRotulos}
        onToggleClientEmailNotif={handleToggleClientEmailNotif}
        onSaveNightlyDigestSchedule={handleSaveNightlyDigestSchedule}
        onRequestDeactivateClient={(c) => setClientToDeactivate(c)}
        onAssignTibClientToPortal={handleAssignTibClientToPortal}
        creationJob={creationJob}
        highlightedClientId={highlightedClientId}
        isCreatingClient={isCreatingClient}
        isResendingCreatedEmail={isResendingCreatedEmail}
        onDismissCreationJob={() => setCreationJob(null)}
        onRetryCreationJob={handleRetryCreationJob}
        onEditCreationJobInModal={handleEditCreationJobInModal}
        onResendCreatedClientEmail={handleResendCreatedClientEmail}
      />

      <AdminClientModals
        isAddClientOpen={isAddClientOpen}
        onCloseAddClientModal={handleCloseAddClientModal}
        existingClientEmails={existingClientEmails}
        newClientNombre={newClientNombre}
        setNewClientNombre={setNewClientNombre}
        newClientEmail={newClientEmail}
        setNewClientEmail={setNewClientEmail}
        newClientKeywordsList={newClientKeywordsList}
        setNewClientKeywordsList={setNewClientKeywordsList}
        newClientGroupKeywordsList={newClientGroupKeywordsList}
        setNewClientGroupKeywordsList={setNewClientGroupKeywordsList}
        newClientAccesoRotulos={newClientAccesoRotulos}
        setNewClientAccesoRotulos={setNewClientAccesoRotulos}
        newClientNotifRecibido={newClientNotifRecibido}
        setNewClientNotifRecibido={setNewClientNotifRecibido}
        newClientNotifEnviado={newClientNotifEnviado}
        setNewClientNotifEnviado={setNewClientNotifEnviado}
        newClientNotifEntregado={newClientNotifEntregado}
        setNewClientNotifEntregado={setNewClientNotifEntregado}
        nightlyDigestHora={nightlyDigestHora}
        nightlyDigestMinuto={nightlyDigestMinuto}
        isCreatingClient={isCreatingClient}
        createClientError={createClientError}
        onClearCreateFeedback={() => {
          setCreateClientError(null);
        }}
        handleCreateClientSubmit={handleCreateClientSubmit}
        isTibDropdownOpen={isTibDropdownOpen}
        setIsTibDropdownOpen={setIsTibDropdownOpen}
        handleToggleTibKeyword={handleToggleTibKeyword}
        tibCatalogTotal={tibCatalogTotal}
        onTibCatalogTotalUpdate={(total) => {
          if (total > 0) setTibCatalogTotal(total);
        }}
        assignedConsigneeMap={assignedConsigneeMap}
        clientToDeactivate={clientToDeactivate}
        setClientToDeactivate={setClientToDeactivate}
        isTogglingActiveId={isTogglingActiveId}
        handleToggleClientActive={handleToggleClientActive}
        activeKeywordsClient={activeKeywordsClient}
        keywordsPopoverStyle={keywordsPopoverStyle}
        keywordsPopoverRef={keywordsPopoverRef}
        onCloseKeywordsPopover={() => {
          setOpenKeywordsClientId(null);
          setKeywordsPopoverStyle(null);
        }}
        clientToReset={clientToReset}
        setClientToReset={setClientToReset}
        resendingEmail={resendingEmail}
        handleResetPassword={handleResetPassword}
      />
    </>
  );
}
