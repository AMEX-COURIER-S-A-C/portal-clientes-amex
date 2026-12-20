import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SlidingWindowRateLimiter,
  buildRateLimitHeaders,
  checkRateLimits,
  getClientIp,
} from '../lib/security/rateLimit.ts';
import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
} from '../lib/security/csp.ts';
import {
  GENERIC_RECOVERY_MESSAGE,
  isInternalAuthEmail,
  isValidRecoveryEmail,
  normalizeRecoveryEmail,
} from '../lib/security/passwordRecovery.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

test('SlidingWindowRateLimiter bloquea al superar límite y libera al expirar la ventana', () => {
  const limiter = new SlidingWindowRateLimiter(500);
  const rule = { bucket: 'test:login', limit: 3, windowMs: 10_000 };

  const t0 = 1_700_000_000_000;
  const r1 = limiter.consume(rule, '1.2.3.4', t0);
  const r2 = limiter.consume(rule, '1.2.3.4', t0 + 1_000);
  const r3 = limiter.consume(rule, '1.2.3.4', t0 + 2_000);
  const r4 = limiter.consume(rule, '1.2.3.4', t0 + 3_000);

  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 2);
  assert.equal(r2.remaining, 1);
  assert.equal(r3.remaining, 0);
  assert.equal(r4.allowed, false);
  assert.equal(r4.remaining, 0);
  assert.equal(r4.retryAfterSeconds, 7);

  const headers = buildRateLimitHeaders(r4);
  assert.equal(headers['X-RateLimit-Limit'], '3');
  assert.equal(headers['X-RateLimit-Remaining'], '0');
  assert.equal(headers['Retry-After'], '7');

  // Al expirar el primer intento (t0 + 10_001), vuelve a permitir
  const r5 = limiter.consume(rule, '1.2.3.4', t0 + 10_001);
  assert.equal(r5.allowed, true);
});

test('SlidingWindowRateLimiter respeta reset de cuenta y tope máximo de entradas', () => {
  const limiter = new SlidingWindowRateLimiter(100);
  const rule = { bucket: 'test:acct', limit: 2, windowMs: 60_000 };

  limiter.consume(rule, 'user-a', 1000);
  limiter.consume(rule, 'user-a', 2000);
  assert.equal(limiter.consume(rule, 'user-a', 3000).allowed, false);

  limiter.reset('test:acct', 'user-a');
  assert.equal(limiter.consume(rule, 'user-a', 4000).allowed, true);

  for (let i = 0; i < 150; i += 1) {
    limiter.consume(rule, `ip-${i}`, 5000 + i);
  }
  assert.ok(limiter.size <= 100);
});

test('checkRateLimits combina múltiples buckets y getClientIp prioriza cabeceras de proxy', () => {
  const limiter = new SlidingWindowRateLimiter(200);
  const ipRule = { bucket: 'ip', limit: 5, windowMs: 60_000 };
  const acctRule = { bucket: 'acct', limit: 2, windowMs: 60_000 };

  assert.equal(
    checkRateLimits(
      [
        { rule: ipRule, key: '10.0.0.1' },
        { rule: acctRule, key: '10.0.0.1:a@b.com' },
      ],
      limiter,
      1000
    ).allowed,
    true
  );
  assert.equal(
    checkRateLimits(
      [
        { rule: ipRule, key: '10.0.0.1' },
        { rule: acctRule, key: '10.0.0.1:a@b.com' },
      ],
      limiter,
      2000
    ).allowed,
    true
  );
  // Tercer intento en misma cuenta se bloquea aunque IP aún tenga cupo
  const blocked = checkRateLimits(
    [
      { rule: ipRule, key: '10.0.0.1' },
      { rule: acctRule, key: '10.0.0.1:a@b.com' },
    ],
    limiter,
    3000
  );
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.limit, 2);

  const req = new Request('https://clientes.sistemaamexcourier.online/api/auth/login', {
    headers: {
      'x-vercel-forwarded-for': '200.48.10.25, 10.0.0.1',
      'x-forwarded-for': '192.168.0.1',
    },
  });
  assert.equal(getClientIp(req), '200.48.10.25');
});

