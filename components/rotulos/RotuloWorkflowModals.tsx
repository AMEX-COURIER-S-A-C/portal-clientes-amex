'use client';

import React, { useEffect, useState, type FormEvent } from 'react';
import { FileText, Loader2, Trash2, Upload, X } from 'lucide-react';
import NativeModalDialog from '@/components/ui/NativeModalDialog';
import { authFetch } from '@/lib/portal/authFetch';
import { compressEvidenceFileForUpload } from '@/lib/utils/imageCompressor';
import type { SolicitudRotuloAgencia, SolicitudRotuloEvidencia } from '@/lib/rotulos/types';

/* ============================================================================
   1. MODAL DEVOLVER A PENDIENTE (EN_PREPARACION -> PENDIENTE con nota opcional)
   ============================================================================ */
interface ObserveModalProps {
  solicitud: SolicitudRotuloAgencia | null;
  onClose: () => void;
  onUpdated: (item: SolicitudRotuloAgencia, message: string) => void;
}

export function RotuloObserveModal({ solicitud, onClose, onUpdated }: ObserveModalProps) {
  const [motivo, setMotivo] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (solicitud) {
      setMotivo(solicitud.motivo_observacion || '');
      setError(null);
    }
  }, [solicitud]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!solicitud || saving) return;

    setSaving(true);
    setError(null);
    try {
      const res = await authFetch(`/api/rotulos-boletas/${solicitud.id}/estado`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          estado: 'PENDIENTE',
          motivo_observacion: motivo.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.item) throw new Error(json?.error || 'No se pudo devolver el aviso.');
      onUpdated(json.item, `Aviso ${solicitud.codigo_solicitud} devuelto a Pendiente.`);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al devolver aviso.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <NativeModalDialog
      open={Boolean(solicitud)}
      onClose={() => {
        if (!saving) onClose();
      }}
      ariaLabelledBy="observe-rotulo-title"
      preventClose={saving}
      maxWidth="480px"
      borderRadius="14px"
    >
      {solicitud && (
        <form onSubmit={handleSubmit}>
          <div className="px-5 py-3.5 bg-[#1e2229] text-white flex items-center justify-between">
            <div>
              <h3 id="observe-rotulo-title" className="text-sm font-extrabold m-0">
                Devolver a Pendiente · {solicitud.codigo_solicitud}
              </h3>
              <p className="text-[11px] text-slate-300 m-0">
                Regresa el aviso a Pendiente para que el cliente pueda editar o corregir datos.
              </p>
            </div>
            <button type="button" onClick={onClose} className="text-slate-300 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Nota para el cliente (opcional)
              </label>
              <textarea
                rows={3}
                maxLength={300}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej. Verificar DNI del destinatario o confirmar sede Shalom..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900"
              />
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                {error}
              </div>
            )}
          </div>

          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Devolver a Pendiente'}
            </button>
          </div>
        </form>
      )}
    </NativeModalDialog>
  );
}

/* ============================================================================
   2. MODAL EMBALAJE Y FOTOS (dentro de EN_PREPARACION, fotos opcionales)
   ============================================================================ */
interface PackModalProps {
  solicitud: SolicitudRotuloAgencia | null;
  onClose: () => void;
  onUpdated: (item: SolicitudRotuloAgencia, message: string) => void;
}

