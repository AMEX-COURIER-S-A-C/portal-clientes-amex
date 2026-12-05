import { timingSafeEqual } from 'node:crypto';

export function verifyBridgeSecretHeader(req: Request): { ok: true } | { ok: false; status: number; error: string } {
  const expectedSecret = (process.env.AMEX_PORTAL_BRIDGE_SECRET || '').trim();
  if (!expectedSecret) {
    return {
      ok: false,
      status: 503,
      error: 'Bridge no configurado en el servidor (falta AMEX_PORTAL_BRIDGE_SECRET).',
    };
  }

  const headerKey = (req.headers.get('x-amex-bridge-key') || '').trim();
  const authHeader = (req.headers.get('authorization') || '').trim();
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const received = headerKey || (bearerMatch?.[1]?.trim() || '');

  if (!received) {
    return { ok: false, status: 401, error: 'Falta credencial del puente AMEX.' };
  }

  const expectedBuf = Buffer.from(expectedSecret);
  const receivedBuf = Buffer.from(received);
  if (expectedBuf.length !== receivedBuf.length || !timingSafeEqual(expectedBuf, receivedBuf)) {
    return { ok: false, status: 403, error: 'Credencial del puente AMEX inválida.' };
  }

  return { ok: true };
}
