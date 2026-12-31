'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  ShieldCheck,
  UserPlus,
  KeyRound,
  Tag,
  CheckCircle2,
  AlertCircle,
  Ban,
  Plus,
  Mail,
  ArrowRight,
  Tags,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import { cleanExactString } from '@/lib/portal/keywords';
import { isImeComposingEvent } from '@/lib/portal/keyboard';
import { BLOCKED_GROUP_KEYWORDS } from '@/lib/portal/matching';
import { formatPeruTimeLabel } from '@/lib/portal/emailNotifications';
import { validateClientCreationDraft } from '@/lib/portal/clientCreation';
import { ClientePortalItem, KeywordsPopoverStyle, TibCatalogClient } from '@/lib/portal/types';
import NativeModalDialog from '@/components/ui/NativeModalDialog';
import TibConsigneeSearchInput from './TibConsigneeSearchInput';
import MatchingPreviewBox from './MatchingPreviewBox';

export interface AdminClientModalsProps {
  isAddClientOpen: boolean;
  onCloseAddClientModal: () => void;
  existingClientEmails: string[];
  newClientNombre: string;
  setNewClientNombre: React.Dispatch<React.SetStateAction<string>>;
  newClientEmail: string;
  setNewClientEmail: React.Dispatch<React.SetStateAction<string>>;
  newClientKeywordsList: string[];
  setNewClientKeywordsList: React.Dispatch<React.SetStateAction<string[]>>;
  newClientGroupKeywordsList: string[];
  setNewClientGroupKeywordsList: React.Dispatch<React.SetStateAction<string[]>>;
  newClientAccesoRotulos: boolean;
  setNewClientAccesoRotulos: React.Dispatch<React.SetStateAction<boolean>>;
  newClientNotifRecibido: boolean;
  setNewClientNotifRecibido: React.Dispatch<React.SetStateAction<boolean>>;
  newClientNotifEnviado: boolean;
  setNewClientNotifEnviado: React.Dispatch<React.SetStateAction<boolean>>;
  newClientNotifEntregado: boolean;
  setNewClientNotifEntregado: React.Dispatch<React.SetStateAction<boolean>>;
  nightlyDigestHora: number;
  nightlyDigestMinuto: 0 | 30;
  isCreatingClient: boolean;
  createClientError: string | null;
  onClearCreateFeedback: () => void;
  handleCreateClientSubmit: (exactKeywordsToSubmit: string[], groupKeywordsToSubmit: string[]) => void | Promise<void>;
  isTibDropdownOpen: boolean;
  setIsTibDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleToggleTibKeyword: (client: TibCatalogClient) => void;
  tibCatalogTotal: number;
  onTibCatalogTotalUpdate: (total: number) => void;
  assignedConsigneeMap: Map<string, { email: string; nombre_completo: string }>;
  clientToDeactivate: ClientePortalItem | null;
  setClientToDeactivate: React.Dispatch<React.SetStateAction<ClientePortalItem | null>>;
  isTogglingActiveId: string | null;
  handleToggleClientActive: (clientId: string, targetActive: boolean) => void;
  activeKeywordsClient: ClientePortalItem | null;
  keywordsPopoverStyle: KeywordsPopoverStyle | null;
  keywordsPopoverRef: React.RefObject<HTMLDivElement | null>;
  onCloseKeywordsPopover: () => void;
  clientToReset: ClientePortalItem | null;
  setClientToReset: React.Dispatch<React.SetStateAction<ClientePortalItem | null>>;
  resendingEmail: string | null;
  handleResetPassword: (email: string) => void;
}

function parseKeywordsBatch(rawText: string): string[] {
  return rawText
    .split(',')
    .map((k) => cleanExactString(k))
    .filter(Boolean);
}

function SectionBadge({ num, color = '#ff5722', bg = '#fff7ed', border = '#fed7aa' }: { num: string; color?: string; bg?: string; border?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: '22px',
        height: '22px',
        borderRadius: '7px',
        backgroundColor: bg,
        border: `1px solid ${border}`,
        color,
        fontSize: '11px',
        fontWeight: 800,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {num}
    </span>
  );
}

