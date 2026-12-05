import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getPresetPermissionsForPerfil,
  inferRotulosPerfilFromPermissions,
  normalizeRotulosPerfil,
} from '../lib/portal/rotulosPermissions.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ubigeoPath = path.join(__dirname, '..', 'lib', 'data', 'peruUbigeo.json');

test('inferRotulosPerfilFromPermissions resuelve presets oficiales y PERSONALIZADO', () => {
  assert.equal(
    inferRotulosPerfilFromPermissions({ puedePreparar: false, puedeEmbalar: false, puedeDespachar: false }),
    'SIN_ACCESO'
  );
  assert.equal(
    inferRotulosPerfilFromPermissions({ puedePreparar: true, puedeEmbalar: false, puedeDespachar: true }),
    'ATC_COBRANZA'
  );
  assert.equal(
    inferRotulosPerfilFromPermissions({ puedePreparar: false, puedeEmbalar: true, puedeDespachar: true }),
    'ALMACEN'
  );
  assert.equal(
    inferRotulosPerfilFromPermissions({ puedePreparar: true, puedeEmbalar: true, puedeDespachar: true }),
    'SUPERVISOR'
  );
  assert.equal(
    inferRotulosPerfilFromPermissions({ puedePreparar: true, puedeEmbalar: true, puedeDespachar: false }),
    'PERSONALIZADO'
  );
});

test('getPresetPermissionsForPerfil retorna permisos esperados y null para PERSONALIZADO', () => {
  assert.deepEqual(getPresetPermissionsForPerfil('ATC_COBRANZA'), {
    puedePreparar: true,
    puedeEmbalar: false,
    puedeDespachar: true,
  });
  assert.deepEqual(getPresetPermissionsForPerfil('ALMACEN'), {
    puedePreparar: false,
    puedeEmbalar: true,
    puedeDespachar: true,
  });
  assert.equal(getPresetPermissionsForPerfil('PERSONALIZADO'), null);
  assert.equal(normalizeRotulosPerfil('invalido'), 'SIN_ACCESO');
});

test('peruUbigeo.json contiene 25 regiones y topónimos con ñ corregidos preservando Wanchaq', () => {
  const raw = fs.readFileSync(ubigeoPath, 'utf8');
  const data = JSON.parse(raw);
  assert.equal(Object.keys(data).length, 25);
  assert.ok(data['Áncash']?.Santa?.includes('Nepeña'));
  assert.ok(data['Arequipa']?.Camana?.includes('Ocoña'));
  assert.ok(data['Cusco']?.Cusco?.includes('Wanchaq'));
  assert.ok(data['Huancavelica']?.Tayacaja?.includes('Ñahuimpuquio'));
  assert.equal(raw.includes('Nepeqa'), false);
  assert.equal(raw.includes('Ocoqa'), false);
});

test('shalomAgenciesSnapshot.json contiene el catálogo nacional completo across 25 departamentos', () => {
  const snapshotPath = path.join(__dirname, '..', 'lib', 'data', 'shalomAgenciesSnapshot.json');
  const agencies = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
  assert.ok(Array.isArray(agencies));
  assert.ok(agencies.length >= 450, `Se esperaban >= 450 agencias, llegó ${agencies.length}`);
  const departments = new Set(agencies.map((a) => a.department));
  assert.equal(departments.size, 25);
});