test('buildSecurityHeaders promueve CSP activa sin Report-Only y añade HSTS solo en producción', () => {
  const prodHeaders = buildSecurityHeaders({
    isProduction: true,
    supabaseUrl: 'https://custom.supabase.co/rest/v1',
    r2PublicUrl: 'https://cdn.amex.example/media',
  });
  const devHeaders = buildSecurityHeaders({ isProduction: false });

  const prodMap = new Map(prodHeaders.map((h) => [h.key, h.value]));
  const devMap = new Map(devHeaders.map((h) => [h.key, h.value]));

  assert.equal(prodMap.has('Content-Security-Policy-Report-Only'), false);
  assert.equal(devMap.has('Content-Security-Policy-Report-Only'), false);

  const prodCsp = prodMap.get('Content-Security-Policy') || '';
  const devCsp = devMap.get('Content-Security-Policy') || '';

  assert.ok(prodCsp.includes("default-src 'self'"));
  assert.ok(!prodCsp.includes("'unsafe-eval'"));
  assert.ok(prodCsp.includes('upgrade-insecure-requests'));
  assert.ok(prodCsp.includes('https://custom.supabase.co'));
  assert.ok(prodCsp.includes('wss://custom.supabase.co'));
  assert.ok(prodCsp.includes('https://cdn.amex.example'));
  assert.ok((prodMap.get('Strict-Transport-Security') || '').includes('max-age=63072000'));

  assert.ok(devCsp.includes("'unsafe-eval'"));
  assert.ok(!devCsp.includes('upgrade-insecure-requests'));
  assert.equal(devMap.has('Strict-Transport-Security'), false);

  // URL inválida en env debe caer al fallback seguro sin romper CSP
  const fallbackCsp = buildContentSecurityPolicy({
    isProduction: true,
    supabaseUrl: 'javascript:alert(1)',
  });
  assert.ok(!fallbackCsp.includes('javascript:'));
  assert.ok(fallbackCsp.includes('https://zftkbolgcnnkkdfzmtix.supabase.co'));
});

test('passwordRecovery valida correos, normaliza y excluye dominio interno', () => {
  assert.equal(normalizeRecoveryEmail('  Cliente@AMEX.com  '), 'cliente@amex.com');
  assert.equal(isValidRecoveryEmail('cliente@amex.com'), true);
  assert.equal(isValidRecoveryEmail('usuario.amex'), false);
  assert.equal(isValidRecoveryEmail(''), false);
  assert.equal(isInternalAuthEmail('operador@interno.amex.local'), true);
  assert.equal(isInternalAuthEmail('cliente@gmail.com'), false);
  assert.ok(GENERIC_RECOVERY_MESSAGE.includes('Si el correo está registrado'));
});

test('Regresión de seguridad: /registro cerrado, login sin bypass 4xx, error boundaries presentes', () => {
  const registroSrc = fs.readFileSync(path.join(repoRoot, 'app/registro/page.tsx'), 'utf8');
  assert.ok(!registroSrc.includes('signUp('), '/registro no debe permitir auth.signUp público');
  assert.ok(!registroSrc.includes('clientes_portal'), '/registro no debe escribir en clientes_portal');

  const loginPageSrc = fs.readFileSync(path.join(repoRoot, 'app/login/page.tsx'), 'utf8');
  assert.ok(loginPageSrc.includes('/api/auth/recuperar-password'));
  assert.ok(loginPageSrc.includes('shouldBlockFallback'));

  const loginApiSrc = fs.readFileSync(path.join(repoRoot, 'app/api/auth/login/route.ts'), 'utf8');
  assert.ok(loginApiSrc.includes('checkRateLimits'));
  assert.ok(loginApiSrc.includes('status: 429'));

  const recoveryApiSrc = fs.readFileSync(
    path.join(repoRoot, 'app/api/auth/recuperar-password/route.ts'),
    'utf8'
  );
  assert.ok(recoveryApiSrc.includes('GENERIC_RECOVERY_MESSAGE'));
  assert.ok(recoveryApiSrc.includes('clientes_portal'));

  assert.equal(fs.existsSync(path.join(repoRoot, 'app/error.tsx')), true);
  assert.equal(fs.existsSync(path.join(repoRoot, 'app/global-error.tsx')), true);
  assert.equal(fs.existsSync(path.join(repoRoot, 'app/not-found.tsx')), true);
});
