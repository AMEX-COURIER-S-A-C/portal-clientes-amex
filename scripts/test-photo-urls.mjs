import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const targetPath = path.join(repoRoot, specifier.slice(2)) + '.ts';
      return {
        shortCircuit: true,
        url: pathToFileURL(targetPath).href,
      };
    }
    return nextResolve(specifier, context);
  },
});

const {
  parseTibImageUrls,
  isValidPhotoTarget,
  isAuthorizedTibPhotoUrl,
  getPreferredInitialPhotoIndex,
  MAX_PHOTO_INDEX,
} = await import('../lib/portal/photo-urls.ts');

const {
  signPhotoToken,
  verifyPhotoToken,
  buildSignedPhotoPath,
} = await import('../lib/portal/photo-link.ts');

test('parseTibImageUrls soporta múltiples URLs separadas por coma y descarta vacíos/sin_imagen', () => {
  const raw = [
    'https://www.tibgrupo.com/cargo_system/data/img/warehouse/1.webp',
    ' https://www.tibgrupo.com/cargo_system/data/img/warehouse/2.webp ',
    'sin_imagen.jpg',
    'null',
    'undefined',
    '',
    'uploads/foto3.png',
  ].join(',');

  const parsed = parseTibImageUrls(raw);
  assert.deepEqual(parsed, [
    'https://www.tibgrupo.com/cargo_system/data/img/warehouse/1.webp',
    'https://www.tibgrupo.com/cargo_system/data/img/warehouse/2.webp',
    'https://www.tibcourier.com/global-courier/ajax/uploads/foto3.png',
  ]);
});

test('parseTibImageUrls retorna [] para nulos, vacíos o marcadores sin_imagen', () => {
  assert.deepEqual(parseTibImageUrls(null), []);
  assert.deepEqual(parseTibImageUrls(undefined), []);
  assert.deepEqual(parseTibImageUrls(''), []);
  assert.deepEqual(parseTibImageUrls('sin_imagen.png, null, undefined'), []);
});

test('isValidPhotoTarget valida formato de WR e índice 0..MAX_PHOTO_INDEX', () => {
  assert.equal(isValidPhotoTarget('WR000514468', 0), true);
  assert.equal(isValidPhotoTarget('WR000514468', 4), true);
  assert.equal(isValidPhotoTarget('WR000514468', MAX_PHOTO_INDEX), true);
  assert.equal(isValidPhotoTarget('WR000514468', -1), false);
  assert.equal(isValidPhotoTarget('WR000514468', MAX_PHOTO_INDEX + 1), false);
  assert.equal(isValidPhotoTarget('WR000514468', 1.5), false);
  assert.equal(isValidPhotoTarget('wr_invalido', 0), false);
});

test('isAuthorizedTibPhotoUrl autoriza solo HTTPS de tibcourier.com y tibgrupo.com', () => {
  assert.equal(
    isAuthorizedTibPhotoUrl('https://www.tibgrupo.com/cargo_system/data/img/warehouse/a.webp'),
    true,
  );
  assert.equal(
    isAuthorizedTibPhotoUrl('https://www.tibcourier.com/global-courier/ajax/a.png'),
    true,
  );
  assert.equal(
    isAuthorizedTibPhotoUrl('http://www.tibgrupo.com/a.webp'),
    false,
  );
  assert.equal(
    isAuthorizedTibPhotoUrl('https://evil.example.com/a.webp'),
    false,
  );
});

test('signPhotoToken, verifyPhotoToken y buildSignedPhotoPath generan rutas por índice (1-based)', () => {
  const secret = 'test-secret-key';
  const token0 = signPhotoToken('wr000514468', 0, secret);
  const token4 = signPhotoToken('WR000514468', 4, secret);

  assert.notEqual(token0, token4);
  assert.equal(verifyPhotoToken('WR000514468', 0, token0, secret), true);
  assert.equal(verifyPhotoToken('WR000514468', 4, token4, secret), true);
  assert.equal(verifyPhotoToken('WR000514468', 1, token0, secret), false);
  assert.equal(verifyPhotoToken('WR000514468', 0, token0, ''), false);

  assert.equal(
    buildSignedPhotoPath(' wr000514468 ', 4, secret),
    `/api/foto/WR000514468/5?t=${token4}`,
  );
});

test('getPreferredInitialPhotoIndex inicia en Foto 2 solo para capturas >= 4 fotos de tibgrupo.com', () => {
  assert.equal(
    getPreferredInitialPhotoIndex([
      'https://www.tibgrupo.com/cargo_system/data/img/warehouse/1.webp',
      'https://www.tibgrupo.com/cargo_system/data/img/warehouse/2.webp',
      'https://www.tibgrupo.com/cargo_system/data/img/warehouse/3.webp',
      'https://www.tibgrupo.com/cargo_system/data/img/warehouse/4.webp',
      'https://www.tibgrupo.com/cargo_system/data/img/warehouse/5.webp',
    ]),
    1,
  );

  assert.equal(
    getPreferredInitialPhotoIndex([
      'https://www.tibgrupo.com/cargo_system/data/img/warehouse/1.webp',
      'https://www.tibgrupo.com/cargo_system/data/img/warehouse/2.webp',
    ]),
    0,
  );

  assert.equal(
    getPreferredInitialPhotoIndex([
      'https://www.tibcourier.com/global-courier/ajax/1.png',
      'https://www.tibcourier.com/global-courier/ajax/2.png',
      'https://www.tibcourier.com/global-courier/ajax/3.png',
      'https://www.tibcourier.com/global-courier/ajax/4.png',
    ]),
    0,
  );

  assert.equal(getPreferredInitialPhotoIndex([]), 0);
});
