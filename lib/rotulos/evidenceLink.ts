import { createHmac, timingSafeEqual } from 'node:crypto';

function getEvidenceSigningSecret(): string {
  const explicit = (process.env.PHOTO_LINK_SECRET || '').trim();
  if (explicit) return explicit;
  const fallback = (process.env.PORTAL_SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return fallback ? `evidencia:${fallback}` : '';
}

export function signEvidenceToken(evidenciaId: string, expUnix: number, secret: string): string {
  return createHmac('sha256', secret)
    .update(`rotulo_evidencia:${evidenciaId}:${expUnix}`)
    .digest('base64url')
    .slice(0, 32);
}

export function verifyEvidenceToken(
  evidenciaId: string,
  expUnix: number,
  token: string,
  nowUnix = Math.floor(Date.now() / 1000)
): boolean {
  const secret = getEvidenceSigningSecret();
  if (!secret || !token || !Number.isFinite(expUnix) || expUnix < nowUnix) {
    return false;
  }
  const expected = Buffer.from(signEvidenceToken(evidenciaId, expUnix, secret));
  const received = Buffer.from(token);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export function buildSignedEvidenceViewPath(
  evidenciaId: string,
  ttlSeconds = 600
): string | undefined {
  const secret = getEvidenceSigningSecret();
  if (!secret) return undefined;
  const expUnix = Math.floor(Date.now() / 1000) + ttlSeconds;
  const token = signEvidenceToken(evidenciaId, expUnix, secret);
  return `/api/rotulos-boletas/evidencia/${encodeURIComponent(evidenciaId)}?exp=${expUnix}&t=${token}`;
}
