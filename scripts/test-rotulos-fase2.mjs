import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canClientMutateEstado,
  mapSolicitudToModulo8Slot,
  sanitizeSearchForPostgrest,
  validateAndNormalizeSolicitud,
  validateStaffTransition,
} from '../lib/rotulos/validation.ts';

test('validateAndNormalizeSolicitud valida Shalom, otras agencias y documentos peruanos', () => {
  const shalomOk = validateAndNormalizeSolicitud({
    agencia_carrier: 'SHALOM',
    shalom_ter_id: 582,
    shalom_agencia_nombre: 'AREQUIPA - YANAHUARA',
    modalidad_envio: 'AEREO',
    departamento: 'AREQUIPA',
    provincia: 'AREQUIPA',
    distrito: 'YANAHUARA',
    direccion_agencia: 'Av. Ejército 420',
    destinatario_nombre: 'yanira perez',
    destinatario_dni: '74829104',
    destinatario_celular: '987 654 321',
    cajas_estimadas: 2,
    siglas: 'ya-15',
  });
  assert.equal(shalomOk.ok, true);
  if (shalomOk.ok) {
    assert.equal(shalomOk.data.destinatario_nombre, 'YANIRA PEREZ');
    assert.equal(shalomOk.data.destinatario_celular, '987654321');
    assert.equal(shalomOk.data.siglas, 'YA-15');
    assert.equal(shalomOk.data.modalidad_envio, 'AEREO');
  }

  const shalomNoMode = validateAndNormalizeSolicitud({
    agencia_carrier: 'SHALOM',
    shalom_agencia_nombre: 'AREQUIPA - YANAHUARA',
    destinatario_nombre: 'YANIRA PEREZ',
    destinatario_dni: '74829104',
    destinatario_celular: '987654321',
  });
  assert.equal(shalomNoMode.ok, false);

  const olvaNoMode = validateAndNormalizeSolicitud({
    agencia_carrier: 'OLVA',
    departamento: 'CUSCO',
    provincia: 'CUSCO',
    distrito: 'WANCHAQ',
    direccion_agencia: 'Av. Cultura 100',
    destinatario_nombre: 'JUAN QUISPE',
    destinatario_dni: '12345678',
    destinatario_celular: '987654321',
  });
  assert.equal(olvaNoMode.ok, false);

  const olvaAereoOk = validateAndNormalizeSolicitud({
    agencia_carrier: 'OLVA',
    modalidad_envio: 'AEREO',
    departamento: 'CUSCO',
    provincia: 'CUSCO',
    distrito: 'WANCHAQ',
    direccion_agencia: 'Av. Cultura 100',
    destinatario_nombre: 'JUAN QUISPE',
    destinatario_dni: '12345678',
    destinatario_celular: '987654321',
  });
  assert.equal(olvaAereoOk.ok, true);
  if (olvaAereoOk.ok) {
    assert.equal(olvaAereoOk.data.modalidad_envio, 'AEREO');
  }

  const badPhone = validateAndNormalizeSolicitud({
    agencia_carrier: 'OLVA',
    modalidad_envio: 'TERRESTRE',
    departamento: 'CUSCO',
    provincia: 'CUSCO',
    distrito: 'WANCHAQ',
    direccion_agencia: 'Av. Cultura 100',
    destinatario_nombre: 'JUAN QUISPE',
    destinatario_dni: '12345678',
    destinatario_celular: '887654321',
  });
  assert.equal(badPhone.ok, false);
});

test('canClientMutateEstado bloquea edición apenas sale de PENDIENTE', () => {
  assert.equal(canClientMutateEstado('PENDIENTE'), true);
  assert.equal(canClientMutateEstado('EN_PREPARACION'), false);
  assert.equal(canClientMutateEstado('DESPACHADO'), false);
  assert.equal(canClientMutateEstado('ANULADO'), false);
});

