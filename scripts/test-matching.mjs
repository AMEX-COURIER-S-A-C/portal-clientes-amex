import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyClientScopeFilter,
  buildExactPostgresPattern,
  buildGroupPostgresPattern,
  buildPostgrestMatchingOrFilter,
  EMPTY_SCOPE_SENTINEL_UUID,
  estimateClientPackagesFromCatalog,
  matchesConsigneeRule,
  matchesExactConsignee,
  matchesGroupKeyword,
  normalizeCatalogPackageEntries,
  normalizeMatchingRules,
  validateExactConsigneesAgainstCatalog,
} from '../lib/portal/matching.ts';
import {
  nextPackagesSortOrder,
  sortClientsByTotalPackages,
} from '../lib/portal/clientDirectorySort.ts';
import { resolveConsignatarioEnterMatch } from '../lib/portal/keywords.ts';
import { isImeComposingEvent } from '../lib/portal/keyboard.ts';
import {
  buildLiveClientRulesMap,
  clientMatchesConsigneeLive,
} from '../worker/tib-mirror-daemon.mjs';

test('Caso JAVIER: nombre_completo no se inyecta y exactos bloquean terceros', () => {
  const rules = normalizeMatchingRules({
    exactConsignees: ['AMEX JAVIER AMEX', 'AMEX JAVIER VALERO'],
    groupKeywords: [],
    fallbackNombre: 'JAVIER',
    applyFallbackWhenEmpty: true,
  });

  assert.deepEqual(rules.exactConsignees, ['AMEX JAVIER AMEX', 'AMEX JAVIER VALERO']);
  assert.deepEqual(rules.groupKeywords, []);

  assert.equal(matchesConsigneeRule('AMEX JAVIER AMEX', rules.exactConsignees, rules.groupKeywords), true);
  assert.equal(matchesConsigneeRule('  amex  javier   valero ', rules.exactConsignees, rules.groupKeywords), true);
  assert.equal(matchesConsigneeRule('AMEX JAVIER HURTADO', rules.exactConsignees, rules.groupKeywords), false);
  assert.equal(
    matchesConsigneeRule('AMEX HECTOR JAVIER ENDO GUTIERREZ RUTA', rules.exactConsignees, rules.groupKeywords),
    false
  );
});

test('Caso AURA y AMEX BRIGITTE: exactos no capturan CORDOVA ni LAURA/MAURA/ROSAURA', () => {
  const exactos = ['AMEX BRIGITTE', 'AMEX BRIGITTE PESANTES', 'AMEX BRIGITE AMEX'];

  assert.equal(matchesConsigneeRule('AMEX BRIGITTE', exactos, []), true);
  assert.equal(matchesConsigneeRule('AMEX BRIGITTE PESANTES', exactos, []), true);
  assert.equal(matchesConsigneeRule('AMEX BRIGITTE CORDOVA', exactos, []), false);
  assert.equal(matchesConsigneeRule('AMEX LAURA PEREZ', exactos, []), false);
  assert.equal(matchesConsigneeRule('AMEX MAURA MORALES', exactos, []), false);
  assert.equal(matchesConsigneeRule('AMEX MARIA ROSAURA CORDOVA GONGORA', exactos, []), false);
});

test('Palabra completa en siglas de agencia: AURA no captura LAURA y RUTA no captura FRUTA', () => {
  assert.equal(matchesGroupKeyword('AMEX AURA JESSENIA ZEVALLOS', 'AURA'), true);
  assert.equal(matchesGroupKeyword('AMEX GLX DAYRON CORREA AURA', 'AURA'), true);
  assert.equal(matchesGroupKeyword('AMEX LAURA PEREZ', 'AURA'), false);
  assert.equal(matchesGroupKeyword('AMEX MAURA MORALES', 'AURA'), false);
  assert.equal(matchesGroupKeyword('AMEX MARIA ROSAURA CORDOVA GONGORA', 'AURA'), false);

  assert.equal(matchesGroupKeyword('AMEX RUTA ERIKA', 'RUTA'), true);
  assert.equal(matchesGroupKeyword('AMEX HECTOR JAVIER ENDO GUTIERREZ RUTA', 'RUTA'), true);
  assert.equal(matchesGroupKeyword('AMEX FRUTA FRESCA', 'RUTA'), false);

  assert.equal(matchesGroupKeyword('AMEX  MDS ROSITA ALCANTARA', 'MDS'), true);
  assert.equal(matchesGroupKeyword('AMEX AMC DEIVY BARTUREN YOPLAC', 'AMC'), true);
  assert.equal(matchesGroupKeyword('AMEX CAMACHO', 'AMC'), false);
});

