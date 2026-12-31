import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  applyCreationStreamEvent,
  createInitialCreationJob,
  doesSearchQueryHideClient,
  parseNdjsonLines,
  validateClientCreationDraft,
} from '../lib/portal/clientCreation.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const SAMPLE_DRAFT = {
  nombre_completo: '  anthony molina ',
  email: '  AnthonyM0lina705@Gmail.com ',
  alias_palabras_clave: ['ANTHONY MOLINA'],
  palabras_clave_grupo: [],
  acceso_rotulos: false,
  notif_email_recibido: true,
  notif_email_enviado: false,
  notif_email_entregado: false,
};

test('validateClientCreationDraft valida campos requeridos, formato de correo y duplicados en vivo', () => {
  const emptyRes = validateClientCreationDraft({ nombre_completo: ' ', email: '' }, []);
  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.nombreError);
  assert.ok(emptyRes.emailError);
  assert.equal(emptyRes.isDuplicateEmail, false);

  const badEmailRes = validateClientCreationDraft(
    { nombre_completo: 'ANTHONY MOLINA', email: 'correo-invalido' },
    []
  );
  assert.equal(badEmailRes.valid, false);
  assert.equal(badEmailRes.nombreError, null);
  assert.ok(badEmailRes.emailError);
  assert.equal(badEmailRes.isDuplicateEmail, false);

  const dupRes = validateClientCreationDraft(
    { nombre_completo: 'ANTHONY MOLINA', email: '  ANTHONYM0LINA705@GMAIL.COM ' },
    ['anthonym0lina705@gmail.com']
  );
  assert.equal(dupRes.valid, false);
  assert.equal(dupRes.isDuplicateEmail, true);
  assert.match(dupRes.emailError || '', /ya está registrado/i);

  const okRes = validateClientCreationDraft(SAMPLE_DRAFT, ['otro@gmail.com']);
  assert.equal(okRes.valid, true);
  assert.equal(okRes.nombreError, null);
  assert.equal(okRes.emailError, null);
  assert.equal(okRes.normalizedEmail, 'anthonym0lina705@gmail.com');
});

test('createInitialCreationJob y applyCreationStreamEvent recorren las 3 etapas reales hasta completar', () => {
  let job = createInitialCreationJob(SAMPLE_DRAFT, 1000);
  assert.equal(job.status, 'running');
  assert.equal(job.draft.nombre_completo, 'ANTHONY MOLINA');
  assert.equal(job.draft.email, 'anthonym0lina705@gmail.com');
  assert.equal(job.stages.account.status, 'active');
  assert.equal(job.stages.email.status, 'pending');
  assert.equal(job.stages.packages.status, 'pending');

  job = applyCreationStreamEvent(job, {
    type: 'stage',
    stage: 'account',
    status: 'done',
    detail: 'Cuenta y perfil creados',
    user: { id: 'usr-1', email: 'anthonym0lina705@gmail.com', nombre_completo: 'ANTHONY MOLINA' },
  });
  assert.equal(job.stages.account.status, 'done');
  assert.equal(job.createdUser?.id, 'usr-1');

  job = applyCreationStreamEvent(job, {
    type: 'stage',
    stage: 'email',
    status: 'done',
    detail: 'Enlace enviado',
  });
  job = applyCreationStreamEvent(job, {
    type: 'stage',
    stage: 'packages',
    status: 'active',
    detail: 'Sincronizando TIB...',
  });
  assert.equal(job.stages.email.status, 'done');
  assert.equal(job.stages.packages.status, 'active');

  job = applyCreationStreamEvent(
    job,
    {
      type: 'done',
      success: true,
      user: { id: 'usr-1', email: 'anthonym0lina705@gmail.com', nombre_completo: 'ANTHONY MOLINA' },
      email_enviado: true,
      email_error: null,
      paquetes_vinculados: 34,
      mensaje: 'Usuario registrado exitosamente.',
    },
    3400
  );

  assert.equal(job.status, 'completed');
  assert.equal(job.paquetesVinculados, 34);
  assert.equal(job.completedAt, 3400);
  assert.equal(job.stages.packages.status, 'done');
  assert.match(job.stages.packages.detail, /34 paquetes vinculados/);
});

