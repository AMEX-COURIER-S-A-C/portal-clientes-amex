import { NextResponse } from 'next/server';
import { requireAuthSession } from '@/lib/supabase/auth-guard';
import { deleteFileFromR2, isR2Configured, uploadFileToR2 } from '@/lib/r2/client';
import { buildRotuloEvidenceSubPath } from '@/lib/r2/portalPaths';
import { buildSignedEvidenceViewPath } from '@/lib/rotulos/evidenceLink';
import { logRotuloAuditEvent } from '@/lib/rotulos/clientScope';
import type { RotuloEvidenciaTipo } from '@/lib/rotulos/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_BOLETA_MIMES = new Set([...ALLOWED_IMAGE_MIMES, 'application/pdf']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  let uploadedR2Key: string | null = null;
  try {
    const auth = await requireAuthSession(req);
    if (!auth.ok) return auth.response;

    if (auth.role !== 'superadmin' && auth.role !== 'interno') {
      return NextResponse.json(
        { error: 'Solo el equipo interno de AMEX puede subir fotos de embalaje o boletas.' },
        { status: 403 }
      );
    }

    if (!isR2Configured()) {
      return NextResponse.json(
        { error: 'Cloudflare R2 no está configurado en el servidor.' },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const cleanId = String(id || '').trim();
    if (!cleanId) {
      return NextResponse.json({ error: 'ID de solicitud requerido.' }, { status: 400 });
    }

    const { data: solicitud, error: solErr } = await auth.portalAdmin
      .from('solicitudes_rotulo_agencia')
      .select('id, codigo_solicitud, cliente_nombre, estado, embalado_por_id')
      .eq('id', cleanId)
      .maybeSingle();

    if (solErr || !solicitud) {
      return NextResponse.json({ error: 'Aviso de agencia no encontrado.' }, { status: 404 });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const tipoRaw = String(formData.get('tipo') || '').trim().toUpperCase() as RotuloEvidenciaTipo;

    if (tipoRaw !== 'EMBALAJE' && tipoRaw !== 'BOLETA') {
      return NextResponse.json(
        { error: 'Tipo de evidencia inválido. Usa EMBALAJE o BOLETA.' },
        { status: 400 }
      );
    }

    const isSuper = auth.role === 'superadmin';
    if (tipoRaw === 'EMBALAJE') {
      if (!isSuper && !auth.rotulosPermissions.puedeEmbalar) {
        return NextResponse.json(
          { error: 'No tienes permiso para subir fotos de embalaje.' },
          { status: 403 }
        );
      }
      if (solicitud.estado !== 'EN_PREPARACION' && solicitud.estado !== 'EMBALADO' && !isSuper) {
        return NextResponse.json(
          { error: 'Solo se pueden subir fotos de embalaje en avisos En Preparación o Embalados.' },
          { status: 409 }
        );
      }
      if (
        solicitud.estado === 'EMBALADO' &&
        !isSuper &&
        !(auth.rotulosPermissions.puedePreparar && auth.rotulosPermissions.puedeDespachar) &&
        solicitud.embalado_por_id !== auth.user.id
      ) {
        return NextResponse.json(
          { error: 'Solo quien embaló este pedido, Supervisor o Gerencia puede añadir más fotos.' },
          { status: 403 }
        );
      }
    } else {
      if (!isSuper && !auth.rotulosPermissions.puedeDespachar) {
        return NextResponse.json(
          { error: 'No tienes permiso para subir boletas de agencia.' },
          { status: 403 }
        );
      }
      if (solicitud.estado !== 'EMBALADO' && !isSuper) {
        return NextResponse.json(
          {
            error:
              solicitud.estado === 'DESPACHADO'
                ? 'Un envío despachado solo puede ser modificado por Gerencia (Superadmin).'
                : 'Primero debe completarse el paso de Embalado (con fotos) antes de subir la boleta.',
          },
          { status: 409 }
        );
      }
    }

    if (!file) {
      return NextResponse.json({ error: 'Adjunta un archivo válido.' }, { status: 400 });
    }

    const mime = String(file.type || '').toLowerCase().trim();
    const allowedSet = tipoRaw === 'BOLETA' ? ALLOWED_BOLETA_MIMES : ALLOWED_IMAGE_MIMES;
    if (!allowedSet.has(mime)) {
      return NextResponse.json(
        {
          error:
            tipoRaw === 'BOLETA'
              ? 'La boleta debe ser una imagen (JPG, PNG, WEBP) o un archivo PDF.'
              : 'Las fotos de embalaje deben ser imágenes (JPG, PNG o WEBP).',
        },
        { status: 400 }
      );
    }

    const maxBytes = mime === 'application/pdf' ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
    if (file.size <= 0 || file.size > maxBytes) {
      return NextResponse.json(
        {
          error:
            mime === 'application/pdf'
              ? 'El PDF supera el límite de 15 MB.'
              : 'La imagen supera el límite de 8 MB.',
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const subPath = buildRotuloEvidenceSubPath({
      tipo: tipoRaw,
      codigoSolicitud: solicitud.codigo_solicitud,
      clienteNombre: solicitud.cliente_nombre,
      mimeType: mime,
      originalFilename: file.name,
    });

    const uploaded = await uploadFileToR2(buffer, subPath, mime);
    uploadedR2Key = uploaded.key;

    const actorName =
      auth.internalProfile?.nombre_completo ||
      (typeof auth.user.user_metadata?.nombre_completo === 'string'
        ? auth.user.user_metadata.nombre_completo
        : auth.email);

    const safeFileName = (file.name || `evidencia.${mime === 'application/pdf' ? 'pdf' : 'webp'}`).slice(0, 140);

    const { data: inserted, error: insErr } = await auth.portalAdmin
      .from('solicitudes_rotulo_evidencias')
      .insert({
        solicitud_id: solicitud.id,
        tipo: tipoRaw,
        r2_key: uploaded.key,
        mime_type: mime,
        nombre_archivo: safeFileName,
        tamano_bytes: file.size,
        subido_por_id: auth.user.id,
        subido_por_email: auth.email,
        subido_por_nombre: actorName,
      })
      .select('id, solicitud_id, tipo, mime_type, nombre_archivo, tamano_bytes, subido_por_id, subido_por_email, subido_por_nombre, creado_en')
      .single();

    if (insErr || !inserted) {
      await deleteFileFromR2(uploaded.key);
      return NextResponse.json(
        { error: `No se pudo registrar la evidencia: ${insErr?.message || 'Error desconocido'}` },
        { status: 500 }
      );
    }

    await logRotuloAuditEvent(auth.portalAdmin, {
      usuarioEmail: auth.email,
      nombreCliente: solicitud.cliente_nombre,
      tipoEvento: tipoRaw === 'BOLETA' ? 'SUBIR_BOLETA_AGENCIA' : 'SUBIR_FOTO_EMBALAJE',
      detalles: {
        solicitud_id: solicitud.id,
        codigo_solicitud: solicitud.codigo_solicitud,
        evidencia_id: inserted.id,
        mime_type: mime,
        tamano_bytes: file.size,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        evidencia: {
          ...inserted,
          view_url: buildSignedEvidenceViewPath(inserted.id),
        },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (uploadedR2Key) {
      await deleteFileFromR2(uploadedR2Key);
    }
    const msg = err instanceof Error ? err.message : 'Error al subir evidencia a Cloudflare R2';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthSession(req);
    if (!auth.ok) return auth.response;

    if (auth.role !== 'superadmin' && auth.role !== 'interno') {
      return NextResponse.json({ error: 'Acceso denegado.' }, { status: 403 });
    }

    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    let evidenciaId = (searchParams.get('evidenciaId') || '').trim();
    if (!evidenciaId) {
      const body = await req.json().catch(() => ({}));
      evidenciaId = String(body?.evidenciaId || '').trim();
    }

    if (!id || !evidenciaId) {
      return NextResponse.json({ error: 'Falta id de solicitud o evidencia.' }, { status: 400 });
    }

    const { data: solicitud } = await auth.portalAdmin
      .from('solicitudes_rotulo_agencia')
      .select('id, estado, cliente_nombre, codigo_solicitud')
      .eq('id', id)
      .maybeSingle();

    if (!solicitud) {
      return NextResponse.json({ error: 'Aviso de agencia no encontrado.' }, { status: 404 });
    }

    const { data: ev } = await auth.portalAdmin
      .from('solicitudes_rotulo_evidencias')
      .select('*')
      .eq('id', evidenciaId)
      .eq('solicitud_id', solicitud.id)
      .maybeSingle();

    if (!ev) {
      return NextResponse.json({ error: 'Evidencia no encontrada.' }, { status: 404 });
    }

    const isSuper = auth.role === 'superadmin';
    const isSupervisor =
      isSuper ||
      (auth.rotulosPermissions.puedePreparar &&
        auth.rotulosPermissions.puedeEmbalar &&
        auth.rotulosPermissions.puedeDespachar);

    if (solicitud.estado === 'DESPACHADO' && !isSuper) {
      return NextResponse.json(
        { error: 'Un envío despachado solo puede ser editado por Gerencia (Superadmin).' },
        { status: 409 }
      );
    }

    if (!isSupervisor && ev.subido_por_id !== auth.user.id) {
      return NextResponse.json(
        { error: 'Solo quien subió la evidencia, un Supervisor o Gerencia puede eliminarla.' },
        { status: 403 }
      );
    }

    // No permitir dejar un envío EMBALADO o DESPACHADO con 0 evidencias del tipo obligatorio
    if (
      (solicitud.estado === 'EMBALADO' && ev.tipo === 'EMBALAJE') ||
      (solicitud.estado === 'DESPACHADO' && (ev.tipo === 'BOLETA' || ev.tipo === 'EMBALAJE'))
    ) {
      const { count } = await auth.portalAdmin
        .from('solicitudes_rotulo_evidencias')
        .select('id', { count: 'exact', head: true })
        .eq('solicitud_id', solicitud.id)
        .eq('tipo', ev.tipo);

      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          {
            error: `No puedes dejar el aviso en estado ${solicitud.estado} sin al menos 1 archivo de ${ev.tipo}. Sube primero el reemplazo.`,
          },
          { status: 409 }
        );
      }
    }

    const { error: delErr } = await auth.portalAdmin
      .from('solicitudes_rotulo_evidencias')
      .delete()
      .eq('id', ev.id);

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 500 });
    }

    await deleteFileFromR2(ev.r2_key);

    await logRotuloAuditEvent(auth.portalAdmin, {
      usuarioEmail: auth.email,
      nombreCliente: solicitud.cliente_nombre,
      tipoEvento: 'ELIMINAR_EVIDENCIA_ROTULO',
      detalles: {
        solicitud_id: solicitud.id,
        codigo_solicitud: solicitud.codigo_solicitud,
        evidencia_id: ev.id,
        tipo: ev.tipo,
      },
    });

    return NextResponse.json({ ok: true, deletedId: ev.id });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error al eliminar evidencia';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