test('Caracteres especiales (barras y ñ) en exactos y generador PostgREST imatch', () => {
  assert.equal(matchesExactConsignee('AMEX / OSCAR FIGUEROA', 'AMEX / OSCAR FIGUEROA'), true);
  assert.equal(matchesExactConsignee('AMEX / OSCAR FIGUEROA OLIVA', 'AMEX / OSCAR FIGUEROA'), false);
  assert.equal(matchesExactConsignee('AMEX MARIA MUÑOZ', 'amex  maria muñoz'), true);

  assert.equal(buildExactPostgresPattern('AMEX / OSCAR FIGUEROA'), '^\\s*AMEX\\s+/\\s+OSCAR\\s+FIGUEROA\\s*$');
  assert.equal(buildGroupPostgresPattern('RUTA'), '\\yRUTA\\y');
  assert.equal(buildGroupPostgresPattern('AMEX'), null);
  assert.equal(buildGroupPostgresPattern('AB'), null);

  const orFilter = buildPostgrestMatchingOrFilter('nombre_consignatario', ['AMEX BRIGITTE'], ['RUTA']);
  assert.equal(
    orFilter,
    'nombre_consignatario.imatch."^\\\\s*AMEX\\\\s+BRIGITTE\\\\s*$",nombre_consignatario.imatch."\\\\yRUTA\\\\y"'
  );
});

test('Fallback de nombre_completo solo aplica en alta inicial vacía', () => {
  const createdEmpty = normalizeMatchingRules({
    exactConsignees: [],
    groupKeywords: [],
    fallbackNombre: 'NUEVO CLIENTE SAC',
    applyFallbackWhenEmpty: true,
  });
  assert.deepEqual(createdEmpty.exactConsignees, ['NUEVO CLIENTE SAC']);

  const updatedEmpty = normalizeMatchingRules({
    exactConsignees: [],
    groupKeywords: [],
    fallbackNombre: 'JAVIER',
    applyFallbackWhenEmpty: false,
  });
  assert.deepEqual(updatedEmpty.exactConsignees, []);
});

test('estimateClientPackagesFromCatalog suma reglas exactas y siglas sin capturar homónimos', () => {
  const catalog = normalizeCatalogPackageEntries([
    { nombre: '  amex   aura  jessenia ', total_paquetes: 120 },
    { nombre: 'AMEX LAURA PEREZ', total_paquetes: 50 },
    { nombre: 'AMEX BRIGITTE', total_paquetes: 40 },
    { nombre: 'AMEX BRIGITTE CORDOVA', total_paquetes: 15 },
    { nombre: '', total_paquetes: 999 },
  ]);

  assert.equal(catalog.length, 4);

  const totalAuraAndBrigitte = estimateClientPackagesFromCatalog(
    {
      exactConsignees: ['AMEX BRIGITTE'],
      groupKeywords: ['AURA'],
    },
    catalog
  );
  assert.equal(totalAuraAndBrigitte, 160);

  const totalSinReglas = estimateClientPackagesFromCatalog(
    {
      exactConsignees: [],
      groupKeywords: [],
    },
    catalog
  );
  assert.equal(totalSinReglas, 0);
});

test('sortClientsByTotalPackages cicla ordenamiento sin mutar y ubica Global en extremos', () => {
  assert.equal(nextPackagesSortOrder('default'), 'desc');
  assert.equal(nextPackagesSortOrder('desc'), 'asc');
  assert.equal(nextPackagesSortOrder('asc'), 'default');

  const isSuper = (email) => email === 'admin@amex.pe';
  const input = [
    { id: '1', email: 'uno@cliente.pe', paquetes_estimados: 10 },
    { id: '2', email: 'admin@amex.pe', paquetes_estimados: null },
    { id: '3', email: 'cero@cliente.pe', paquetes_estimados: 0 },
    { id: '4', email: 'top@cliente.pe', paquetes_estimados: 977 },
  ];

  const defaultRes = sortClientsByTotalPackages(input, 'default', isSuper);
  assert.deepEqual(defaultRes.map((c) => c.id), ['1', '2', '3', '4']);

  const descRes = sortClientsByTotalPackages(input, 'desc', isSuper);
  assert.deepEqual(descRes.map((c) => c.id), ['2', '4', '1', '3']);

  const ascRes = sortClientsByTotalPackages(input, 'asc', isSuper);
  assert.deepEqual(ascRes.map((c) => c.id), ['3', '1', '4', '2']);

  // Garantiza inmutabilidad del arreglo original
  assert.deepEqual(input.map((c) => c.id), ['1', '2', '3', '4']);
});

