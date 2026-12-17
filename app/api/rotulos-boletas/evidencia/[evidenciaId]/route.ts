import { NextResponse } from 'next/server';
import { getPortalAdmin } from '@/lib/supabase/portal-admin';
import { requireAuthSession } from '@/lib/supabase/auth-guard';
import { getSignedR2ReadUrl } from '@/lib/r2/client';
import { verifyEvidenceToken } from '@/lib/rotulos/evidenceLink';
import { resolveClientePortalByEmail } from '@/lib/rotulos/clientScope';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ evidenciaId: string }> }
) {
  try {
    const { evidenciaId } = await context.params;
    const cleanEvidenciaId = String(evidenciaId || '').trim();
    if (!cleanEvidenciaId) {
      return NextResponse.json({ error: 'ID de evidencia requerido.' }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const expParam = Number(searchParams.get('exp') || 0);
    const tokenParam = (searchParams.get('t') || '').trim();
    const download = searchParams.get('download') === '1';
    const formatJson = searchParams.get('format') === 'json';

    const hasValidSignedToken =
      Boolean(tokenParam) && verifyEvidenceToken(cleanEvidenciaId, expParam, tokenParam);

    let portalAdmin = getPortalAdmin();

    if (!hasValidSignedToken) {
      const auth = await requireAuthSession(req, { portalAdmin });
      if (!auth.ok) return auth.response;
      portalAdmin = auth.portalAdmin;

      const { data: evCheck, error: evCheckErr } = await portalAdmin
        .from('solicitudes_rotulo_evidencias')
        .select('id, solicitud_id, r2_key, nombre_archivo')
        .eq('id', cleanEvidenciaId)
        .maybeSingle();

      if (evCheckErr || !evCheck) {
        return NextResponse.json({ error: 'Evidencia no encontrada.' }, { status: 404 });
      }

      if (auth.role === 'interno' && !auth.canAccessRotulos) {
        return NextResponse.json(
          { error: 'No tienes permiso para ver esta evidencia.' },
          { status: 403 }
        );
      }

      if (auth.role === 'cliente') {
        const cliente = await resolveClientePortalByEmail(portalAdmin, auth.email);
        const { data: sol } = await portalAdmin
          .from('solicitudes_rotulo_agencia')
          .select('cliente_id')
          .eq('id', evCheck.solicitud_id)
          .maybeSingle();

        if (
          !cliente ||
          !cliente.activo ||
          !cliente.acceso_rotulos ||
          !sol ||
          sol.cliente_id !== cliente.id
        ) {
          return NextResponse.json(
            { error: 'No tienes permiso para ver esta evidencia.' },
            { status: 403 }
          );
        }
      }

      const signedUrl = await getSignedR2ReadUrl(evCheck.r2_key, {
        download,
        fileName: evCheck.nombre_archivo,
        expiresInSeconds: 300,
      });

      if (formatJson) {
        return NextResponse.json({ ok: true, url: signedUrl });
      }

      const res = NextResponse.redirect(signedUrl, 302);
      res.headers.set('Cache-Control', 'private, max-age=240');
      return res;
    }

    const { data: ev, error: evErr } = await portalAdmin
      .from('solicitudes_rotulo_evidencias')
      .select('r2_key, nombre_archivo')
      .eq('id', cleanEvidenciaId)
      .maybeSingle();

    if (evErr || !ev) {
      return NextResponse.json({ error: 'Evidencia no encontrada.' }, { status: 404 });
    }

    const signedUrl = await getSignedR2ReadUrl(ev.r2_key, {
      download,
      fileName: ev.nombre_archivo,
      expiresInSeconds: 300,
    });

    if (formatJson) {
      return NextResponse.json({ ok: true, url: signedUrl });
    }

    const res = NextResponse.redirect(signedUrl, 302);
    res.headers.set('Cache-Control', 'private, max-age=240');
    return res;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error al recuperar evidencia desde R2';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
