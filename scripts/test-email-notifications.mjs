import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_CLIENT_EMAIL_NOTIF_PREFS,
  NIGHTLY_DIGEST_TIME_OPTIONS,
  formatPeruTimeLabel,
  normalizeClientEmailNotifPrefs,
  parseDigestScheduleValue,
  shouldRunNightlyDigest,
  validateDigestSchedule,
} from '../lib/portal/emailNotifications.ts';
import {
  buildLiveClientRulesMap,
  clientWantsStatusEmail,
  planNightlyDigestDispatch,
  shouldRunNightlyDigestDaemon,
} from '../worker/tib-mirror-daemon.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

test('normalizeClientEmailNotifPrefs aplica defaults oficiales (solo Recibido activo) y permite apagar los 3', () => {
  assert.deepEqual(normalizeClientEmailNotifPrefs(undefined), {
    notif_email_recibido: true,
    notif_email_enviado: false,
    notif_email_entregado: false,
  });
  assert.deepEqual(normalizeClientEmailNotifPrefs({}), DEFAULT_CLIENT_EMAIL_NOTIF_PREFS);

  assert.deepEqual(
    normalizeClientEmailNotifPrefs({
      notif_email_recibido: false,
      notif_email_enviado: false,
      notif_email_entregado: false,
    }),
    {
      notif_email_recibido: false,
      notif_email_enviado: false,
      notif_email_entregado: false,
    }
  );

  assert.deepEqual(
    normalizeClientEmailNotifPrefs({
      notif_email_enviado: true,
      notif_email_entregado: true,
    }),
    {
      notif_email_recibido: true,
      notif_email_enviado: true,
      notif_email_entregado: true,
    }
  );
});

test('validateDigestSchedule y parseDigestScheduleValue validan horas Perú en bloques de 30 min', () => {
  assert.equal(NIGHTLY_DIGEST_TIME_OPTIONS.length, 48);
  assert.equal(formatPeruTimeLabel(22, 0), '22:00 (10:00 p. m.)');
  assert.equal(formatPeruTimeLabel(0, 30), '00:30 (12:30 a. m.)');

  assert.deepEqual(validateDigestSchedule(22, 0), { ok: true, hora: 22, minuto: 0 });
  assert.deepEqual(parseDigestScheduleValue('21:30'), { ok: true, hora: 21, minuto: 30 });
  assert.equal(validateDigestSchedule(24, 0).ok, false);
  assert.equal(validateDigestSchedule(22, 15).ok, false);
  assert.equal(parseDigestScheduleValue('invalid').ok, false);
});

test('shouldRunNightlyDigest y shouldRunNightlyDigestDaemon respetan hora Perú (UTC-5) y evitan doble ejecución diaria', () => {
  // 2026-12-20 21:59:00 PE = 2026-12-21T02:59:00Z
  const beforeCutoffMs = Date.parse('2026-12-21T02:59:00Z');
  // 2026-12-20 22:00:00 PE = 2026-12-21T03:00:00Z
  const atCutoffMs = Date.parse('2026-12-21T03:00:00Z');
  // 2026-12-20 22:15:00 PE = 2026-12-21T03:15:00Z
  const afterCutoffMs = Date.parse('2026-12-21T03:15:00Z');
  // 2026-12-21 00:05:00 PE = 2026-12-21T05:05:00Z
  const nextMorningMs = Date.parse('2026-12-21T05:05:00Z');

  const cfg = {
    hora_resumen_nocturno_pe: 22,
    minuto_resumen_nocturno_pe: 0,
    ultimo_resumen_fecha_pe: '2026-12-19',
  };

  assert.equal(shouldRunNightlyDigest(cfg, beforeCutoffMs).shouldRun, false);
  assert.equal(shouldRunNightlyDigestDaemon(cfg, beforeCutoffMs).shouldRun, false);

  const atRes = shouldRunNightlyDigest(cfg, atCutoffMs);
  assert.equal(atRes.shouldRun, true);
  assert.equal(atRes.todayPeru, '2026-12-20');
  assert.equal(shouldRunNightlyDigestDaemon(cfg, atCutoffMs).shouldRun, true);

  // Ya ejecutado hoy -> no vuelve a disparar
  const alreadyRanCfg = { ...cfg, ultimo_resumen_fecha_pe: '2026-12-20' };
  assert.equal(shouldRunNightlyDigest(alreadyRanCfg, afterCutoffMs).shouldRun, false);
  assert.equal(shouldRunNightlyDigestDaemon(alreadyRanCfg, afterCutoffMs).shouldRun, false);

  // Al día siguiente antes de las 22:00 tampoco dispara
  assert.equal(shouldRunNightlyDigest(alreadyRanCfg, nextMorningMs).shouldRun, false);
});