test('resolveConsignatarioEnterMatch selecciona coincidencia exacta o única y evita ambigüedad con múltiples resultados', () => {
  const options = [
    { nombre: 'AMEX BRIGITTE' },
    { nombre: 'AMEX BRIGITTE CORDOVA' },
  ];

  // Coincidencia exacta (tolerante a mayúsculas y espacios múltiples)
  assert.equal(resolveConsignatarioEnterMatch('  amex   brigitte ', options), 'AMEX BRIGITTE');

  // Múltiples opciones sin coincidencia exacta -> null (para dejar elegir en el desplegable)
  assert.equal(resolveConsignatarioEnterMatch('BRIGITTE', options), null);

  // Exactamente 1 opción disponible -> selecciona directamente
  assert.equal(
    resolveConsignatarioEnterMatch('FUSTER', [{ nombre: 'AMEX WALTER FUSTER' }]),
    'AMEX WALTER FUSTER'
  );

  // Texto vacío o lista vacía -> null
  assert.equal(resolveConsignatarioEnterMatch('   ', [{ nombre: 'AMEX WALTER FUSTER' }]), null);
  assert.equal(resolveConsignatarioEnterMatch('WALTER', []), null);
});

test('isImeComposingEvent detecta composición IME estándar y bug de keyCode 229 en Safari', () => {
  assert.equal(isImeComposingEvent({ isComposing: true, keyCode: 13 }), true);
  assert.equal(isImeComposingEvent({ nativeEvent: { isComposing: true, keyCode: 13 } }), true);
  assert.equal(isImeComposingEvent({ isComposing: false, keyCode: 229 }), true);
  assert.equal(isImeComposingEvent({ nativeEvent: { isComposing: false, keyCode: 229 } }), true);
  assert.equal(isImeComposingEvent({ isComposing: false, keyCode: 13 }), false);
  assert.equal(isImeComposingEvent({ nativeEvent: { isComposing: false, keyCode: 13 } }), false);
});

test('applyClientScopeFilter es estrictamente fail-closed cuando el cliente no tiene consignatarios', () => {
  const createMockQuery = () => {
    const calls = [];
    const q = {
      calls,
      or(filter) {
        calls.push({ method: 'or', filter });
        return q;
      },
      eq(col, val) {
        calls.push({ method: 'eq', col, val });
        return q;
      },
    };
    return q;
  };

  // Cliente regular al que se le quitaron todos los consignatarios: jamás cae en usuario_email
  const qEmpty = createMockQuery();
  applyClientScopeFilter(qEmpty, {
    isSuperadmin: false,
    isInternalStaff: false,
    hasGlobalWarehouseAccess: false,
    cleanEmail: 'maldonado4250@gmail.com',
    exactConsignees: [],
    groupKeywords: [],
    keywords: [],
  });
  assert.deepEqual(qEmpty.calls, [
    { method: 'eq', col: 'id', val: EMPTY_SCOPE_SENTINEL_UUID },
  ]);

  // Cliente regular con consignatario asignado: aplica filtro imatch
  const qAssigned = createMockQuery();
  applyClientScopeFilter(qAssigned, {
    isSuperadmin: false,
    isInternalStaff: false,
    hasGlobalWarehouseAccess: false,
    cleanEmail: 'maldonado4250@gmail.com',
    exactConsignees: ['AMEX IVAN SARAVIA'],
    groupKeywords: [],
    keywords: ['AMEX IVAN SARAVIA'],
  });
  assert.equal(qAssigned.calls.length, 1);
  assert.equal(qAssigned.calls[0].method, 'or');
  assert.match(qAssigned.calls[0].filter, /AMEX\\\\s\+IVAN\\\\s\+SARAVIA/);

  // Superadmin / interno: acceso global sin filtro
  const qAdmin = createMockQuery();
  applyClientScopeFilter(qAdmin, {
    isSuperadmin: true,
    isInternalStaff: false,
    hasGlobalWarehouseAccess: true,
    cleanEmail: 'sistemaamexcourier@gmail.com',
    exactConsignees: [],
    groupKeywords: [],
    keywords: [],
  });
  assert.deepEqual(qAdmin.calls, []);
});

