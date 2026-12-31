'use client';

import React, { useEffect, useState } from 'react';
import {
  Building2,
  Info,
  Plus,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { cleanExactString } from '@/lib/portal/keywords';
import { isImeComposingEvent } from '@/lib/portal/keyboard';
import { BLOCKED_GROUP_KEYWORDS } from '@/lib/portal/matching';
import type { TibCatalogClient } from '@/lib/portal/types';
import TibConsigneeSearchInput from './TibConsigneeSearchInput';
import MatchingPreviewBox from './MatchingPreviewBox';

export type MatchingEditorTab = 'tib' | 'agency';

export interface MatchingRulesEditorProps {
  exactConsignees: string[];
  onChangeExactConsignees: (next: string[]) => void;
  groupKeywords: string[];
  onChangeGroupKeywords: (next: string[]) => void;
  /** Permite controlar el texto en curso de Siglas para no perderlo si se envía el formulario directo. */
  groupKeywordInput?: string;
  onGroupKeywordInputChange?: (value: string) => void;
  onToggleTibClient?: (client: TibCatalogClient) => void;
  assignedConsigneeMap?: Map<string, { email: string; nombre_completo: string }>;
  tibCatalogTotal?: number;
  onTibCatalogTotalUpdate?: (total: number) => void;
  isTibDropdownOpen?: boolean;
  setIsTibDropdownOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  excludeClientId?: string;
  disabled?: boolean;
  resetSignal?: number;
  /** 'modal' = diseño compacto integrado en la columna derecha del modal; 'page' = bloque amplio en /configurar/[id] */
  variant?: 'modal' | 'page';
  headerStepNumber?: string;
}

function parseGroupTermsBatch(rawText: string): string[] {
  return rawText
    .split(',')
    .map((k) => cleanExactString(k))
    .filter(Boolean);
}

export default function MatchingRulesEditor({
  exactConsignees,
  onChangeExactConsignees,
  groupKeywords,
  onChangeGroupKeywords,
  groupKeywordInput: controlledGroupInput,
  onGroupKeywordInputChange,
  onToggleTibClient,
  assignedConsigneeMap,
  tibCatalogTotal = 0,
  onTibCatalogTotalUpdate,
  isTibDropdownOpen: controlledDropdownOpen,
  setIsTibDropdownOpen: setControlledDropdownOpen,
  excludeClientId,
  disabled = false,
  resetSignal = 0,
  variant = 'modal',
  headerStepNumber,
}: MatchingRulesEditorProps) {
  const [internalDropdownOpen, setInternalDropdownOpen] = useState(false);
  const [internalGroupInput, setInternalGroupInput] = useState('');
  const [groupInputHint, setGroupInputHint] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MatchingEditorTab>(() =>
    exactConsignees.length === 0 && groupKeywords.length > 0 ? 'agency' : 'tib'
  );

  const isDropdownOpen = controlledDropdownOpen ?? internalDropdownOpen;
  const setDropdownOpen = setControlledDropdownOpen ?? setInternalDropdownOpen;

  const groupInput = controlledGroupInput ?? internalGroupInput;
  const setGroupInput = (val: string) => {
    if (onGroupKeywordInputChange) {
      onGroupKeywordInputChange(val);
    } else {
      setInternalGroupInput(val);
    }
  };

  useEffect(() => {
    if (resetSignal > 0) {
      setGroupInputHint(null);
      setActiveTab(exactConsignees.length === 0 && groupKeywords.length > 0 ? 'agency' : 'tib');
    }
    // Solo al reiniciar el editor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  const handleToggleTib = (client: TibCatalogClient) => {
    if (onToggleTibClient) {
      onToggleTibClient(client);
      return;
    }
    const raw = cleanExactString(client.nombre);
    if (!raw) return;
    const exists = exactConsignees.some((k) => cleanExactString(k) === raw);
    if (exists) {
      onChangeExactConsignees(exactConsignees.filter((k) => cleanExactString(k) !== raw));
    } else {
      onChangeExactConsignees([...exactConsignees, raw]);
    }
  };

  const handleRemoveExact = (idxToRemove: number) => {
    onChangeExactConsignees(exactConsignees.filter((_, idx) => idx !== idxToRemove));
  };

  const handleAddGroup = (rawText = groupInput) => {
    const parsed = parseGroupTermsBatch(rawText);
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
        `No permitido (${rejected.join(', ')}): las siglas requieren mínimo 3 letras y no pueden ser genéricas como AMEX.`
      );
    } else {
      setGroupInputHint(null);
    }

    if (valid.length > 0) {
      const next = [...groupKeywords];
      for (const kw of valid) {
        if (!next.includes(kw)) next.push(kw);
      }
      onChangeGroupKeywords(next);
    }
    setGroupInput('');
  };

  const handleRemoveGroup = (idxToRemove: number) => {
    onChangeGroupKeywords(groupKeywords.filter((_, idx) => idx !== idxToRemove));
  };

  const isCompact = variant === 'modal';
  const totalRules = exactConsignees.length + groupKeywords.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: isCompact ? '12px' : '16px' }}>
      <div
        style={{
          backgroundColor: '#ffffff',
          border: isCompact ? '1px solid #e2e8f0' : '1.5px solid #cbd5e1',
          borderRadius: '12px',
          padding: isCompact ? '14px 16px' : '20px 22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxShadow: isCompact
            ? '0 1px 2px rgba(15, 23, 42, 0.03)'
            : '0 2px 6px rgba(15, 23, 42, 0.04)',
        }}
      >
        {/* Cabecera del módulo de Matching */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {headerStepNumber ? (
              <span
                aria-hidden="true"
                style={{
                  width: '22px',
                  height: '22px',
                  borderRadius: '7px',
                  backgroundColor: '#fff7ed',
                  border: '1px solid #fed7aa',
                  color: '#ff5722',
                  fontSize: '11px',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {headerStepNumber}
              </span>
            ) : (
              <div
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  backgroundColor: '#fff7ed',
                  border: '1px solid #fed7aa',
                  color: '#ff5722',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Tag style={{ width: '15px', height: '15px' }} aria-hidden="true" />
              </div>
            )}
            <div>
              <h3
                style={{
                  fontSize: isCompact ? '13px' : '15px',
                  fontWeight: 800,
                  color: '#0f172a',
                  margin: 0,
                }}
              >
                Matching de Paquetes TIB
              </h3>
              {!isCompact && (
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                  Elige consignatarios del Catálogo Oficial TIB, siglas de agencia/courier o combina ambos.
                </p>
              )}
            </div>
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

        {/* Selector visual de 2 opciones combinables */}
        <div
          role="tablist"
          aria-label="Métodos de matching de paquetes"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '6px',
            padding: '4px',
            borderRadius: '10px',
            backgroundColor: '#f1f5f9',
            border: '1px solid #e2e8f0',
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tib'}
            onClick={() => setActiveTab('tib')}
            className="amex-focus-ring"
            style={{
              padding: isCompact ? '8px 10px' : '10px 12px',
              borderRadius: '8px',
              border: activeTab === 'tib' ? '1px solid #fdba74' : '1px solid transparent',
              backgroundColor: activeTab === 'tib' ? '#ffffff' : 'transparent',
              boxShadow: activeTab === 'tib' ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
              cursor: 'pointer',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px',
              transition: 'all 0.15s ease',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
              <Search
                style={{
                  width: '14px',
                  height: '14px',
                  color: activeTab === 'tib' ? '#ea580c' : '#64748b',
                  flexShrink: 0,
                }}
                aria-hidden="true"
              />
              <span style={{ minWidth: 0 }}>
                <span
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 800,
                    color: activeTab === 'tib' ? '#9a3412' : '#475569',
                    lineHeight: 1.2,
                  }}
                >
                  Catálogo TIB
                </span>
                <span
                  style={{
                    display: 'block',
                    fontSize: '10.5px',
                    fontWeight: 600,
                    color: activeTab === 'tib' ? '#c2410c' : '#64748b',
                    marginTop: '1px',
                  }}
                >
                  Consignatario exacto
                </span>
              </span>
            </span>

            <span
              style={{
                minWidth: '22px',
                height: '20px',
                padding: '0 6px',
                borderRadius: '999px',
                backgroundColor: exactConsignees.length > 0 ? '#ff5722' : '#e2e8f0',
                color: exactConsignees.length > 0 ? '#ffffff' : '#64748b',
                fontSize: '11px',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {exactConsignees.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'agency'}
            onClick={() => {
              setDropdownOpen(false);
              setActiveTab('agency');
            }}
            className="amex-focus-ring"
            style={{
              padding: isCompact ? '8px 10px' : '10px 12px',
              borderRadius: '8px',
              border: activeTab === 'agency' ? '1px solid #d8b4fe' : '1px solid transparent',
              backgroundColor: activeTab === 'agency' ? '#ffffff' : 'transparent',
              boxShadow: activeTab === 'agency' ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
              cursor: 'pointer',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px',
              transition: 'all 0.15s ease',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
              <Building2
                style={{
                  width: '14px',
                  height: '14px',
                  color: activeTab === 'agency' ? '#7c3aed' : '#64748b',
                  flexShrink: 0,
                }}
                aria-hidden="true"
              />
              <span style={{ minWidth: 0 }}>
                <span
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 800,
                    color: activeTab === 'agency' ? '#5b21b6' : '#475569',
                    lineHeight: 1.2,
                  }}
                >
                  Siglas de Agencia
                </span>
                <span
                  style={{
                    display: 'block',
                    fontSize: '10.5px',
                    fontWeight: 600,
                    color: activeTab === 'agency' ? '#7c3aed' : '#64748b',
                    marginTop: '1px',
                  }}
                >
                  Palabra completa · Couriers
                </span>
              </span>
            </span>

            <span
              style={{
                minWidth: '22px',
                height: '20px',
                padding: '0 6px',
                borderRadius: '999px',
                backgroundColor: groupKeywords.length > 0 ? '#7c3aed' : '#e2e8f0',
                color: groupKeywords.length > 0 ? '#ffffff' : '#64748b',
                fontSize: '11px',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {groupKeywords.length}
            </span>
          </button>
        </div>

        {/* PANEL 1: CATÁLOGO OFICIAL TIB (sin entrada manual) */}
        {activeTab === 'tib' && (
          <div role="tabpanel" aria-label="Catálogo Oficial TIB" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <TibConsigneeSearchInput
              selectedKeywords={exactConsignees}
              assignedConsigneeMap={assignedConsigneeMap}
              tibTotalCount={tibCatalogTotal}
              isOpen={isDropdownOpen}
              setIsOpen={setDropdownOpen}
              onToggleConsignee={handleToggleTib}
              onTotalCountUpdate={onTibCatalogTotalUpdate}
              disabled={disabled}
              resetSignal={resetSignal}
            />

            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: 700, color: '#475569' }}>
                  <Tag style={{ width: '12px', height: '12px', color: '#ff5722' }} aria-hidden="true" />
                  <span>Seleccionados del Catálogo TIB ({exactConsignees.length})</span>
                </span>
                {exactConsignees.length > 0 && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChangeExactConsignees([])}
                    className="amex-focus-ring"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#64748b',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: disabled ? 'not-allowed' : 'pointer',
                      padding: '2px 4px',
                      borderRadius: '4px',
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
                  minHeight: '44px',
                  padding: '8px 10px',
                  backgroundColor: '#f8fafc',
                  borderRadius: '9px',
                  border: '1px solid #e2e8f0',
                  alignItems: 'center',
                }}
              >
                {exactConsignees.length === 0 ? (
                  <span style={{ fontSize: '11.5px', color: '#94a3b8', fontStyle: 'italic' }}>
                    Busca y selecciona uno o más consignatarios oficiales arriba.
                  </span>
                ) : (
                  exactConsignees.map((kw, idx) => (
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
                        disabled={disabled}
                        onClick={() => handleRemoveExact(idx)}
                        aria-label={`Quitar consignatario ${kw}`}
                        className="amex-focus-ring"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#c2410c',
                          cursor: disabled ? 'not-allowed' : 'pointer',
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

            <span style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.35 }}>
              Coincidencia <strong>exacta</strong> contra el Catálogo Oficial TIB (evita cruces con homónimos como AMEX BRIGITTE CORDOVA).
            </span>
          </div>
        )}

        {/* PANEL 2: SIGLAS / PREFIJOS DE AGENCIA */}
        {activeTab === 'agency' && (
          <div
            role="tabpanel"
            aria-label="Siglas o Prefijos de Agencia"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              backgroundColor: '#faf5ff',
              border: '1px solid #e9d5ff',
              borderRadius: '10px',
              padding: '12px',
            }}
          >
            <p style={{ margin: 0, fontSize: '11.5px', color: '#5b21b6', lineHeight: 1.4 }}>
              Solo para agencias o couriers (ej. <strong>RUTA</strong>, <strong>AMC</strong>, <strong>MDS</strong>). Evalúa estrictamente por <strong>palabra completa</strong> (<em>AURA</em> jamás coincide con <em>LAURA</em>).
            </p>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                aria-label="Añadir sigla o prefijo de agencia"
                autoComplete="off"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="none"
                disabled={disabled}
                value={groupInput}
                onChange={(e) => {
                  setGroupInput(e.target.value);
                  if (groupInputHint) setGroupInputHint(null);
                }}
                onKeyDown={(e) => {
                  if (isImeComposingEvent(e)) return;
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    handleAddGroup();
                  }
                }}
                placeholder="Ej: RUTA, AMC, MDS (mín. 3 letras)..."
                className="amex-input"
                style={{
                  flex: '1 1 200px',
                  minWidth: 0,
                  height: '38px',
                  padding: '0 11px',
                  borderRadius: '7px',
                  border: '1px solid #d8b4fe',
                  fontSize: '12.5px',
                  color: '#0f172a',
                  backgroundColor: '#ffffff',
                }}
              />
              <button
                type="button"
                disabled={disabled || !groupInput.trim()}
                onClick={() => handleAddGroup()}
                className="amex-focus-ring"
                style={{
                  height: '38px',
                  padding: '0 13px',
                  borderRadius: '7px',
                  border: 'none',
                  backgroundColor: groupInput.trim() ? '#7c3aed' : '#ede9fe',
                  color: groupInput.trim() ? '#ffffff' : '#a78bfa',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: groupInput.trim() && !disabled ? 'pointer' : 'not-allowed',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  whiteSpace: 'nowrap',
                }}
              >
                <Plus style={{ width: '13px', height: '13px' }} aria-hidden="true" />
                <span>Añadir sigla</span>
              </button>
            </div>

            {groupInputHint && (
              <div role="alert" style={{ fontSize: '11.5px', color: '#b45309', fontWeight: 600 }}>
                {groupInputHint}
              </div>
            )}

            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b21a8' }}>
                  Siglas configuradas ({groupKeywords.length})
                </span>
                {groupKeywords.length > 0 && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChangeGroupKeywords([])}
                    className="amex-focus-ring"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#7c3aed',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: disabled ? 'not-allowed' : 'pointer',
                      padding: '2px 4px',
                      borderRadius: '4px',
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
                  backgroundColor: '#ffffff',
                  borderRadius: '8px',
                  border: '1px solid #e9d5ff',
                  alignItems: 'center',
                }}
              >
                {groupKeywords.length === 0 ? (
                  <span style={{ fontSize: '11.5px', color: '#94a3b8', fontStyle: 'italic' }}>
                    Sin siglas de agencia. Para clientes individuales usa la pestaña Catálogo TIB.
                  </span>
                ) : (
                  groupKeywords.map((kw, idx) => (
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
                        fontFamily: 'monospace',
                      }}
                    >
                      <span>Sigla: {kw}</span>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleRemoveGroup(idx)}
                        aria-label={`Quitar sigla ${kw}`}
                        className="amex-focus-ring"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#6b21a8',
                          cursor: disabled ? 'not-allowed' : 'pointer',
                          padding: '1px',
                          display: 'inline-flex',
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
          </div>
        )}

        {/* Aviso transparente cuando no hay reglas configuradas (0 paquetes sin fallback oculto) */}
        {totalRules === 0 && (
          <div
            style={{
              padding: '9px 11px',
              borderRadius: '9px',
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              fontSize: '11.5px',
              lineHeight: 1.4,
              display: 'flex',
              alignItems: 'flex-start',
              gap: '7px',
            }}
          >
            <Info style={{ width: '14px', height: '14px', color: '#d97706', flexShrink: 0, marginTop: '1px' }} aria-hidden="true" />
            <span>
              <strong>Sin reglas todavía:</strong> puedes guardar esta cuenta ahora, pero el cliente verá <strong>0 paquetes</strong> hasta asignar al menos un consignatario en <strong>Catálogo TIB</strong> o una <strong>Sigla de Agencia</strong>.
            </span>
          </div>
        )}
      </div>

      {/* Simulador de impacto en vivo (sin fallback oculto del Nombre Completo) */}
      <MatchingPreviewBox
        compact={isCompact}
        exactConsignees={exactConsignees}
        groupKeywords={groupKeywords}
        excludeClientId={excludeClientId}
        applyFallbackWhenEmpty={false}
      />
    </div>
  );
}
