import { NextResponse } from 'next/server';
import { getPortalAdmin } from '@/lib/supabase/portal-admin';
import { verifyBridgeSecretHeader } from '@/lib/rotulos/bridgeAuth';
import { mapSolicitudToModulo8Slot } from '@/lib/rotulos/validation';
import type { SolicitudRotuloAgencia } from '@/lib/rotulos/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Bridge API para Módulo 8 (sistema-amex-courier).
 * Devuelve ÚNICAMENTE avisos ya validados en estado EN_PREPARACION.
 */
export async function GET(req: Request) {
  const auth = verifyBridgeSecretHeader(req);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  try {
    const { searchParams } = new URL(req.url);
    const onlyUnimported = searchParams.get('onlyUnimported') === '1';
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 50) || 50));

    const portalAdmin = getPortalAdmin();
    let query = portalAdmin
      .from('solicitudes_rotulo_agencia')
      .select('*')
      .eq('estado', 'EN_PREPARACION')
      .order('preparado_en', { ascending: true, nullsFirst: false })
      .order('creado_en', { ascending: true })
      .limit(limit);

    if (onlyUnimported) {
      query = query.is('importado_erp_en', null);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const items = ((data || []) as SolicitudRotuloAgencia[]).map(mapSolicitudToModulo8Slot);

    return NextResponse.json(
      {
        ok: true,
        total: items.length,
        items,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error consultando Bridge de Rótulos';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