test('Demonio VPS re-valida reglas en vivo y bloquea correos obsoletos tras quitar consignatario o desactivar', () => {
  const liveMap = buildLiveClientRulesMap([
    {
      email: 'maldonado4250@gmail.com',
      nombre_completo: 'MARTIN MALDONADO',
      activo: true,
      alias_palabras_clave: ['AMEX IVAN SARAVIA'],
      palabras_clave_grupo: [],
    },
    {
      email: 'inactivo@test.com',
      nombre_completo: 'INACTIVO',
      activo: false,
      alias_palabras_clave: ['AMEX JANIRA AMEX'],
      palabras_clave_grupo: [],
    },
    {
      email: 'agencia@test.com',
      nombre_completo: 'AGENCIA RUTA',
      activo: true,
      alias_palabras_clave: [],
      palabras_clave_grupo: ['RUTA'],
    },
  ]);

  assert.equal(clientMatchesConsigneeLive(liveMap, 'maldonado4250@gmail.com', 'AMEX JANIRA AMEX'), false);
  assert.equal(clientMatchesConsigneeLive(liveMap, 'maldonado4250@gmail.com', 'AMEX IVAN SARAVIA'), true);
  assert.equal(clientMatchesConsigneeLive(liveMap, 'inactivo@test.com', 'AMEX JANIRA AMEX'), false);
  assert.equal(clientMatchesConsigneeLive(liveMap, 'agencia@test.com', 'AMEX RUTA ERIKA'), true);
  assert.equal(clientMatchesConsigneeLive(liveMap, 'agencia@test.com', 'AMEX FRUTA FRESCA'), false);
});

test('validateExactConsigneesAgainstCatalog valida contra Catálogo Oficial TIB y respeta alias históricos al editar', () => {
  const catalog = ['AMEX JANIRA AMEX', '  amex  anthony   molina '];

  const okRes = validateExactConsigneesAgainstCatalog({
    exactConsignees: ['amex janira amex', 'AMEX ANTHONY MOLINA'],
    catalogNames: catalog,
  });
  assert.equal(okRes.valid, true);
  assert.deepEqual(okRes.invalidConsignees, []);
  assert.deepEqual(okRes.canonicalConsignees, ['AMEX JANIRA AMEX', 'AMEX ANTHONY MOLINA']);

  const rejectedRes = validateExactConsigneesAgainstCatalog({
    exactConsignees: ['AMEX JANIRA AMEX', 'VARIACION MANUAL INVENTADA'],
    catalogNames: catalog,
  });
  assert.equal(rejectedRes.valid, false);
  assert.deepEqual(rejectedRes.invalidConsignees, ['VARIACION MANUAL INVENTADA']);

  // En edición: preserva un alias heredado ya guardado, pero bloquea uno nuevo inexistente
  const editRes = validateExactConsigneesAgainstCatalog({
    exactConsignees: ['ALIAS HISTORICO ANTIGUO', 'AMEX JANIRA AMEX'],
    catalogNames: catalog,
    existingAllowed: ['ALIAS HISTORICO ANTIGUO'],
  });
  assert.equal(editRes.valid, true);
  assert.deepEqual(editRes.canonicalConsignees, ['ALIAS HISTORICO ANTIGUO', 'AMEX JANIRA AMEX']);

  const editRejectNew = validateExactConsigneesAgainstCatalog({
    exactConsignees: ['ALIAS HISTORICO ANTIGUO', 'NUEVO MANUAL NO EN TIB'],
    catalogNames: catalog,
    existingAllowed: ['ALIAS HISTORICO ANTIGUO'],
  });
  assert.equal(editRejectNew.valid, false);
  assert.deepEqual(editRejectNew.invalidConsignees, ['NUEVO MANUAL NO EN TIB']);
});

test('Regresión UI/API: solo existen 2 opciones (Catálogo TIB y Siglas de Agencia), sin variación manual ni fallback oculto', () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

  const modalSrc = fs.readFileSync(path.join(repoRoot, 'components/admin/AdminClientModals.tsx'), 'utf8');
  const editorSrc = fs.readFileSync(path.join(repoRoot, 'components/admin/MatchingRulesEditor.tsx'), 'utf8');
  const configPageSrc = fs.readFileSync(path.join(repoRoot, 'app/configurar/[id]/page.tsx'), 'utf8');
  const searchSrc = fs.readFileSync(path.join(repoRoot, 'components/admin/TibConsigneeSearchInput.tsx'), 'utf8');
  const createApiSrc = fs.readFileSync(path.join(repoRoot, 'app/api/crear-usuario/route.ts'), 'utf8');
  const updateApiSrc = fs.readFileSync(path.join(repoRoot, 'app/api/actualizar-usuario/route.ts'), 'utf8');

  for (const src of [modalSrc, editorSrc, configPageSrc, searchSrc]) {
    assert.doesNotMatch(src, /variaci[oó]n manual/i);
    assert.doesNotMatch(src, /texto manual/i);
  }

  assert.match(modalSrc, /MatchingRulesEditor/);
  assert.match(configPageSrc, /MatchingRulesEditor/);
  assert.match(createApiSrc, /verifyExactConsigneesInTibCatalog/);
  assert.match(createApiSrc, /applyFallbackWhenEmpty:\s*false/);
  assert.match(updateApiSrc, /verifyExactConsigneesInTibCatalog/);
  assert.match(updateApiSrc, /applyFallbackWhenEmpty:\s*false/);
});
