// FinancialJuice Elite v2.0: bloque privado de la Cinta (T20DIC-FJ). Solo el dueño, con su contraseña.
// Lee /api/fj-elite cada 4 s mientras la pestaña está visible. Sin sesión muestra el acceso.
const POLL_MS = 4000;
const STALE_MS = 3 * 60_000;
const box = typeof document !== 'undefined' ? document.getElementById('elite') : null;
let timer = null;
let lastTop = '';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hhmm = (iso) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '--:--'; };
const day = (iso) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) : ''; };

export function eliteStatus(state, now = Date.now()) {
  if (!state) return { kind: 'down', text: 'Sin datos del conector del VPS' };
  const pushedAge = now - Date.parse(state.pushed_at || 0);
  if (state.status === 'session_expired' || state.elite === false) return { kind: 'down', text: 'Sesión de FinancialJuice caducada: hay que volver a iniciarla en el VPS' };
  if (!(pushedAge < STALE_MS)) return { kind: 'down', text: `Conector del VPS sin latido desde ${hhmm(state.pushed_at)}` };
  if (state.status === 'ok' && state.ws_live) return { kind: 'ok', text: 'Elite en tiempo real' };
  return { kind: 'warn', text: 'Solo recuperación cada 60 s (canal en tiempo real caído)' };
}

function renderLogin(msg = '') {
  box.innerHTML = `<form class="elite-login" autocomplete="on">
      <span class="elite-badge">FinancialJuice Elite v2.0</span>
      <span class="muted">Zona privada.</span>
      <input type="password" name="password" placeholder="Contraseña" autocomplete="current-password" required />
      <button type="submit">Entrar</button>
      <span class="elite-err">${esc(msg)}</span>
    </form>`;
  box.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const password = e.target.password.value;
    const r = await fetch('/api/fj-elite/login', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) });
    if (r.ok) { lastTop = ''; tick(); } else { renderLogin((await r.json().catch(() => ({}))).error || 'No se pudo entrar'); }
  };
}

function render(data) {
  const st = eliteStatus(data.state);
  const items = (data.items || []).slice(0, 40);
  const top = items[0]?.id + '|' + st.kind;
  if (top === lastTop && box.dataset.ready) return;
  lastTop = top; box.dataset.ready = '1';
  const fresh = Date.now() - 5 * 60_000;
  box.innerHTML = `<div class="elite-head">
      <span class="elite-badge">FinancialJuice Elite v2.0</span>
      <span class="elite-dot ${st.kind}"></span><span class="elite-state ${st.kind}">${esc(st.text)}</span>
      <button class="elite-out" type="button" title="Cerrar sesión de Radar">Salir</button>
    </div>
    <ol class="elite-list">${items.map((it) => `<li class="${it.breaking || it.level >= 2 ? 'hot' : ''} ${Date.parse(it.received_at) > fresh ? 'new' : ''}">
      <time title="${esc(it.published_at)}">${day(it.published_at)} ${hhmm(it.published_at)}</time>
      ${it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a>` : `<span>${esc(it.title)}</span>`}
      ${(it.labels || []).slice(0, 3).map((l) => `<em>${esc(l)}</em>`).join('')}
      ${it.sentiment && it.sentiment !== 'neutral' ? `<em class="sent ${esc(it.sentiment)}">${esc(it.sentiment)}</em>` : ''}
    </li>`).join('') || '<li class="muted">Sin titulares todavía.</li>'}</ol>`;
  box.querySelector('.elite-out').onclick = async () => { await fetch('/api/fj-elite/logout', { method: 'POST', credentials: 'same-origin' }); lastTop = ''; renderLogin(); };
}

async function tick() {
  clearTimeout(timer);
  if (document.visibilityState === 'visible') {
    try {
      const r = await fetch('/api/fj-elite', { credentials: 'same-origin', cache: 'no-store' });
      if (r.status === 401) { if (!box.querySelector('.elite-login')) renderLogin(); timer = setTimeout(tick, 60_000); return; }
      if (r.ok) render(await r.json());
    } catch { /* red: reintento en el siguiente ciclo */ }
  }
  timer = setTimeout(tick, POLL_MS);
}

if (box) {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
  tick();
}
