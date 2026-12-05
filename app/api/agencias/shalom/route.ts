import { NextResponse } from 'next/server';
import { requireAuthSession } from '@/lib/supabase/auth-guard';
import { searchShalomAgencies } from '@/lib/agencias/shalomCatalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAuthSession(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q') || '';
  const department = searchParams.get('department') || '';
  const province = searchParams.get('province') || '';
  const district = searchParams.get('district') || '';
  const airOnly = searchParams.get('airOnly') === '1';
  const rawLimit = Number(searchParams.get('limit') || 25);

  try {
    const result = await searchShalomAgencies({
      q,
      department,
      province,
      district,
      airOnly,
      limit: Number.isFinite(rawLimit) ? rawLimit : 25,
    });

    return NextResponse.json(
      { ok: true, ...result },
      {
        headers: {
          'Cache-Control': 'no-cache, max-age=0, must-revalidate',
          'X-Content-Type-Options': 'nosniff',
        },
      }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'No se pudo consultar el catálogo de agencias Shalom.' },
      { status: 500 }
    );
  }
}
