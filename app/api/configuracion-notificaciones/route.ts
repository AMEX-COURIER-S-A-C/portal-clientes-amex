import { NextResponse } from 'next/server';
import { requireSuperadminSession } from '@/lib/supabase/auth-guard';
import {
  DEFAULT_NIGHTLY_DIGEST_CONFIG,
  formatPeruTimeLabel,
  validateDigestSchedule,
} from '@/lib/portal/emailNotifications';
import { logRotuloAuditEvent } from '@/lib/rotulos/clientScope';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const auth = await requireSuperadminSession(req);
    if (!auth.ok) return auth.response;

    const { data, error } = await auth.portalAdmin
      .from('portal_notificaciones_config')
      .select(
        'hora_resumen_nocturno_pe, minuto_resumen_nocturno_pe, ultimo_resumen_fecha_pe, actualizado_en, actualizado_por_email'
      )
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      const code = (error as { code?: string }).code;
      if (code === '42P01' || code === 'PGRST205') {
        return NextResponse.json({
          success: true,
          migrationPending: true,
          config: DEFAULT_NIGHTLY_DIGEST_CONFIG,
        });
      }
      console.error('[API configuracion-notificaciones GET] Error:', error);
      return NextResponse.json({ error: `Error en base de datos: ${error.message}` }, { status: 500 });
    }

    const hora =
      typeof data?.hora_resumen_nocturno_pe === 'number'
        ? data.hora_resumen_nocturno_pe
        : DEFAULT_NIGHTLY_DIGEST_CONFIG.hora_resumen_nocturno_pe;
    const minuto: 0 | 30 = data?.minuto_resumen_nocturno_pe === 30 ? 30 : 0;

    return NextResponse.json({
      success: true,
      migrationPending: false,
      config: {
        hora_resumen_nocturno_pe: hora,
        minuto_resumen_nocturno_pe: minuto,
        ultimo_resumen_fecha_pe: data?.ultimo_resumen_fecha_pe || null,
        actualizado_en: data?.actualizado_en || null,
        actualizado_por_email: data?.actualizado_por_email || null,
      },
    });
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : 'Error al leer configuración de notificaciones';
    console.error('[API configuracion-notificaciones GET] Error:', err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const auth = await requireSuperadminSession(req);
    if (!auth.ok) return auth.response;

    const body = (await req.json().catch(() => ({}))) as {
      hora_resumen_nocturno_pe?: unknown;
      minuto_resumen_nocturno_pe?: unknown;
    };

    const validated = validateDigestSchedule(
      body.hora_resumen_nocturno_pe,
      body.minuto_resumen_nocturno_pe ?? 0
    );
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const { data: saved, error } = await auth.portalAdmin
      .from('portal_notificaciones_config')
      .upsert(
        {
          id: 1,
          hora_resumen_nocturno_pe: validated.hora,
          minuto_resumen_nocturno_pe: validated.minuto,
          actualizado_en: nowIso,
          actualizado_por_email: auth.email,
        },
        { onConflict: 'id' }
      )
      .select(
        'hora_resumen_nocturno_pe, minuto_resumen_nocturno_pe, ultimo_resumen_fecha_pe, actualizado_en, actualizado_por_email'
      )
      .single();

    if (error) {
      const code = (error as { code?: string }).code;
      if (code === '42P01' || code === 'PGRST205') {
        return NextResponse.json(
          {
            error:
              'Falta aplicar la migración 017_notificaciones_email_clientes.sql en Supabase para guardar la hora nocturna.',
          },
          { status: 503 }
        );
      }
      console.error('[API configuracion-notificaciones PUT] Error:', error);
      return NextResponse.json({ error: `Error en base de datos: ${error.message}` }, { status: 500 });
    }

    await logRotuloAuditEvent(auth.portalAdmin, {
      usuarioEmail: auth.email,
      nombreCliente: 'CONFIGURACION GLOBAL',
      tipoEvento: 'ACTUALIZAR_HORA_RESUMEN_NOCTURNO',
      detalles: {
        hora_resumen_nocturno_pe: validated.hora,
        minuto_resumen_nocturno_pe: validated.minuto,
      },
    });

    return NextResponse.json({
      success: true,
      config: saved,
      message: `Horario del resumen nocturno actualizado a ${formatPeruTimeLabel(
        validated.hora,
        validated.minuto
      )} (Hora Perú).`,
    });
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : 'Error al actualizar configuración de notificaciones';
    console.error('[API configuracion-notificaciones PUT] Error:', err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