test('validateStaffTransition hace cumplir permisos granulares y flujo simplificado de 4 estados', () => {
  const atcPerms = { puedePreparar: true, puedeEmbalar: false, puedeDespachar: true };
  const almacenPerms = { puedePreparar: false, puedeEmbalar: true, puedeDespachar: true };
  const supervisorPerms = { puedePreparar: true, puedeEmbalar: true, puedeDespachar: true };

  // Almacén sin puedePreparar no puede aprobar PENDIENTE -> EN_PREPARACION
  const almacenTryPrep = validateStaffTransition({
    solicitud: {
      estado: 'PENDIENTE',
      agencia_carrier: 'SHALOM',
      preparado_por_id: null,
      embalado_por_id: null,
      bultos_reales: null,
      numero_orden: null,
      codigo_orden: null,
      codigo_recojo: null,
    },
    targetEstado: 'EN_PREPARACION',
    actorRole: 'interno',
    actorUserId: 'u-alm',
    perms: almacenPerms,
    embalajeEvidenceCount: 0,
    boletaEvidenceCount: 0,
  });
  assert.equal(almacenTryPrep.ok, false);
  if (!almacenTryPrep.ok) assert.equal(almacenTryPrep.status, 403);

  // ATC sí puede pasar PENDIENTE -> EN_PREPARACION
  const atcPrep = validateStaffTransition({
    solicitud: {
      estado: 'PENDIENTE',
      agencia_carrier: 'SHALOM',
      preparado_por_id: null,
      embalado_por_id: null,
      bultos_reales: null,
      numero_orden: null,
      codigo_orden: null,
      codigo_recojo: null,
    },
    targetEstado: 'EN_PREPARACION',
    actorRole: 'interno',
    actorUserId: 'u-atc',
    perms: atcPerms,
    embalajeEvidenceCount: 0,
    boletaEvidenceCount: 0,
  });
  assert.equal(atcPrep.ok, true);

  // No se puede saltar PENDIENTE -> DESPACHADO sin pasar por EN_PREPARACION
  const skipPrep = validateStaffTransition({
    solicitud: {
      estado: 'PENDIENTE',
      agencia_carrier: 'SHALOM',
      preparado_por_id: null,
      embalado_por_id: null,
      bultos_reales: 1,
      numero_orden: null,
      codigo_orden: null,
      codigo_recojo: null,
    },
    targetEstado: 'DESPACHADO',
    actorRole: 'superadmin',
    actorUserId: 'u-admin',
    perms: supervisorPerms,
    bultosReales: 1,
    numeroOrden: '95294190',
    codigoOrden: '7HH7',
    codigoRecojo: '4921',
    embalajeEvidenceCount: 0,
    boletaEvidenceCount: 1,
  });
  assert.equal(skipPrep.ok, false);

  // EN_PREPARACION -> DESPACHADO exige bultos_reales >= 1 y boleta, pero fotos de embalaje son opcionales
  const despachoMissingBultos = validateStaffTransition({
    solicitud: {
      estado: 'EN_PREPARACION',
      agencia_carrier: 'SHALOM',
      preparado_por_id: 'u-atc',
      embalado_por_id: null,
      bultos_reales: null,
      numero_orden: null,
      codigo_orden: null,
      codigo_recojo: null,
    },
    targetEstado: 'DESPACHADO',
    actorRole: 'interno',
    actorUserId: 'u-alm',
    perms: almacenPerms,
    bultosReales: 0,
    numeroOrden: '95294190',
    codigoOrden: '7HH7',
    codigoRecojo: '4921',
    embalajeEvidenceCount: 0,
    boletaEvidenceCount: 1,
  });
  assert.equal(despachoMissingBultos.ok, false);

  // SHALOM EN_PREPARACION -> DESPACHADO exige boleta + 3 códigos obligatorios (numero_orden, codigo_orden, codigo_recojo)
  const shalomMissingCodigoOrden = validateStaffTransition({
    solicitud: {
      estado: 'EN_PREPARACION',
      agencia_carrier: 'SHALOM',
      preparado_por_id: 'u-atc',
      embalado_por_id: null,
      bultos_reales: 3,
      numero_orden: null,
      codigo_orden: null,
      codigo_recojo: null,
    },
    targetEstado: 'DESPACHADO',
    actorRole: 'interno',
    actorUserId: 'u-atc',
    perms: atcPerms,
    numeroOrden: '95294190',
    codigoOrden: '',
    codigoRecojo: '4921',
    embalajeEvidenceCount: 0,
    boletaEvidenceCount: 1,
  });
  assert.equal(shalomMissingCodigoOrden.ok, false);

  // SHALOM EN_PREPARACION -> DESPACHADO pasa con 0 fotos de embalaje (opcionales)
  const shalomDespachoSinFotosEmbalaje = validateStaffTransition({
    solicitud: {
      estado: 'EN_PREPARACION',
      agencia_carrier: 'SHALOM',
      preparado_por_id: 'u-atc',
      embalado_por_id: null,
      bultos_reales: null,
      numero_orden: null,
      codigo_orden: null,
      codigo_recojo: null,
    },
    targetEstado: 'DESPACHADO',
    actorRole: 'interno',
    actorUserId: 'u-atc',
    perms: atcPerms,
    bultosReales: 3,
    numeroOrden: '95294190',
    codigoOrden: '7HH7',
    codigoRecojo: '4921',
    embalajeEvidenceCount: 0,
    boletaEvidenceCount: 1,
  });
  assert.equal(shalomDespachoSinFotosEmbalaje.ok, true);

  // Otras agencias no exigen codigo_orden, pero sí numero_orden + codigo_recojo + boleta + bultos
  const olvaDespachoOk = validateStaffTransition({
    solicitud: {
      estado: 'EN_PREPARACION',
      agencia_carrier: 'OLVA',
      preparado_por_id: 'u-atc',
      embalado_por_id: null,
      bultos_reales: 1,
      numero_orden: null,
      codigo_orden: null,
      codigo_recojo: null,
    },
    targetEstado: 'DESPACHADO',
    actorRole: 'interno',
    actorUserId: 'u-atc',
    perms: atcPerms,
    numeroOrden: 'OLV-2026-881',
    codigoRecojo: '9912',
    embalajeEvidenceCount: 0,
    boletaEvidenceCount: 1,
  });
  assert.equal(olvaDespachoOk.ok, true);

  // Otro colaborador sin supervisión no puede devolver EN_PREPARACION -> PENDIENTE
  const otherPreparerRevert = validateStaffTransition({
    solicitud: {
      estado: 'EN_PREPARACION',
      agencia_carrier: 'SHALOM',
      preparado_por_id: 'u-atc-1',
      embalado_por_id: null,
      bultos_reales: null,
      numero_orden: null,
      codigo_orden: null,
      codigo_recojo: null,
    },
    targetEstado: 'PENDIENTE',
    actorRole: 'interno',
    actorUserId: 'u-atc-2',
    perms: atcPerms,
    motivoObservacion: '',
    embalajeEvidenceCount: 0,
    boletaEvidenceCount: 0,
  });
  assert.equal(otherPreparerRevert.ok, false);
  if (!otherPreparerRevert.ok) assert.equal(otherPreparerRevert.status, 403);

  // El mismo preparador sí puede devolver EN_PREPARACION -> PENDIENTE incluso sin motivo obligatorio
  const samePreparerRevert = validateStaffTransition({
    solicitud: {
      estado: 'EN_PREPARACION',
      agencia_carrier: 'SHALOM',
      preparado_por_id: 'u-atc-1',
      embalado_por_id: null,
      bultos_reales: null,
      numero_orden: null,
      codigo_orden: null,
      codigo_recojo: null,
    },
    targetEstado: 'PENDIENTE',
    actorRole: 'interno',
    actorUserId: 'u-atc-1',
    perms: atcPerms,
    motivoObservacion: '',
    embalajeEvidenceCount: 0,
    boletaEvidenceCount: 0,
  });
  assert.equal(samePreparerRevert.ok, true);

  // Solo Superadmin puede revertir DESPACHADO -> EN_PREPARACION
  const supervisorTryReopen = validateStaffTransition({
    solicitud: {
      estado: 'DESPACHADO',
      agencia_carrier: 'SHALOM',
      preparado_por_id: 'u-atc',
      embalado_por_id: 'u-alm',
      bultos_reales: 2,
      numero_orden: '95294190',
      codigo_orden: '7HH7',
      codigo_recojo: '4921',
    },
    targetEstado: 'EN_PREPARACION',
    actorRole: 'interno',
    actorUserId: 'u-sup',
    perms: supervisorPerms,
    embalajeEvidenceCount: 0,
    boletaEvidenceCount: 1,
  });
  assert.equal(supervisorTryReopen.ok, false);
  if (!supervisorTryReopen.ok) assert.equal(supervisorTryReopen.status, 403);

  const superadminReopen = validateStaffTransition({
    solicitud: {
      estado: 'DESPACHADO',
      agencia_carrier: 'SHALOM',
      preparado_por_id: 'u-atc',
      embalado_por_id: 'u-alm',
      bultos_reales: 2,
      numero_orden: '95294190',
      codigo_orden: '7HH7',
      codigo_recojo: '4921',
    },
    targetEstado: 'EN_PREPARACION',
    actorRole: 'superadmin',
    actorUserId: 'u-admin',
    perms: supervisorPerms,
    embalajeEvidenceCount: 0,
    boletaEvidenceCount: 1,
  });
  assert.equal(superadminReopen.ok, true);
});

