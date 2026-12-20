import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { hashPassword, verifyPassword, makeSession, sessionValid, mergeItems, safeEqual, FJ_STORE } from '../netlify/functions/fj_elite.mjs';
import { eliteStatus } from '../public/elite.js';

test('T20DIC-FJ: contraseña del dueño con scrypt; nunca acepta vacía ni otra', () => {
  const h = hashPassword('correcta-larga-123');
  assert.ok(h.startsWith('scrypt:'));
  assert.equal(verifyPassword('correcta-larga-123', h), true);
  assert.equal(verifyPassword('otra', h), false);
  assert.equal(verifyPassword('', h), false);
  assert.equal(verifyPassword('correcta-larga-123', ''), false);
});

test('T20DIC-FJ: la cookie del dueño va firmada y caduca', () => {
  const key = 'k'.repeat(64), now = Date.now();
  const tok = makeSession(key, now);
  assert.equal(sessionValid(`a=1; fj_owner=${tok}`, key, now), true);
  assert.equal(sessionValid(`fj_owner=${tok}`, 'otra-clave'.repeat(8), now), false);
  assert.equal(sessionValid(`fj_owner=${tok}x`, key, now), false);
  assert.equal(sessionValid(`fj_owner=${tok}`, key, now + 91 * 86400_000), false);
  assert.equal(sessionValid('', key, now), false);
  assert.equal(sessionValid(`fj_owner=${tok}`, '', now), false);
  assert.equal(safeEqual('', ''), false, 'un secreto vacío nunca autoriza');
});

test('T20DIC-FJ: fusión de titulares sin duplicados, actualiza y conserva la hora de llegada', () => {
  const a = { id: '1', title: 'A', published_at: '2026-12-20T10:00:00Z', received_at: 'r1' };
  const b = { id: '2', title: 'B', published_at: '2026-12-20T11:00:00Z', received_at: 'r2' };
  const a2 = { id: '1', title: 'A (updated)', published_at: '2026-12-20T10:00:00Z', received_at: 'r3' };
  const m = mergeItems([a], [b, a2]);
  assert.deepEqual(m.map((x) => x.id), ['2', '1']);
  assert.equal(m[1].title, 'A (updated)');
  assert.equal(m[1].received_at, 'r1');
  assert.equal(mergeItems([], Array.from({ length: 10 }, (_, i) => ({ id: String(i), title: 't', published_at: `2026-12-20T0${i}:00:00Z` })), 3).length, 3);
});

test('T20DIC-FJ: estados honestos del bloque Elite', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  const p = '2026-12-20T11:59:30Z';
  assert.equal(eliteStatus({ status: 'ok', ws_live: true, elite: true, pushed_at: p }, now).kind, 'ok');
  assert.equal(eliteStatus({ status: 'degraded', ws_live: false, elite: true, pushed_at: p }, now).kind, 'warn');
  assert.equal(eliteStatus({ status: 'session_expired', elite: false, pushed_at: p }, now).kind, 'down');
  assert.equal(eliteStatus({ status: 'ok', ws_live: true, elite: true, pushed_at: '2026-12-20T11:50:00Z' }, now).kind, 'down');
  assert.equal(eliteStatus(null, now).kind, 'down');
});

test('T20DIC-FJ: los titulares Elite nunca salen por lo público', () => {
  // El almacén fj-elite solo lo usa su propia función: ni radar_live (/api/radar-full, /api/iris-feed) ni el colector.
  const files = [
    ...readdirSync(new URL('../netlify/functions/', import.meta.url)).filter((f) => f !== 'fj_elite.mjs').map((f) => `../netlify/functions/${f}`),
    ...readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `../src/${f}`),
    ...readdirSync(new URL('../scripts/', import.meta.url)).filter((f) => /\.(m?js)$/.test(f)).map((f) => `../scripts/${f}`),
  ];
  for (const f of files) {
    const code = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(!code.includes(`'${FJ_STORE}'`) && !code.includes('financialjuice-elite'), `${f} no debe tocar la Elite`);
  }
  const data = readdirSync(new URL('../public/data/', import.meta.url)).filter((f) => f.endsWith('.json'));
  for (const f of data) assert.ok(!readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8').includes('financialjuice-elite'), `public/data/${f}`);
  // La lectura exige sesión del dueño; la ingesta, el secreto del VPS.
  const fn = readFileSync(new URL('../netlify/functions/fj_elite.mjs', import.meta.url), 'utf8');
  assert.match(fn, /if \(!sessionValid\(req\.headers\.get\('cookie'\), ownerKey\)\) return json\(401/);
  assert.match(fn, /if \(!safeEqual\(req\.headers\.get\('x-fj-push'\) \|\| '', env\('FJ_PUSH_SECRET'\)\)\) return json\(401/);
  assert.match(fn, /HttpOnly; Secure; SameSite=Strict/);
});