export default function AdminClientModals({
  isAddClientOpen,
  onCloseAddClientModal,
  existingClientEmails,
  newClientNombre,
  setNewClientNombre,
  newClientEmail,
  setNewClientEmail,
  newClientKeywordsList,
  setNewClientKeywordsList,
  newClientGroupKeywordsList,
  setNewClientGroupKeywordsList,
  newClientAccesoRotulos,
  setNewClientAccesoRotulos,
  newClientNotifRecibido,
  setNewClientNotifRecibido,
  newClientNotifEnviado,
  setNewClientNotifEnviado,
  newClientNotifEntregado,
  setNewClientNotifEntregado,
  nightlyDigestHora,
  nightlyDigestMinuto,
  isCreatingClient,
  createClientError,
  onClearCreateFeedback,
  handleCreateClientSubmit,
  isTibDropdownOpen,
  setIsTibDropdownOpen,
  handleToggleTibKeyword,
  tibCatalogTotal,
  onTibCatalogTotalUpdate,
  assignedConsigneeMap,
  clientToDeactivate,
  setClientToDeactivate,
  isTogglingActiveId,
  handleToggleClientActive,
  activeKeywordsClient,
  keywordsPopoverStyle,
  keywordsPopoverRef,
  onCloseKeywordsPopover,
  clientToReset,
  setClientToReset,
  resendingEmail,
  handleResetPassword,
}: AdminClientModalsProps) {
  const [manualKeywordInput, setManualKeywordInput] = useState('');
  const [groupKeywordInput, setGroupKeywordInput] = useState('');
  const [groupInputHint, setGroupInputHint] = useState<string | null>(null);
  const [showAgencySection, setShowAgencySection] = useState(false);
  const [searchResetSignal, setSearchResetSignal] = useState(0);
  const [touchedNombre, setTouchedNombre] = useState(false);
  const [touchedEmail, setTouchedEmail] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const modalBodyRef = useRef<HTMLDivElement | null>(null);
  const nombreInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  const validation = useMemo(
    () =>
      validateClientCreationDraft(
        { nombre_completo: newClientNombre, email: newClientEmail },
        existingClientEmails
      ),
    [newClientNombre, newClientEmail, existingClientEmails]
  );

  // Enfocar automáticamente el campo pertinente al abrir el modal sin desplegar el buscador TIB
  useEffect(() => {
    if (!isAddClientOpen) {
      setManualKeywordInput('');
      setGroupKeywordInput('');
      setGroupInputHint(null);
      setShowAgencySection(false);
      setTouchedNombre(false);
      setTouchedEmail(false);
      setSubmitAttempted(false);
      setSearchResetSignal((prev) => prev + 1);
      return;
    }
    if (newClientGroupKeywordsList.length > 0) {
      setShowAgencySection(true);
    }
    const timer = setTimeout(() => {
      if (newClientNombre.trim() && !newClientEmail.trim()) {
        emailInputRef.current?.focus();
      } else {
        nombreInputRef.current?.focus();
      }
    }, 40);
    return () => clearTimeout(timer);
    // Solo al abrir el modal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAddClientOpen]);

  useEffect(() => {
    if (createClientError) {
      modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [createClientError]);

  const handleAddManualKeywords = (rawText = manualKeywordInput) => {
    const parsed = parseKeywordsBatch(rawText);
    if (parsed.length === 0) return;

    setNewClientKeywordsList((prev) => {
      const next = [...prev];
      for (const kw of parsed) {
        if (kw.length >= 2 && kw !== 'AMEX' && !next.includes(kw)) {
          next.push(kw);
        }
      }
      return next;
    });
    setManualKeywordInput('');
  };

  const handleAddGroupKeywords = (rawText = groupKeywordInput) => {
    const parsed = parseKeywordsBatch(rawText);
    if (parsed.length === 0) return;

    const valid: string[] = [];
    const rejected: string[] = [];
    for (const kw of parsed) {
      if (kw.length < 3 || BLOCKED_GROUP_KEYWORDS.has(kw)) {
        rejected.push(kw);
      } else {
        valid.push(kw);
      }
    }

    if (rejected.length > 0) {
      setGroupInputHint(
        `Ignorado (${rejected.join(', ')}): las siglas de agencia requieren mínimo 3 letras y no pueden ser genéricas como AMEX.`
      );
    } else {
      setGroupInputHint(null);
    }

    if (valid.length > 0) {
      setNewClientGroupKeywordsList((prev) => {
        const next = [...prev];
        for (const kw of valid) {
          if (!next.includes(kw)) next.push(kw);
        }
        return next;
      });
    }
    setGroupKeywordInput('');
  };

  const handleRemoveKeywordChip = (idxToRemove: number) => {
    setNewClientKeywordsList((prev) => prev.filter((_, idx) => idx !== idxToRemove));
  };

  const handleRemoveGroupKeywordChip = (idxToRemove: number) => {
    setNewClientGroupKeywordsList((prev) => prev.filter((_, idx) => idx !== idxToRemove));
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingClient) return;

    setSubmitAttempted(true);
    setTouchedNombre(true);
    setTouchedEmail(true);

    if (!validation.valid) {
      if (validation.nombreError) {
        nombreInputRef.current?.focus();
      } else if (validation.emailError) {
        emailInputRef.current?.focus();
      }
      modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const pendingExact = parseKeywordsBatch(manualKeywordInput).filter((k) => k.length >= 2 && k !== 'AMEX');
    const mergedExact = [...newClientKeywordsList];
    for (const kw of pendingExact) {
      if (!mergedExact.includes(kw)) mergedExact.push(kw);
    }
    if (pendingExact.length > 0) {
      setNewClientKeywordsList(mergedExact);
      setManualKeywordInput('');
    }

    const pendingGroup = parseKeywordsBatch(groupKeywordInput).filter(
      (k) => k.length >= 3 && !BLOCKED_GROUP_KEYWORDS.has(k)
    );
    const mergedGroup = [...newClientGroupKeywordsList];
    for (const kw of pendingGroup) {
      if (!mergedGroup.includes(kw)) mergedGroup.push(kw);
    }
    if (pendingGroup.length > 0) {
      setNewClientGroupKeywordsList(mergedGroup);
      setGroupKeywordInput('');
    }

    setIsTibDropdownOpen(false);
    await handleCreateClientSubmit(mergedExact, mergedGroup);
  };

  const hasUnsavedDraft = Boolean(
    newClientNombre.trim() ||
      newClientEmail.trim() ||
      newClientKeywordsList.length > 0 ||
      newClientGroupKeywordsList.length > 0 ||
      manualKeywordInput.trim() ||
      groupKeywordInput.trim()
  );

  const showNombreError = Boolean((touchedNombre || submitAttempted) && validation.nombreError);
  const showEmailError = Boolean(
    validation.isDuplicateEmail || ((touchedEmail || submitAttempted) && validation.emailError)
  );
  const showEmailValid = Boolean(newClientEmail.trim() && !validation.emailError);

  const activeAlertLabels = [
    newClientNotifRecibido ? 'Recibido' : null,
    newClientNotifEnviado ? 'Enviado' : null,
    newClientNotifEntregado ? 'Entregado' : null,
  ].filter(Boolean) as string[];

  const totalRulesCount = newClientKeywordsList.length + newClientGroupKeywordsList.length;
  const fallbackPreviewName = cleanExactString(newClientNombre);

  const isDeactivatingClient = Boolean(clientToDeactivate && isTogglingActiveId === clientToDeactivate.id);
  const isSendingReset = Boolean(clientToReset && resendingEmail === clientToReset.email);

  return (
    <>
      {/* Modal Panorámico de Agregar Usuario Cliente (Solo Superadmin) */}
      <NativeModalDialog
        open={isAddClientOpen}
        onClose={() => {
          if (isCreatingClient) return;
          setIsTibDropdownOpen(false);
          onCloseAddClientModal();
        }}
        ariaLabelledBy="add-client-modal-title"
        preventClose={isCreatingClient || isTibDropdownOpen}
        closeOnBackdropClick={!isTibDropdownOpen && !hasUnsavedDraft}
        maxWidth="920px"
        borderRadius="16px"
        panelStyle={{
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
        }}
      >
        {/* Cabecera fija del modal */}
        <div
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 22px',
            borderBottom: '1px solid #e2e8f0',
            gap: '12px',
            backgroundColor: '#ffffff',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '11px',
                background: 'linear-gradient(135deg, #ff5722 0%, #ea580c 100%)',
                boxShadow: '0 4px 12px rgba(255, 87, 34, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                flexShrink: 0,
              }}
            >
              <UserPlus style={{ width: '20px', height: '20px' }} aria-hidden="true" />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3
                id="add-client-modal-title"
                style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', margin: 0, letterSpacing: '-0.2px' }}
              >
                Agregar Usuario Cliente al Portal
              </h3>
              <span style={{ fontSize: '12px', color: '#64748b', display: 'block', marginTop: '1px' }}>
                Configura identidad, alertas y reglas TIB. Al guardar, el modal se cierra y verás el progreso en vivo.
              </span>
            </div>
          </div>
          <button
            type="button"
            disabled={isCreatingClient}
            onClick={onCloseAddClientModal}
            aria-label="Cerrar modal"
            className="amex-focus-ring"
            style={{
              minWidth: '36px',
              minHeight: '36px',
              padding: '6px',
              borderRadius: '9px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc',
              color: '#64748b',
              cursor: isCreatingClient ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <X style={{ width: '17px', height: '17px' }} aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleFormSubmit}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
        >
          {/* Cuerpo panorámico scrolleable */}
          <div
            ref={modalBodyRef}
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              padding: '18px 22px',
              backgroundColor: '#f8fafc',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            {createClientError && (
              <div
                role="alert"
                style={{
                  padding: '11px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '9px',
                }}
              >
                <AlertCircle style={{ width: '17px', height: '17px', color: '#ef4444', flexShrink: 0, marginTop: '1px' }} aria-hidden="true" />
                <span style={{ flex: 1 }}>{createClientError}</span>
              </div>
            )}

            <div className="amex-client-modal-grid">
              {/* COLUMNA IZQUIERDA: Identidad + Permisos y Alertas */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {/* Bloque 1: Identidad y Acceso */}
                <div
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '15px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <SectionBadge num="1" />
                    <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                      Datos del Cliente
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="new-client-nombre"
                      style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '5px' }}
                    >
                      Nombre Completo o Empresa (Consignatario en Guías) *
                    </label>
                    <input
                      id="new-client-nombre"
                      ref={nombreInputRef}
                      type="text"
                      required
                      aria-invalid={showNombreError}
                      aria-describedby={showNombreError ? 'new-client-nombre-error' : 'new-client-nombre-hint'}
                      autoComplete="name"
                      disabled={isCreatingClient}
                      value={newClientNombre}
                      onBlur={() => setTouchedNombre(true)}
                      onChange={(e) => {
                        setNewClientNombre(e.target.value);
                        if (createClientError) onClearCreateFeedback();
                      }}
                      placeholder="Ej: AMEX JANIRA AMEX o JANIRA PAREDES"
                      className="amex-input"
                      style={{
                        width: '100%',
                        height: '40px',
                        padding: '0 12px',
                        borderRadius: '8px',
                        border: `1px solid ${showNombreError ? '#ef4444' : '#cbd5e1'}`,
                        fontSize: '13px',
                        color: '#0f172a',
                        backgroundColor: showNombreError ? '#fef2f2' : '#ffffff',
                      }}
                    />
                    {showNombreError ? (
                      <span
                        id="new-client-nombre-error"
                        role="alert"
                        style={{
                          fontSize: '11.5px',
                          color: '#dc2626',
                          fontWeight: 600,
                          marginTop: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <AlertCircle style={{ width: '12px', height: '12px', flexShrink: 0 }} aria-hidden="true" />
                        <span>{validation.nombreError}</span>
                      </span>
                    ) : (
                      <span id="new-client-nombre-hint" style={{ fontSize: '11px', color: '#64748b', marginTop: '4px', display: 'block' }}>
                        Debe coincidir con el nombre con el que llegan los paquetes a Miami/Lince.
                      </span>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="new-client-email"
                      style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '5px' }}
                    >
                      Correo Electrónico del Cliente *
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        id="new-client-email"
                        ref={emailInputRef}
                        type="email"
                        required
                        aria-invalid={showEmailError}
                        aria-describedby={showEmailError ? 'new-client-email-error' : undefined}
                        autoComplete="email"
                        spellCheck={false}
                        autoCorrect="off"
                        autoCapitalize="none"
                        disabled={isCreatingClient}
                        value={newClientEmail}
                        onBlur={() => setTouchedEmail(true)}
                        onChange={(e) => {
                          setNewClientEmail(e.target.value);
                          if (createClientError) onClearCreateFeedback();
                        }}
                        placeholder="cliente@gmail.com"
                        className="amex-input"
                        style={{
                          width: '100%',
                          height: '40px',
                          padding: '0 36px 0 12px',
                          borderRadius: '8px',
                          border: `1px solid ${showEmailError ? '#ef4444' : showEmailValid ? '#10b981' : '#cbd5e1'}`,
                          fontSize: '13px',
                          color: '#0f172a',
                          backgroundColor: showEmailError ? '#fef2f2' : '#ffffff',
                        }}
                      />
                      {showEmailValid && (
                        <CheckCircle2
                          aria-hidden="true"
                          style={{
                            width: '16px',
                            height: '16px',
                            color: '#10b981',
                            position: 'absolute',
                            right: '11px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                      {showEmailError && (
                        <AlertCircle
                          aria-hidden="true"
                          style={{
                            width: '16px',
                            height: '16px',
                            color: '#ef4444',
                            position: 'absolute',
                            right: '11px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                    </div>
                    {showEmailError && (
                      <span
                        id="new-client-email-error"
                        role="alert"
                        style={{
                          fontSize: '11.5px',
                          color: '#dc2626',
                          fontWeight: 600,
                          marginTop: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <span>{validation.emailError}</span>
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      backgroundColor: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      borderRadius: '9px',
                      padding: '9px 11px',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '8px',
                    }}
                  >
                    <ShieldCheck style={{ width: '16px', height: '16px', color: '#16a34a', flexShrink: 0, marginTop: '1px' }} aria-hidden="true" />
                    <div style={{ fontSize: '11.5px', color: '#166534', lineHeight: 1.4 }}>
                      <strong>Activación automática sin contraseña:</strong> AMEX enviará un correo oficial con enlace seguro para que el cliente defina su clave.
                    </div>
                  </div>
                </div>

                {/* Bloque 2: Permisos y Alertas Email */}
                <div
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '15px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <SectionBadge num="2" color="#0284c7" bg="#f0f9ff" border="#bae6fd" />
                    <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                      Módulos y Alertas Automáticas
                    </span>
                  </div>

                  {/* Switch moderno: Rótulos y Boletas */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={newClientAccesoRotulos}
                    disabled={isCreatingClient}
                    onClick={() => setNewClientAccesoRotulos((prev) => !prev)}
                    className="amex-focus-ring"
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      backgroundColor: newClientAccesoRotulos ? '#ecfdf5' : '#f8fafc',
                      border: `1px solid ${newClientAccesoRotulos ? '#86efac' : '#e2e8f0'}`,
                      cursor: isCreatingClient ? 'not-allowed' : 'pointer',
                      transition: 'background-color 0.15s ease, border-color 0.15s ease',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'flex-start', gap: '9px', minWidth: 0 }}>
                      <Tags
                        style={{
                          width: '15px',
                          height: '15px',
                          color: newClientAccesoRotulos ? '#059669' : '#64748b',
                          flexShrink: 0,
                          marginTop: '2px',
                        }}
                        aria-hidden="true"
                      />
                      <span style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: 700, color: newClientAccesoRotulos ? '#065f46' : '#1e293b' }}>
                          Módulo &quot;Rótulos y Boletas&quot;
                        </span>
                        <span style={{ fontSize: '11px', color: newClientAccesoRotulos ? '#047857' : '#64748b', lineHeight: 1.3 }}>
                          {newClientAccesoRotulos
                            ? 'Habilitado: el cliente podrá ver y crear avisos de despacho.'
                            : 'Oculto por defecto. Actívalo solo si requiere avisos de despacho.'}
                        </span>
                      </span>
                    </span>

                    <span
                      aria-hidden="true"
                      style={{
                        width: '38px',
                        height: '22px',
                        borderRadius: '999px',
                        backgroundColor: newClientAccesoRotulos ? '#10b981' : '#cbd5e1',
                        padding: '2px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: newClientAccesoRotulos ? 'flex-end' : 'flex-start',
                        flexShrink: 0,
                        transition: 'background-color 0.15s ease',
                      }}
                    >
                      <span
                        style={{
                          width: '18px',
                          height: '18px',
                          borderRadius: '50%',
                          backgroundColor: '#ffffff',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                        }}
                      />
                    </span>
                  </button>

                  {/* Alertas automáticas por correo */}
                  <div
                    style={{
                      padding: '11px 12px',
                      borderRadius: '10px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Mail style={{ width: '14px', height: '14px', color: '#0284c7', flexShrink: 0 }} aria-hidden="true" />
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b' }}>
                          Alertas automáticas por correo
                        </span>
                      </div>
                      <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748b' }}>
                        {activeAlertLabels.length}/3 activas
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '7px' }}>
                      {[
                        {
                          label: 'Recibido',
                          sub: 'Tiempo real',
                          active: newClientNotifRecibido,
                          toggle: () => setNewClientNotifRecibido((v) => !v),
                          activeBg: '#fff7ed',
                          activeBorder: '#fdba74',
                          activeText: '#c2410c',
                          dot: '#ea580c',
                        },
                        {
                          label: 'Enviado',
                          sub: 'Nocturno',
                          active: newClientNotifEnviado,
                          toggle: () => setNewClientNotifEnviado((v) => !v),
                          activeBg: '#eff6ff',
                          activeBorder: '#93c5fd',
                          activeText: '#1d4ed8',
                          dot: '#2563eb',
                        },
                        {
                          label: 'Entregado',
                          sub: 'Nocturno',
                          active: newClientNotifEntregado,
                          toggle: () => setNewClientNotifEntregado((v) => !v),
                          activeBg: '#ecfdf5',
                          activeBorder: '#86efac',
                          activeText: '#047857',
                          dot: '#059669',
                        },
                      ].map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          role="switch"
                          aria-checked={item.active}
                          disabled={isCreatingClient}
                          onClick={item.toggle}
                          className="amex-focus-ring"
                          style={{
                            padding: '8px 8px',
                            borderRadius: '9px',
                            border: `1px solid ${item.active ? item.activeBorder : '#cbd5e1'}`,
                            backgroundColor: item.active ? item.activeBg : '#ffffff',
                            color: item.active ? item.activeText : '#475569',
                            cursor: isCreatingClient ? 'not-allowed' : 'pointer',
                            textAlign: 'left',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '2px',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                            <span style={{ fontSize: '11.5px', fontWeight: 800 }}>{item.label}</span>
                            <span
                              aria-hidden="true"
                              style={{
                                width: '8px',
                                height: '8px',
                                borderRadius: '50%',
                                backgroundColor: item.active ? item.dot : '#cbd5e1',
                                flexShrink: 0,
                              }}
                            />
                          </span>
                          <span style={{ fontSize: '10px', fontWeight: 600, opacity: 0.85 }}>{item.sub}</span>
                        </button>
                      ))}
                    </div>

                    <span style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.35 }}>
                      <strong>Enviado</strong> y <strong>Entregado</strong> se consolidan a las{' '}
                      <strong>{formatPeruTimeLabel(nightlyDigestHora, nightlyDigestMinuto)}</strong> (Hora Perú).
                    </span>
                  </div>
                </div>
              </div>

              {/* COLUMNA DERECHA: Matching de Paquetes TIB + Simulador en Vivo */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '15px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '11px',
                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <SectionBadge num="3" />
                      <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                        Matching de Paquetes TIB
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: '11px',
                        color: '#c2410c',
                        backgroundColor: '#fff7ed',
                        border: '1px solid #fed7aa',
                        borderRadius: '999px',
                        padding: '2px 9px',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Search style={{ width: '11px', height: '11px' }} aria-hidden="true" />
                      {tibCatalogTotal > 0
                        ? `${tibCatalogTotal.toLocaleString()} en catálogo TIB`
                        : 'Catálogo TIB en vivo'}
                    </span>
                  </div>

                  {/* Buscador dedicado */}
                  <TibConsigneeSearchInput
                    selectedKeywords={newClientKeywordsList}
                    assignedConsigneeMap={assignedConsigneeMap}
                    tibTotalCount={tibCatalogTotal}
                    isOpen={isTibDropdownOpen}
                    setIsOpen={setIsTibDropdownOpen}
                    onToggleConsignee={handleToggleTibKeyword}
                    onTotalCountUpdate={onTibCatalogTotalUpdate}
                    disabled={isCreatingClient}
                    resetSignal={searchResetSignal}
                  />

                  {/* Chips seleccionados */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: 700, color: '#475569' }}>
                        <Tag style={{ width: '12px', height: '12px', color: '#ff5722' }} aria-hidden="true" />
                        <span>Consignatarios exactos ({newClientKeywordsList.length})</span>
                      </span>
                      {newClientKeywordsList.length > 0 && (
                        <button
                          type="button"
                          disabled={isCreatingClient}
                          onClick={() => setNewClientKeywordsList([])}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#64748b',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          Limpiar
                        </button>
                      )}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px',
                        minHeight: '42px',
                        padding: '8px 10px',
                        backgroundColor: '#f8fafc',
                        borderRadius: '9px',
                        border: '1px solid #e2e8f0',
                        alignItems: 'center',
                      }}
                    >
                      {newClientKeywordsList.length === 0 ? (
                        fallbackPreviewName ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '3px 9px',
                              borderRadius: '6px',
                              border: '1px dashed #cbd5e1',
                              backgroundColor: '#ffffff',
                              color: '#475569',
                              fontSize: '11.5px',
                              fontWeight: 600,
                            }}
                          >
                            <span style={{ color: '#94a3b8', fontWeight: 700 }}>Automático:</span>
                            <span>{fallbackPreviewName}</span>
                          </span>
                        ) : (
                          <span style={{ fontSize: '11.5px', color: '#94a3b8', fontStyle: 'italic' }}>
                            Sin variaciones todavía (si lo dejas vacío se usará el Nombre Completo).
                          </span>
                        )
                      ) : (
                        newClientKeywordsList.map((kw, idx) => (
                          <span
                            key={kw}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              backgroundColor: '#fff7ed',
                              color: '#c2410c',
                              border: '1px solid #fed7aa',
                              borderRadius: '6px',
                              padding: '3px 8px',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              wordBreak: 'break-word',
                            }}
                          >
                            <span>{kw}</span>
                            <button
                              type="button"
                              disabled={isCreatingClient}
                              onClick={() => handleRemoveKeywordChip(idx)}
                              aria-label={`Quitar variación ${kw}`}
                              className="amex-focus-ring"
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#c2410c',
                                cursor: 'pointer',
                                padding: '1px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                borderRadius: '4px',
                              }}
                            >
                              <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Entrada manual de variaciones adicionales */}
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      aria-label="Añadir variación manual de consignatario"
                      autoComplete="off"
                      spellCheck={false}
                      autoCorrect="off"
                      autoCapitalize="none"
                      disabled={isCreatingClient}
                      value={manualKeywordInput}
                      onChange={(e) => setManualKeywordInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (isImeComposingEvent(e)) return;
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          handleAddManualKeywords();
                        }
                      }}
                      placeholder="Añadir variación manual (Enter o coma)..."
                      className="amex-input"
                      style={{
                        flex: '1 1 200px',
                        minWidth: 0,
                        height: '36px',
                        padding: '0 10px',
                        borderRadius: '7px',
                        border: '1px solid #cbd5e1',
                        fontSize: '12px',
                        color: '#0f172a',
                        backgroundColor: '#ffffff',
                      }}
                    />
                    <button
                      type="button"
                      disabled={isCreatingClient || !manualKeywordInput.trim()}
                      onClick={() => handleAddManualKeywords()}
                      className="amex-focus-ring"
                      style={{
                        height: '36px',
                        padding: '0 12px',
                        borderRadius: '7px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: manualKeywordInput.trim() ? '#0f172a' : '#f1f5f9',
                        color: manualKeywordInput.trim() ? '#ffffff' : '#94a3b8',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: manualKeywordInput.trim() && !isCreatingClient ? 'pointer' : 'not-allowed',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Plus style={{ width: '13px', height: '13px' }} aria-hidden="true" />
                      <span>Añadir</span>
                    </button>
                  </div>

                  <span style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.35 }}>
                    Coincidencia <strong>exacta</strong> del nombre del consignatario (evita cruces con homónimos).
                  </span>

                  {/* Acordeón: Siglas / Prefijos de Agencia */}
                  <div
                    style={{
                      backgroundColor: '#faf5ff',
                      border: '1px solid #e9d5ff',
                      borderRadius: '9px',
                      overflow: 'hidden',
                    }}
                  >
                    <button
                      type="button"
                      aria-expanded={showAgencySection || newClientGroupKeywordsList.length > 0}
                      onClick={() => setShowAgencySection((v) => !v)}
                      className="amex-focus-ring"
                      style={{
                        width: '100%',
                        background: 'none',
                        border: 'none',
                        padding: '9px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#6d28d9' }}>
                        Siglas / Prefijos de Agencia — Couriers (Opcional)
                        {newClientGroupKeywordsList.length > 0 ? ` (${newClientGroupKeywordsList.length})` : ''}
                      </span>
                      <ChevronDown
                        aria-hidden="true"
                        style={{
                          width: '14px',
                          height: '14px',
                          color: '#7c3aed',
                          transform: showAgencySection || newClientGroupKeywordsList.length > 0 ? 'rotate(180deg)' : 'none',
                          transition: 'transform 0.15s ease',
                          flexShrink: 0,
                        }}
                      />
                    </button>

                    {(showAgencySection || newClientGroupKeywordsList.length > 0) && (
                      <div
                        style={{
                          borderTop: '1px solid #e9d5ff',
                          padding: '9px 12px 11px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                        }}
                      >
                        <p style={{ margin: 0, fontSize: '11px', color: '#5b21b6', lineHeight: 1.4 }}>
                          Solo para agencias/couriers (ej. <strong>RUTA</strong>, <strong>AMC</strong>, <strong>MDS</strong>). Busca por <strong>palabra completa</strong>.
                        </p>

                        {newClientGroupKeywordsList.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            {newClientGroupKeywordsList.map((kw, idx) => (
                              <span
                                key={kw}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  backgroundColor: '#f3e8ff',
                                  color: '#6b21a8',
                                  border: '1px solid #d8b4fe',
                                  borderRadius: '6px',
                                  padding: '3px 8px',
                                  fontSize: '11.5px',
                                  fontWeight: 700,
                                }}
                              >
                                <span>Sigla: {kw}</span>
                                <button
                                  type="button"
                                  disabled={isCreatingClient}
                                  onClick={() => handleRemoveGroupKeywordChip(idx)}
                                  aria-label={`Quitar sigla ${kw}`}
                                  className="amex-focus-ring"
                                  style={{ background: 'none', border: 'none', color: '#6b21a8', cursor: 'pointer', padding: '1px', display: 'inline-flex', borderRadius: '4px' }}
                                >
                                  <X style={{ width: '12px', height: '12px' }} aria-hidden="true" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}

                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <input
                            type="text"
                            aria-label="Añadir sigla o prefijo de agencia"
                            autoComplete="off"
                            spellCheck={false}
                            autoCorrect="off"
                            autoCapitalize="none"
                            disabled={isCreatingClient}
                            value={groupKeywordInput}
                            onChange={(e) => setGroupKeywordInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (isImeComposingEvent(e)) return;
                              if (e.key === 'Enter' || e.key === ',') {
                                e.preventDefault();
                                handleAddGroupKeywords();
                              }
                            }}
                            placeholder="Ej: RUTA, AMC, MDS (mín. 3 letras)..."
                            className="amex-input"
                            style={{
                              flex: '1 1 180px',
                              minWidth: 0,
                              height: '34px',
                              padding: '0 10px',
                              borderRadius: '6px',
                              border: '1px solid #d8b4fe',
                              fontSize: '12px',
                              backgroundColor: '#ffffff',
                            }}
                          />
                          <button
                            type="button"
                            disabled={isCreatingClient || !groupKeywordInput.trim()}
                            onClick={() => handleAddGroupKeywords()}
                            className="amex-focus-ring"
                            style={{
                              height: '34px',
                              padding: '0 11px',
                              borderRadius: '6px',
                              border: 'none',
                              backgroundColor: groupKeywordInput.trim() ? '#7c3aed' : '#ede9fe',
                              color: groupKeywordInput.trim() ? '#ffffff' : '#a78bfa',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: groupKeywordInput.trim() && !isCreatingClient ? 'pointer' : 'not-allowed',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <Plus style={{ width: '13px', height: '13px' }} aria-hidden="true" />
                            <span>Añadir sigla</span>
                          </button>
                        </div>

                        {groupInputHint && (
                          <div style={{ fontSize: '11px', color: '#b45309', fontWeight: 600 }}>
                            {groupInputHint}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Simulador de impacto en vivo */}
                <MatchingPreviewBox
                  compact
                  exactConsignees={newClientKeywordsList}
                  groupKeywords={newClientGroupKeywordsList}
                  fallbackNombre={newClientNombre}
                  applyFallbackWhenEmpty
                />
              </div>
            </div>
          </div>

          {/* Pie fijo inteligente */}
          <div
            style={{
              flexShrink: 0,
              padding: '13px 22px',
              borderTop: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            {/* Resumen en vivo de configuración */}
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', minWidth: 0 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 9px',
                  borderRadius: '999px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  color: '#334155',
                  fontSize: '11px',
                  fontWeight: 700,
                }}
              >
                <Sparkles style={{ width: '11px', height: '11px', color: '#ff5722' }} aria-hidden="true" />
                <span>
                  {totalRulesCount > 0
                    ? `${totalRulesCount} ${totalRulesCount === 1 ? 'regla' : 'reglas'} TIB`
                    : 'Regla automática por nombre'}
                </span>
              </span>

              <span
                style={{
                  padding: '4px 9px',
                  borderRadius: '999px',
                  backgroundColor: activeAlertLabels.length > 0 ? '#eff6ff' : '#f8fafc',
                  border: `1px solid ${activeAlertLabels.length > 0 ? '#bfdbfe' : '#e2e8f0'}`,
                  color: activeAlertLabels.length > 0 ? '#1d4ed8' : '#64748b',
                  fontSize: '11px',
                  fontWeight: 700,
                }}
              >
                {activeAlertLabels.length > 0
                  ? `Email: ${activeAlertLabels.join(' · ')}`
                  : 'Sin alertas email'}
              </span>

              {newClientAccesoRotulos && (
                <span
                  style={{
                    padding: '4px 9px',
                    borderRadius: '999px',
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#047857',
                    fontSize: '11px',
                    fontWeight: 700,
                  }}
                >
                  Rótulos activo
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginLeft: 'auto' }}>
              <button
                type="button"
                disabled={isCreatingClient}
                onClick={onCloseAddClientModal}
                className="amex-focus-ring"
                style={{
                  minHeight: '40px',
                  padding: '8px 16px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: isCreatingClient ? 'not-allowed' : 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isCreatingClient || validation.isDuplicateEmail}
                className="amex-focus-ring"
                style={{
                  minHeight: '40px',
                  padding: '8px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  background:
                    isCreatingClient || validation.isDuplicateEmail
                      ? '#94a3b8'
                      : 'linear-gradient(135deg, #ff5722 0%, #ea580c 100%)',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: isCreatingClient || validation.isDuplicateEmail ? 'not-allowed' : 'pointer',
                  boxShadow:
                    isCreatingClient || validation.isDuplicateEmail
                      ? 'none'
                      : '0 4px 12px rgba(255, 87, 34, 0.32)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                }}
              >
                <span>Guardar y Vincular Paquetes</span>
                <ArrowRight style={{ width: '15px', height: '15px' }} aria-hidden="true" />
              </button>
            </div>
          </div>
        </form>
      </NativeModalDialog>

      {/* Modal Confirmación de Desactivación de Cuenta */}
      <NativeModalDialog
        open={Boolean(clientToDeactivate)}
        onClose={() => {
          if (!isDeactivatingClient) {
            setClientToDeactivate(null);
          }
        }}
        ariaLabelledBy="deactivate-client-modal-title"
        preventClose={isDeactivatingClient}
        maxWidth="460px"
        borderRadius="14px"
        padding="24px"
      >
        {clientToDeactivate && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  backgroundColor: '#fee2e2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#dc2626',
                  flexShrink: 0,
                }}
              >
                <Ban style={{ width: '22px', height: '22px' }} aria-hidden="true" />
              </div>
              <div>
                <h3 id="deactivate-client-modal-title" style={{ fontSize: '16px', fontWeight: 800, color: '#111827', margin: 0 }}>
                  Desactivar Cuenta de Cliente
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#6b7280' }}>
                  Restricción inmediata de acceso al portal
                </p>
              </div>
            </div>

            <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '12px', marginBottom: '16px' }}>
              <p style={{ margin: 0, fontSize: '13px', color: '#991b1b', lineHeight: 1.5 }}>
                ¿Estás seguro de que deseas desactivar la cuenta de <strong>{clientToDeactivate.nombre_completo}</strong> ({clientToDeactivate.email})?
              </p>
              <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#b91c1c', lineHeight: 1.4 }}>
                El usuario no podrá iniciar sesión ni consultar sus envíos hasta que sea reactivado por un administrador.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                autoFocus
                onClick={() => setClientToDeactivate(null)}
                disabled={isDeactivatingClient}
                className="amex-focus-ring"
                style={{
                  padding: '9px 16px',
                  borderRadius: '6px',
                  border: '1px solid #d1d5db',
                  backgroundColor: '#ffffff',
                  color: '#4b5563',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: isDeactivatingClient ? 'not-allowed' : 'pointer',
                }}
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={() => handleToggleClientActive(clientToDeactivate.id, false)}
                disabled={isDeactivatingClient}
                className="amex-focus-ring"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '9px 18px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: '#dc2626',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: isDeactivatingClient ? 'not-allowed' : 'pointer',
                  boxShadow: '0 2px 4px rgba(220, 38, 38, 0.25)',
                }}
              >
                {isDeactivatingClient ? (
                  <>
                    <div aria-hidden="true" style={{ width: '12px', height: '12px', border: '2px solid #ffffff', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                    <span>Desactivando...</span>
                  </>
                ) : (
                  <>
                    <Ban style={{ width: '14px', height: '14px' }} aria-hidden="true" />
                    <span>Confirmar Desactivación</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </NativeModalDialog>

      {/* Popover Flotante de Consignatarios y Siglas Vinculadas */}
      {activeKeywordsClient &&
        keywordsPopoverStyle &&
        ((Array.isArray(activeKeywordsClient.alias_palabras_clave) &&
          activeKeywordsClient.alias_palabras_clave.length > 0) ||
          (Array.isArray(activeKeywordsClient.palabras_clave_grupo) &&
            activeKeywordsClient.palabras_clave_grupo.length > 0)) && (
          <>
            <div
              onClick={(e) => {
                e.stopPropagation();
                onCloseKeywordsPopover();
              }}
              style={{ position: 'fixed', inset: 0, zIndex: 110 }}
            />
            <div
              ref={keywordsPopoverRef}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: keywordsPopoverStyle.top,
                bottom: keywordsPopoverStyle.bottom,
                left: keywordsPopoverStyle.left,
                width: keywordsPopoverStyle.width,
                backgroundColor: '#ffffff',
                borderRadius: '8px',
                border: '1px solid #e5e7eb',
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                padding: '12px',
                zIndex: 120,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '8px', marginBottom: '8px', borderBottom: '1px solid #f3f4f6' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Tag style={{ width: '13px', height: '13px', color: '#ff5722' }} aria-hidden="true" />
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#111827' }}>
                    Reglas de Matching (
                    {(activeKeywordsClient.alias_palabras_clave?.length || 0) +
                      (activeKeywordsClient.palabras_clave_grupo?.length || 0)}
                    )
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onCloseKeywordsPopover}
                  aria-label="Cerrar lista de reglas de matching"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px', color: '#9ca3af', display: 'flex', alignItems: 'center', borderRadius: '4px' }}
                >
                  <X style={{ width: '14px', height: '14px' }} aria-hidden="true" />
                </button>
              </div>

              <div
                style={{
                  maxHeight: keywordsPopoverStyle.maxHeight,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  paddingRight: '2px',
                }}
              >
                {Array.isArray(activeKeywordsClient.alias_palabras_clave) &&
                  activeKeywordsClient.alias_palabras_clave.length > 0 && (
                    <div>
                      <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>
                        Consignatarios exactos ({activeKeywordsClient.alias_palabras_clave.length})
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                        {activeKeywordsClient.alias_palabras_clave.map((k, ki) => (
                          <span
                            key={`ex-${ki}`}
                            style={{
                              backgroundColor: '#f8fafc',
                              color: '#1e293b',
                              border: '1px solid #e2e8f0',
                              padding: '3px 8px',
                              borderRadius: '4px',
                              fontSize: '11px',
                              fontWeight: 600,
                              lineHeight: 1.3,
                              wordBreak: 'break-word',
                            }}
                          >
                            {k}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                {Array.isArray(activeKeywordsClient.palabras_clave_grupo) &&
                  activeKeywordsClient.palabras_clave_grupo.length > 0 && (
                    <div>
                      <div style={{ fontSize: '10px', fontWeight: 800, color: '#7c3aed', textTransform: 'uppercase', marginBottom: '4px' }}>
                        Siglas de agencia — palabra completa ({activeKeywordsClient.palabras_clave_grupo.length})
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                        {activeKeywordsClient.palabras_clave_grupo.map((g, gi) => (
                          <span
                            key={`grp-${gi}`}
                            style={{
                              backgroundColor: '#f5f3ff',
                              color: '#6d28d9',
                              border: '1px solid #ddd6fe',
                              padding: '3px 8px',
                              borderRadius: '4px',
                              fontSize: '11px',
                              fontWeight: 700,
                              lineHeight: 1.3,
                            }}
                          >
                            Sigla: {g}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            </div>
          </>
        )}

      {/* Modal Confirmación de Restablecimiento de Contraseña */}
      <NativeModalDialog
        open={Boolean(clientToReset)}
        onClose={() => {
          if (!isSendingReset) {
            setClientToReset(null);
          }
        }}
        ariaLabelledBy="reset-password-modal-title"
        preventClose={isSendingReset}
        maxWidth="460px"
        borderRadius="14px"
        padding="24px"
      >
        {clientToReset && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  backgroundColor: '#ffedd5',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ea580c',
                  flexShrink: 0,
                }}
              >
                <KeyRound style={{ width: '22px', height: '22px' }} aria-hidden="true" />
              </div>
              <div>
                <h3 id="reset-password-modal-title" style={{ fontSize: '16px', fontWeight: 800, color: '#111827', margin: 0 }}>
                  Restablecer Contraseña de Cliente
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#6b7280' }}>
                  Envío de enlace seguro por correo electrónico
                </p>
              </div>
            </div>

            <div style={{ backgroundColor: '#fff7ed', border: '1px solid #fed7aa', borderRadius: '8px', padding: '12px', marginBottom: '16px' }}>
              <p style={{ margin: 0, fontSize: '13px', color: '#9a3412', lineHeight: 1.5 }}>
                ¿Deseas enviar un enlace para restablecer la contraseña de <strong>{clientToReset.nombre_completo}</strong> ({clientToReset.email})?
              </p>
              <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#c2410c', lineHeight: 1.4 }}>
                El cliente recibirá un correo con instrucciones para definir una nueva contraseña de acceso.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                autoFocus
                onClick={() => setClientToReset(null)}
                disabled={isSendingReset}
                className="amex-focus-ring"
                style={{
                  padding: '9px 16px',
                  borderRadius: '6px',
                  border: '1px solid #d1d5db',
                  backgroundColor: '#ffffff',
                  color: '#4b5563',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: isSendingReset ? 'not-allowed' : 'pointer',
                }}
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={() => handleResetPassword(clientToReset.email)}
                disabled={isSendingReset}
                className="amex-focus-ring"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '9px 18px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: '#ff5722',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: isSendingReset ? 'not-allowed' : 'pointer',
                  boxShadow: '0 2px 4px rgba(255, 87, 34, 0.25)',
                }}
              >
                {isSendingReset ? (
                  <>
                    <div aria-hidden="true" style={{ width: '12px', height: '12px', border: '2px solid #ffffff', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                    <span>Enviando enlace...</span>
                  </>
                ) : (
                  <>
                    <KeyRound style={{ width: '14px', height: '14px' }} aria-hidden="true" />
                    <span>Enviar Enlace</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </NativeModalDialog>
    </>
  );
}
