import test from 'node:test';
import assert from 'node:assert/strict';

import {
  shouldTriggerVersionReload,
  DEFAULT_RELOAD_COOLDOWN_MS,
} from '../lib/portal/liveReloadGuard.ts';

test('shouldTriggerVersionReload ignora modo dev-local, versiones iguales y sin conexión', () => {
  assert.equal(
    shouldTriggerVersionReload({
      localBuildId: 'dev-local',
      serverBuildId: 'dpl_123',
      isOnline: true,
    }),
    false
  );
  assert.equal(
    shouldTriggerVersionReload({
      localBuildId: 'dpl_123',
      serverBuildId: 'dev-local',
      isOnline: true,
    }),
    false
  );
  assert.equal(
    shouldTriggerVersionReload({
      localBuildId: 'dpl_123',
      serverBuildId: 'dpl_123',
      isOnline: true,
    }),
    false
  );
  assert.equal(
    shouldTriggerVersionReload({
      localBuildId: 'dpl_123',
      serverBuildId: 'dpl_456',
      isOnline: false,
    }),
    false
  );
});

test('shouldTriggerVersionReload dispara recarga solo ante build distinto y aplica protección antiloop', () => {
  const now = 1_700_000_000_000;

  assert.equal(
    shouldTriggerVersionReload({
      localBuildId: 'dpl_123',
      serverBuildId: 'dpl_456',
      isOnline: true,
      lastAttempt: null,
      nowMs: now,
    }),
    true
  );

  // Nunca recargar dos veces por el mismo serverBuildId
  assert.equal(
    shouldTriggerVersionReload({
      localBuildId: 'dpl_123',
      serverBuildId: 'dpl_456',
      isOnline: true,
      lastAttempt: { buildId: 'dpl_456', ts: now - 120_000 },
      nowMs: now,
    }),
    false
  );

  // Respetar cooldown mínimo entre recargas consecutivas incluso para otro build
  assert.equal(
    shouldTriggerVersionReload({
      localBuildId: 'dpl_123',
      serverBuildId: 'dpl_789',
      isOnline: true,
      lastAttempt: { buildId: 'dpl_456', ts: now - 5_000 },
      nowMs: now,
      cooldownMs: DEFAULT_RELOAD_COOLDOWN_MS,
    }),
    false
  );

  // Pasado el cooldown, un nuevo buildId sí dispara recarga
  assert.equal(
    shouldTriggerVersionReload({
      localBuildId: 'dpl_123',
      serverBuildId: 'dpl_789',
      isOnline: true,
      lastAttempt: { buildId: 'dpl_456', ts: now - DEFAULT_RELOAD_COOLDOWN_MS - 1000 },
      nowMs: now,
      cooldownMs: DEFAULT_RELOAD_COOLDOWN_MS,
    }),
    true
  );
});
