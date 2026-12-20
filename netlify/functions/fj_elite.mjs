// FinancialJuice Elite v2.0: zona privada de Radar (T20DIC-FJ). Solo para el dueño (Sander).
// - POST /api/fj-elite/ingest  → solo el conector del VPS (cabecera x-fj-push = FJ_PUSH_SECRET).
// - POST /api/fj-elite/login   → contraseña del dueño (hash scrypt en RADAR_OWNER_PW_HASH) → cookie firmada 90 días.
// - POST /api/fj-elite/logout
// - GET  /api/fj-elite         → titulares Elite + estado del conector, solo con la cookie del dueño.
// Los titulares viven en el almacén de Netlify Blobs 'fj-elite'. Nada de esto entra en el repo, en
// radar_news_full.json, en /api/radar-full ni en /api/iris-feed (lo comprueba test/fj_elite_t20dic.test.js).
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const FJ_STORE = 'fj-elite';
export const MAX_ITEMS = 400;
const COOKIE = 'fj_owner';
const LIFETIME_S = 90 * 86400;
const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 15 * 60_000;

const h = (v) => createHash('sha256').update(String(v)).digest();
export const safeEqual = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length > 0 && b.length > 0 && timingSafeEqual(h(a), h(b));

export function hashPassword(pw, salt = randomBytes(16).toString('hex')) {
  return `scrypt:${salt}:${scryptSync(String(pw), salt, 32).toString('hex')}`;
}
export function verifyPassword(pw, stored) {
  const [kind, salt, hex] = String(stored || '').split(':');
  if (kind !== 'scrypt' || !salt || !hex || typeof pw !== 'string' || !pw) return false;
  return timingSafeEqual(scryptSync(pw, salt, 32), Buffer.from(hex, 'hex'));
}
const sign = (key, v) => createHmac('sha256', key).update(v).digest('base64url');
export function makeSession(key, now = Date.now()) {
  const exp = String(now + LIFETIME_S * 1000), nonce = randomBytes(16).toString('base64url');
  return `${exp}.${nonce}.${sign(key, `${exp}.${nonce}`)}`;
}
export function sessionValid(cookieHeader, key, now = Date.now()) {
  if (!key) return false;
  const tok = String(cookieHeader || '').split(';').map((x) => x.trim()).find((x) => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || '';
  const [exp, nonce, sig] = tok.split('.');
  return Number(exp) > now && Number(exp) < now + LIFETIME_S * 1000 + 60_000 && !!nonce && safeEqual(sig, sign(key, `${exp}.${nonce}`));
}

export function mergeItems(prev, incoming, max = MAX_ITEMS) {
  const byId = new Map();
  for (const it of [...(prev || []), ...(incoming || [])]) {
    if (!it || typeof it.id !== 'string' || typeof it.title !== 'string') continue;
    const old = byId.get(it.id);
    byId.set(it.id, old ? { ...old, ...it, received_at: old.received_at || it.received_at } : it);
  }
  return [...byId.values()]
    .sort((a, b) => String(b.published_at || b.received_at).localeCompare(String(a.published_at || a.received_at)))
    .slice(0, max);
}

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', ...headers },
});

async function store() {
  const { getStore } = await import('@netlify/blobs');
  return getStore(FJ_STORE);
}

export default async (req) => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/fj-elite\/?/, '').replace(/\/$/, '');
  const env = (k) => (globalThis.Netlify?.env?.get?.(k) ?? process.env[k]) || '';
  const ownerKey = env('RADAR_OWNER_KEY');

  if (req.method === 'POST' && route === 'ingest') {
    if (!safeEqual(req.headers.get('x-fj-push') || '', env('FJ_PUSH_SECRET'))) return json(401, { error: 'no autorizado' });
    let body; try { body = await req.json(); } catch { return json(400, { error: 'json' }); }
    const s = await store();
    const prev = (await s.get('items', { type: 'json' })) || [];
    const items = mergeItems(prev, Array.isArray(body.items) ? body.items.slice(0, 200) : []);
    await s.setJSON('items', items);
    await s.setJSON('state', { ...(body.state || {}), pushed_at: new Date().toISOString() });
    return json(200, { ok: true, items: items.length });
  }

  if (req.method === 'POST' && route === 'login') {
    const s = await store();
    const fails = ((await s.get('login_fails', { type: 'json' })) || []).filter((t) => Date.now() - t < FAIL_WINDOW_MS);
    if (fails.length >= MAX_FAILS) return json(429, { error: 'Demasiados intentos. Espera 15 minutos.' });
    let pw = ''; try { pw = (await req.json()).password; } catch { /* vacío */ }
    const stored = env('RADAR_OWNER_PW_HASH');
    if (!stored || !ownerKey) return json(503, { error: 'La contraseña del dueño aún no está configurada.' });
    if (!verifyPassword(pw, stored)) { fails.push(Date.now()); await s.setJSON('login_fails', fails); return json(401, { error: 'Contraseña incorrecta' }); }
    await s.setJSON('login_fails', []);
    return json(200, { ok: true }, { 'set-cookie': `${COOKIE}=${makeSession(ownerKey)}; Path=/api/fj-elite; Max-Age=${LIFETIME_S}; HttpOnly; Secure; SameSite=Strict` });
  }

  if (req.method === 'POST' && route === 'logout') {
    return json(200, { ok: true }, { 'set-cookie': `${COOKIE}=; Path=/api/fj-elite; Max-Age=0; HttpOnly; Secure; SameSite=Strict` });
  }

  if (req.method === 'GET' && route === '') {
    if (!sessionValid(req.headers.get('cookie'), ownerKey)) return json(401, { error: 'privado', login: true });
    const s = await store();
    const [items, state] = await Promise.all([s.get('items', { type: 'json' }), s.get('state', { type: 'json' })]);
    return json(200, { items: items || [], state: state || null, served_at: new Date().toISOString() });
  }

  return json(404, { error: 'no encontrado' });
};

export const config = { path: ['/api/fj-elite', '/api/fj-elite/*'] };