test('sanitizeSearchForPostgrest limpia operadores reservados y mapSolicitudToModulo8Slot mapea correctamente', () => {
  assert.equal(sanitizeSearchForPostgrest('YANIRA,(test).%'), 'YANIRA test');

  const mapped = mapSolicitudToModulo8Slot({
    id: 'id-1',
    codigo_solicitud: 'ROT-2026-0001',
    cliente_id: 'cli-1',
    cliente_nombre: 'CORPORACION FRAGMANI',
    creado_por_email: 'fragmani@example.com',
    estado: 'EN_PREPARACION',
    agencia_carrier: 'CRUZ_DEL_SUR',
    agencia_otra: null,
    shalom_ter_id: null,
    shalom_agencia_nombre: null,
    modalidad_envio: 'AEREO',
    departamento: 'AREQUIPA',
    provincia: 'AREQUIPA',
    distrito: 'AREQUIPA',
    direccion_agencia: 'TERMINAL TERRESTRE',
    destinatario_nombre: 'CARLOS MENDOZA',
    destinatario_dni: '44556677',
    destinatario_celular: '999888777',
    siglas: 'FRG-01',
    cajas_estimadas: 4,
    referencia_cliente: 'Lote Martes',
    observaciones_cliente: null,
    observado_por_id: null,
    observado_por_nombre: null,
    observado_en: null,
    motivo_observacion: null,
    preparado_por_id: 'u-atc',
    preparado_por_nombre: 'MARIA ATC',
    preparado_en: '2026-12-05T10:00:00Z',
    embalado_por_id: null,
    embalado_por_nombre: null,
    embalado_en: null,
    bultos_reales: null,
    notas_embalaje: null,
    despachado_por_id: null,
    despachado_por_nombre: null,
    despachado_en: null,
    numero_orden: null,
    codigo_orden: null,
    codigo_recojo: null,
    notas_despacho: null,
    importado_erp_en: null,
    importado_erp_por: null,
    erp_lote_id: null,
    anulado_en: null,
    anulado_por_email: null,
    creado_en: '2026-12-05T09:00:00Z',
    actualizado_en: '2026-12-05T10:00:00Z',
  });

  assert.equal(mapped.slotData.agencia, 'CRUZ DEL SUR');
  assert.equal(mapped.slotData.modalidad, 'AEREO');
  assert.equal(mapped.slotData.destino, 'AREQUIPA / AREQUIPA / AREQUIPA - TERMINAL TERRESTRE');
  assert.equal(mapped.slotData.totalCajas, '4');

  const mappedShalom = mapSolicitudToModulo8Slot({
    id: 'id-2',
    codigo_solicitud: 'ROT-2026-0002',
    cliente_id: 'cli-1',
    cliente_nombre: 'CORPORACION FRAGMANI',
    creado_por_email: 'fragmani@example.com',
    estado: 'EN_PREPARACION',
    agencia_carrier: 'SHALOM',
    agencia_otra: null,
    shalom_ter_id: 49,
    shalom_agencia_nombre: 'PEDRO RUIZ',
    modalidad_envio: 'TERRESTRE',
    departamento: 'AMAZONAS',
    provincia: 'BONGARA',
    distrito: 'JAZAN',
    direccion_agencia: 'AV. SACSAHUAMAN N° 513, REF. A MEDIA CUADRA DE LA UGEL',
    destinatario_nombre: 'ELENA TORRES',
    destinatario_dni: '74829104',
    destinatario_celular: '987654321',
    siglas: 'FRG-02',
    cajas_estimadas: 2,
    referencia_cliente: null,
    observaciones_cliente: null,
    observado_por_id: null,
    observado_por_nombre: null,
    observado_en: null,
    motivo_observacion: null,
    preparado_por_id: 'u-atc',
    preparado_por_nombre: 'MARIA ATC',
    preparado_en: '2026-12-05T10:00:00Z',
    embalado_por_id: null,
    embalado_por_nombre: null,
    embalado_en: null,
    bultos_reales: null,
    notas_embalaje: null,
    despachado_por_id: null,
    despachado_por_nombre: null,
    despachado_en: null,
    numero_orden: null,
    codigo_orden: null,
    codigo_recojo: null,
    notas_despacho: null,
    importado_erp_en: null,
    importado_erp_por: null,
    erp_lote_id: null,
    anulado_en: null,
    anulado_por_email: null,
    creado_en: '2026-12-05T09:00:00Z',
    actualizado_en: '2026-12-05T10:00:00Z',
  });

  assert.equal(
    mappedShalom.slotData.destino,
    'AMAZONAS / BONGARA / JAZAN - PEDRO RUIZ (AV. SACSAHUAMAN N° 513, REF. A MEDIA CUADRA DE LA UGEL)'
  );
});