test('applyCreationStreamEvent maneja advertencia de correo Resend y errores recuperables', () => {
  const warningJob = applyCreationStreamEvent(createInitialCreationJob(SAMPLE_DRAFT, 1000), {
    type: 'done',
    success: true,
    user: { id: 'usr-2', email: 'anthonym0lina705@gmail.com', nombre_completo: 'ANTHONY MOLINA' },
    email_enviado: false,
    email_error: 'Resend rate limit',
    paquetes_vinculados: 12,
    mensaje: 'Usuario registrado con advertencia de correo.',
  });
  assert.equal(warningJob.status, 'completed_with_warning');
  assert.equal(warningJob.stages.email.status, 'warning');
  assert.equal(warningJob.stages.packages.status, 'done');

  const errorJob = applyCreationStreamEvent(createInitialCreationJob(SAMPLE_DRAFT, 1000), {
    type: 'error',
    stage: 'account',
    status: 409,
    error: 'Correo duplicado',
  });
  assert.equal(errorJob.status, 'error');
  assert.equal(errorJob.stages.account.status, 'error');
  assert.equal(errorJob.errorMessage, 'Correo duplicado');
  assert.equal(errorJob.draft.email, 'anthonym0lina705@gmail.com');
});

test('parseNdjsonLines maneja fragmentos partidos entre chunks y líneas incompletas', () => {
  const chunk1 = '{"type":"stage","stage":"account","status":"done"}\n{"type":"stage","sta';
  const res1 = parseNdjsonLines(chunk1);
  assert.equal(res1.events.length, 1);
  assert.equal(res1.events[0].type, 'stage');
  assert.equal(res1.remaining, '{"type":"stage","sta');

  const chunk2 = `${res1.remaining}ge":"email","status":"done"}\nnot-json\n`;
  const res2 = parseNdjsonLines(chunk2);
  assert.equal(res2.events.length, 1);
  assert.equal(res2.events[0].type, 'stage');
  assert.equal(res2.remaining, '');
});

test('doesSearchQueryHideClient detecta si el filtro actual ocultaría al cliente recién creado', () => {
  assert.equal(doesSearchQueryHideClient('', SAMPLE_DRAFT), false);
  assert.equal(doesSearchQueryHideClient('anthony', SAMPLE_DRAFT), false);
  assert.equal(doesSearchQueryHideClient('m0lina705', SAMPLE_DRAFT), false);
  assert.equal(doesSearchQueryHideClient('erik platero', SAMPLE_DRAFT), true);
});

test('integración estructural: API NDJSON, modal panorámico 2 columnas y tracker en directorio', () => {
  const apiSrc = fs.readFileSync(path.join(repoRoot, 'app/api/crear-usuario/route.ts'), 'utf8');
  assert.match(apiSrc, /application\/x-ndjson/);
  assert.match(apiSrc, /NextResponse\.json\(result\.payload\)/);

  const modalSrc = fs.readFileSync(path.join(repoRoot, 'components/admin/AdminClientModals.tsx'), 'utf8');
  assert.match(modalSrc, /maxWidth="920px"/);
  assert.match(modalSrc, /amex-client-modal-grid/);
  assert.match(modalSrc, /validateClientCreationDraft/);

  const viewSrc = fs.readFileSync(path.join(repoRoot, 'components/admin/AdminConfigView.tsx'), 'utf8');
  assert.match(viewSrc, /ClientCreationProgressCard/);
  assert.match(viewSrc, /amex-row-highlight/);

  const pageSrc = fs.readFileSync(path.join(repoRoot, 'app/(portal)/configuracion/page.tsx'), 'utf8');
  assert.match(pageSrc, /setIsAddClientOpen\(false\)/);
  assert.match(pageSrc, /Accept:\s*'application\/x-ndjson, application\/json'/);
});