export function RotuloPackModal({ solicitud, onClose, onUpdated }: PackModalProps) {
  const [bultosReales, setBultosReales] = useState('1');
  const [notasEmbalaje, setNotasEmbalaje] = useState('');
  const [evidences, setEvidences] = useState<SolicitudRotuloEvidencia[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (solicitud) {
      setBultosReales(String(solicitud.bultos_reales || solicitud.cajas_estimadas || 1));
      setNotasEmbalaje(solicitud.notas_embalaje || '');
      setEvidences((solicitud.evidencias || []).filter((e) => e.tipo === 'EMBALAJE'));
      setError(null);
    }
  }, [solicitud]);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!solicitud || !files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const compressed = await compressEvidenceFileForUpload(file, { maxWidth: 1600, quality: 0.82 });
        const form = new FormData();
        form.append('tipo', 'EMBALAJE');
        form.append('file', compressed);

        const res = await authFetch(`/api/rotulos-boletas/${solicitud.id}/evidencias`, {
          method: 'POST',
          body: form,
        });
        const json = await res.json();
        if (!res.ok || !json?.evidencia) {
          throw new Error(json?.error || `Error al subir ${file.name}`);
        }
        setEvidences((prev) => [...prev, json.evidencia]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al subir foto de embalaje.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteEvidence = async (evId: string) => {
    if (!solicitud) return;
    setError(null);
    try {
      const res = await authFetch(
        `/api/rotulos-boletas/${solicitud.id}/evidencias?evidenciaId=${encodeURIComponent(evId)}`,
        { method: 'DELETE' }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'No se pudo eliminar la foto.');
      setEvidences((prev) => prev.filter((e) => e.id !== evId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al eliminar foto.');
    }
  };

  const handleConfirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!solicitud || saving || uploading) return;

    setSaving(true);
    setError(null);
    try {
      const res = await authFetch(`/api/rotulos-boletas/${solicitud.id}/estado`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          solo_embalaje: true,
          bultos_reales: Number(bultosReales) || 1,
          notas_embalaje: notasEmbalaje.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.item) throw new Error(json?.error || 'No se pudo guardar el embalaje.');
      onUpdated(json.item, `Embalaje de ${solicitud.codigo_solicitud} guardado.`);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar embalaje.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <NativeModalDialog
      open={Boolean(solicitud)}
      onClose={() => {
        if (!saving && !uploading) onClose();
      }}
      ariaLabelledBy="pack-rotulo-title"
      preventClose={saving || uploading}
      maxWidth="560px"
      borderRadius="14px"
    >
      {solicitud && (
        <form onSubmit={handleConfirm}>
          <div className="px-5 py-3.5 bg-[#1e2229] text-white flex items-center justify-between">
            <div>
              <h3 id="pack-rotulo-title" className="text-sm font-extrabold m-0">
                Embalaje y Fotos (Opcional) · {solicitud.codigo_solicitud}
              </h3>
              <p className="text-[11px] text-slate-300 m-0">
                {solicitud.cliente_nombre} → {solicitud.destinatario_nombre}
              </p>
            </div>
            <button type="button" onClick={onClose} className="text-slate-300 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4 max-h-[calc(88dvh-120px)] overflow-y-auto">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Bultos / Cajas reales embaladas *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={500}
                  value={bultosReales}
                  onChange={(e) => setBultosReales(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Notas de embalaje (opcional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={notasEmbalaje}
                  onChange={(e) => setNotasEmbalaje(e.target.value)}
                  placeholder="Ej. Embalado con stretch film y rótulo pegado"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                Fotos del embalaje (opcional)
              </label>

              <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 hover:bg-slate-100 cursor-pointer text-center">
                {uploading ? (
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <Loader2 className="w-4 h-4 animate-spin text-[#ff5722]" />
                    <span>Comprimiendo y subiendo a Cloudflare R2...</span>
                  </div>
                ) : (
                  <>
                    <Upload className="w-5 h-5 text-[#ff5722] mb-1" />
                    <span className="text-xs font-bold text-slate-800">
                      Toca o haz clic para subir fotos del embalaje
                    </span>
                    <span className="text-[11px] text-slate-500">
                      JPG, PNG o WEBP (se optimizan automáticamente antes de subir)
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploading}
                  onChange={(e) => {
                    handleUploadFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>

              {evidences.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                  {evidences.map((ev) => (
                    <div
                      key={ev.id}
                      className="relative rounded-lg border border-slate-200 overflow-hidden bg-slate-100 group"
                    >
                      {ev.view_url && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={ev.view_url}
                          alt={ev.nombre_archivo}
                          className="w-full h-24 object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteEvidence(ev.id)}
                        title="Eliminar foto"
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center shadow cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                {error}
              </div>
            )}
          </div>

          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              disabled={saving || uploading}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Guardar embalaje'}
            </button>
          </div>
        </form>
      )}
    </NativeModalDialog>
  );
}

/* ============================================================================
   3. MODAL DESPACHAR (EN_PREPARACION -> DESPACHADO con boleta + bultos + códigos)
   ============================================================================ */
interface DispatchModalProps {
  solicitud: SolicitudRotuloAgencia | null;
  onClose: () => void;
  onUpdated: (item: SolicitudRotuloAgencia, message: string) => void;
}

export function RotuloDispatchModal({ solicitud, onClose, onUpdated }: DispatchModalProps) {
  const [bultosReales, setBultosReales] = useState('1');
  const [numeroOrden, setNumeroOrden] = useState('');
  const [codigoOrden, setCodigoOrden] = useState('');
  const [codigoRecojo, setCodigoRecojo] = useState('');
  const [notasDespacho, setNotasDespacho] = useState('');
  const [evidences, setEvidences] = useState<SolicitudRotuloEvidencia[]>([]);
  const [embalajeEvidences, setEmbalajeEvidences] = useState<SolicitudRotuloEvidencia[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadingEmbalaje, setUploadingEmbalaje] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (solicitud) {
      setBultosReales(String(solicitud.bultos_reales || solicitud.cajas_estimadas || 1));
      setNumeroOrden(solicitud.numero_orden || '');
      setCodigoOrden(solicitud.codigo_orden || '');
      setCodigoRecojo(solicitud.codigo_recojo || '');
      setNotasDespacho(solicitud.notas_despacho || '');
      setEvidences((solicitud.evidencias || []).filter((e) => e.tipo === 'BOLETA'));
      setEmbalajeEvidences((solicitud.evidencias || []).filter((e) => e.tipo === 'EMBALAJE'));
      setError(null);
    }
  }, [solicitud]);

  const isShalom = solicitud?.agencia_carrier === 'SHALOM';
  const parsedBultos = Number(bultosReales);
  const hasValidBultos = Number.isInteger(parsedBultos) && parsedBultos >= 1 && parsedBultos <= 500;
  const hasRequiredCodes = isShalom
    ? Boolean(numeroOrden.trim() && codigoOrden.trim() && codigoRecojo.trim())
    : Boolean(numeroOrden.trim() && codigoRecojo.trim());
  const canSave = evidences.length > 0 && hasRequiredCodes && hasValidBultos;

  const handleUploadBoleta = async (files: FileList | null) => {
    if (!solicitud || !files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const processed = await compressEvidenceFileForUpload(file, { maxWidth: 1600, quality: 0.85 });
        const form = new FormData();
        form.append('tipo', 'BOLETA');
        form.append('file', processed);

        const res = await authFetch(`/api/rotulos-boletas/${solicitud.id}/evidencias`, {
          method: 'POST',
          body: form,
        });
        const json = await res.json();
        if (!res.ok || !json?.evidencia) {
          throw new Error(json?.error || `Error al subir ${file.name}`);
        }
        setEvidences((prev) => [...prev, json.evidencia]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al subir la boleta.');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadEmbalaje = async (files: FileList | null) => {
    if (!solicitud || !files || files.length === 0) return;
    setUploadingEmbalaje(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const processed = await compressEvidenceFileForUpload(file, { maxWidth: 1600, quality: 0.82 });
        const form = new FormData();
        form.append('tipo', 'EMBALAJE');
        form.append('file', processed);

        const res = await authFetch(`/api/rotulos-boletas/${solicitud.id}/evidencias`, {
          method: 'POST',
          body: form,
        });
        const json = await res.json();
        if (!res.ok || !json?.evidencia) {
          throw new Error(json?.error || `Error al subir ${file.name}`);
        }
        setEmbalajeEvidences((prev) => [...prev, json.evidencia]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al subir foto de embalaje.');
    } finally {
      setUploadingEmbalaje(false);
    }
  };

  const handleDeleteEvidence = async (evId: string, tipo: 'BOLETA' | 'EMBALAJE') => {
    if (!solicitud) return;
    setError(null);
    try {
      const res = await authFetch(
        `/api/rotulos-boletas/${solicitud.id}/evidencias?evidenciaId=${encodeURIComponent(evId)}`,
        { method: 'DELETE' }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'No se pudo eliminar el archivo.');
      if (tipo === 'BOLETA') {
        setEvidences((prev) => prev.filter((e) => e.id !== evId));
      } else {
        setEmbalajeEvidences((prev) => prev.filter((e) => e.id !== evId));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al eliminar archivo.');
    }
  };

  const handleConfirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!solicitud || saving || uploading || uploadingEmbalaje) return;
    if (!canSave) {
      setError(
        !hasValidBultos
          ? 'Ingresa la cantidad real de bultos (mínimo 1).'
          : isShalom
            ? 'Sube la boleta (foto o PDF) y completa los 3 campos obligatorios de Shalom: Número de orden, Código de orden y Código de recojo.'
            : 'Sube la boleta (foto o PDF) y completa el Número de guía/orden y Código de recojo.'
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await authFetch(`/api/rotulos-boletas/${solicitud.id}/estado`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          estado: 'DESPACHADO',
          bultos_reales: parsedBultos,
          numero_orden: numeroOrden.trim(),
          codigo_orden: codigoOrden.trim(),
          codigo_recojo: codigoRecojo.trim(),
          notas_despacho: notasDespacho.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.item) {
        throw new Error(json?.error || 'No se pudo cerrar el despacho.');
      }
      onUpdated(json.item, `Boleta subida y despacho ${solicitud.codigo_solicitud} cerrado.`);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al cerrar despacho.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <NativeModalDialog
      open={Boolean(solicitud)}
      onClose={() => {
        if (!saving && !uploading && !uploadingEmbalaje) onClose();
      }}
      ariaLabelledBy="dispatch-rotulo-title"
      preventClose={saving || uploading || uploadingEmbalaje}
      maxWidth="580px"
      borderRadius="14px"
    >
      {solicitud && (
        <form onSubmit={handleConfirm}>
          <div className="px-5 py-3.5 bg-[#1e2229] text-white flex items-center justify-between">
            <div>
              <h3 id="dispatch-rotulo-title" className="text-sm font-extrabold m-0">
                Subir Boleta y Despachar · {solicitud.codigo_solicitud}
              </h3>
              <p className="text-[11px] text-slate-300 m-0">
                Agencia: <strong>{solicitud.agencia_carrier === 'OTRA' ? solicitud.agencia_otra : solicitud.agencia_carrier}</strong> · {solicitud.destinatario_nombre}
              </p>
            </div>
            <button type="button" onClick={onClose} className="text-slate-300 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4 max-h-[calc(88dvh-120px)] overflow-y-auto">
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                1. Foto o PDF de la Boleta de Agencia (obligatorio) *
              </label>

              <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 hover:bg-slate-100 cursor-pointer text-center">
                {uploading ? (
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <Loader2 className="w-4 h-4 animate-spin text-[#ff5722]" />
                    <span>Subiendo boleta a Cloudflare R2...</span>
                  </div>
                ) : (
                  <>
                    <Upload className="w-5 h-5 text-[#ff5722] mb-1" />
                    <span className="text-xs font-bold text-slate-800">
                      Subir foto de boleta o ticket PDF
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Acepta JPG, PNG, WEBP o PDF (máx. 15 MB)
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  multiple
                  disabled={uploading}
                  onChange={(e) => {
                    handleUploadBoleta(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>

              {evidences.length > 0 && (
                <div className="space-y-2">
                  {evidences.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {ev.mime_type === 'application/pdf' ? (
                          <FileText className="w-5 h-5 text-red-600 shrink-0" />
                        ) : (
                          ev.view_url && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={ev.view_url}
                              alt={ev.nombre_archivo}
                              className="w-10 h-10 rounded object-cover shrink-0 border border-slate-200"
                            />
                          )
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">{ev.nombre_archivo}</div>
                          <div className="text-[10.5px] text-slate-500">
                            {(ev.tamano_bytes / 1024).toFixed(0)} KB · Subido
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteEvidence(ev.id, 'BOLETA')}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Eliminar archivo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">
                  2. Bultos reales y códigos de retiro *
                </span>
                {isShalom && (
                  <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">
                    3 campos obligatorios Shalom
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 mb-1">
                    Bultos / Cajas reales *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={500}
                    value={bultosReales}
                    onChange={(e) => setBultosReales(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 mb-1">
                    {isShalom ? 'Número de orden *' : 'N° de Guía / Orden *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={numeroOrden}
                    onChange={(e) => setNumeroOrden(e.target.value.toUpperCase())}
                    placeholder="Ej. 95294190"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className={`grid grid-cols-1 ${isShalom ? 'sm:grid-cols-2' : ''} gap-2.5`}>
                {isShalom && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Código de orden *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={codigoOrden}
                      onChange={(e) => setCodigoOrden(e.target.value.toUpperCase())}
                      placeholder="Ej. 7HH7"
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-800 mb-1">
                    Código de recojo (Clave) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={codigoRecojo}
                    onChange={(e) => setCodigoRecojo(e.target.value.toUpperCase())}
                    placeholder="Ej. 4829"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Observación de despacho (opcional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={notasDespacho}
                  onChange={(e) => setNotasDespacho(e.target.value)}
                  placeholder="Ej. Dejado en agencia Lince, flete pago en destino S/ 18.00"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-bold text-slate-800">
                  3. Fotos de embalaje (opcional)
                </label>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer">
                  {uploadingEmbalaje ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#ff5722]" />
                      <span>Subiendo...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Adjuntar fotos</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={uploadingEmbalaje}
                    onChange={(e) => {
                      handleUploadEmbalaje(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {embalajeEvidences.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {embalajeEvidences.map((ev) => (
                    <div
                      key={ev.id}
                      className="relative rounded-lg border border-slate-200 overflow-hidden bg-slate-100"
                    >
                      {ev.view_url && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={ev.view_url}
                          alt={ev.nombre_archivo}
                          className="w-full h-16 object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteEvidence(ev.id, 'EMBALAJE')}
                        title="Eliminar foto"
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                {error}
              </div>
            )}
          </div>

          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              disabled={saving || uploading || uploadingEmbalaje}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || uploading || uploadingEmbalaje || !canSave}
              className="px-5 py-2 rounded-lg bg-[#ff5722] hover:bg-[#e64a19] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Cerrando despacho...' : 'Guardar y marcar Despachado'}
            </button>
          </div>
        </form>
      )}
    </NativeModalDialog>
  );
}