test('planNightlyDigestDispatch separa ENVIADO y ENTREGADO en 2 correos, prioriza estado final del día y cancela desactivados', () => {
  const liveRules = buildLiveClientRulesMap([
    {
      email: 'vip@cliente.com',
      nombre_completo: 'CLIENTE VIP',
      activo: true,
      alias_palabras_clave: ['AMEX VIP'],
      palabras_clave_grupo: [],
      notif_email_recibido: true,
      notif_email_enviado: true,
      notif_email_entregado: true,
    },
    {
      email: 'apagado@cliente.com',
      nombre_completo: 'CLIENTE APAGADO',
      activo: true,
      alias_palabras_clave: ['AMEX APAGADO'],
      palabras_clave_grupo: [],
      notif_email_recibido: false,
      notif_email_enviado: false,
      notif_email_entregado: false,
    },
    {
      email: 'default@cliente.com',
      nombre_completo: 'CLIENTE DEFAULT',
      activo: true,
      alias_palabras_clave: ['AMEX DEFAULT'],
      palabras_clave_grupo: [],
    },
  ]);

  assert.equal(clientWantsStatusEmail(liveRules, 'default@cliente.com', 'RECIBIDO'), true);
  assert.equal(clientWantsStatusEmail(liveRules, 'default@cliente.com', 'ENVIADO'), false);
  assert.equal(clientWantsStatusEmail(liveRules, 'default@cliente.com', 'ENTREGADO'), false);
  assert.equal(clientWantsStatusEmail(liveRules, 'apagado@cliente.com', 'RECIBIDO'), false);

  const pendingRows = [
    // WR000100 solo ENVIADO -> debe salir en correo 1 (ENVIADO)
    {
      id: 'row-1',
      usuario_email: 'vip@cliente.com',
      numero_recibo_bodega: 'WR000100',
      estado_objetivo: 'ENVIADO',
      nombre_consignatario: 'AMEX VIP',
      tracking: 'TRK-100',
      peso_kg: 1.5,
    },
    // WR000200 pasó a ENVIADO y luego a ENTREGADO el mismo día -> ENVIADO pasa a SUPERADO, solo sale en ENTREGADO
    {
      id: 'row-2',
      usuario_email: 'vip@cliente.com',
      numero_recibo_bodega: 'WR000200',
      estado_objetivo: 'ENVIADO',
      nombre_consignatario: 'AMEX VIP',
      tracking: 'TRK-200',
      peso_kg: 2.0,
    },
    {
      id: 'row-3',
      usuario_email: 'vip@cliente.com',
      numero_recibo_bodega: 'WR000200',
      estado_objetivo: 'ENTREGADO',
      nombre_consignatario: 'AMEX VIP',
      tracking: 'TRK-200',
      peso_kg: 2.0,
    },
    // Cliente con alertas apagadas antes del corte -> CANCELADO
    {
      id: 'row-4',
      usuario_email: 'apagado@cliente.com',
      numero_recibo_bodega: 'WR000300',
      estado_objetivo: 'ENVIADO',
      nombre_consignatario: 'AMEX APAGADO',
      tracking: 'TRK-300',
      peso_kg: 0.8,
    },
    // Consignatario que ya no pertenece al cliente -> CANCELADO
    {
      id: 'row-5',
      usuario_email: 'vip@cliente.com',
      numero_recibo_bodega: 'WR000400',
      estado_objetivo: 'ENTREGADO',
      nombre_consignatario: 'OTRO CONSIGNATARIO',
      tracking: 'TRK-400',
      peso_kg: 1.2,
    },
  ];

  const plan = planNightlyDigestDispatch(pendingRows, liveRules);

  assert.deepEqual(plan.cancelIds.sort(), ['row-4', 'row-5']);
  assert.deepEqual(plan.supersededIds, ['row-2']);
  assert.equal(plan.dispatches.length, 2);

  const flightDispatch = plan.dispatches.find((d) => d.estado === 'ENVIADO');
  const deliveredDispatch = plan.dispatches.find((d) => d.estado === 'ENTREGADO');
  assert.ok(flightDispatch);
  assert.ok(deliveredDispatch);
  assert.deepEqual(
    flightDispatch.items.map((it) => it.numero_recibo_bodega),
    ['WR000100']
  );
  assert.deepEqual(
    deliveredDispatch.items.map((it) => it.numero_recibo_bodega),
    ['WR000200']
  );
});

test('Migración 017 y endpoints de notificaciones existen con defaults correctos', () => {
  const migrationSql = fs.readFileSync(
    path.join(repoRoot, 'scripts/migrations/017_notificaciones_email_clientes.sql'),
    'utf8'
  );
  assert.ok(migrationSql.includes('notif_email_recibido boolean NOT NULL DEFAULT true'));
  assert.ok(migrationSql.includes('notif_email_enviado boolean NOT NULL DEFAULT false'));
  assert.ok(migrationSql.includes('notif_email_entregado boolean NOT NULL DEFAULT false'));
  assert.ok(migrationSql.includes('portal_notificaciones_config'));
  assert.ok(migrationSql.includes('cola_notificaciones_diarias'));

  assert.equal(
    fs.existsSync(path.join(repoRoot, 'app/api/actualizar-notificaciones-cliente/route.ts')),
    true
  );
  assert.equal(
    fs.existsSync(path.join(repoRoot, 'app/api/configuracion-notificaciones/route.ts')),
    true
  );
});
