// Lote 1 v6.4 (27-dic-2026): R63-01 a R63-03 de Astra y sus casos vecinos.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.RADARNEWS_DATA_DIR = mkdtempSync(join(tmpdir(), 'radar-'));
const { linkReleases } = await import('../src/releaseMatch.js');
const { interventionActions } = await import('../src/intervention.js');
const { buildRiskMap } = await import('../src/riskMap.js');
const { CB_SCHEDULE, officialMeetings } = await import('../src/cbMeetings.js');
const { collectRadarAndIrisData } = await import('../src/irisCollector.js');

const NOW = '2026-12-23T13:29:40Z'; // miércoles
const PUB = '2026-12-23T13:29:30Z';

/** Una fuente RSS simulada; las demás no responden. Cada ciclo recibe la memoria pública del anterior. */
async function cycles(steps, { memory = [], calendar = [] } = {}) {
  const realFetch = globalThis.fetch;
  let shown = []; const out = [];
  globalThis.fetch = async (u) => {
    const url = String(u?.url || u);
    if (/raw\.githubusercontent\.com/.test(url)) return new Response('{}', { status: 200 });
    if (!/ft\.com\/global-economy/.test(url)) return new Response('', { status: 404 });
    return new Response(`<rss><channel>${shown.map(([t, at]) => `<item><title>${t}</title><link>https://www.ft.com/content/${t.toLowerCase().replace(/[^a-z0-9]+/g, '-')}</link><pubDate>${new Date(at).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`, { status: 200 });
  };
  try {
    for (const [now, titles] of steps) {
      shown = titles;
      mock.timers.enable({ apis: ['Date'], now: Date.parse(now) });
      try {
        const r = await collectRadarAndIrisData({ existingItems: memory, previousCalendar: calendar, timeoutMs: 200 });
        memory = JSON.parse(JSON.stringify(r.memoryItems)); calendar = JSON.parse(JSON.stringify(r.fullState.calendar));
        out.push(r);
      } finally { mock.timers.reset(); }
    }
  } finally { globalThis.fetch = realFetch; }
  return out;
}
const ea4 = (r) => r.fullState.risk_map.filter((x) => x.ea4_24h).map((x) => `${x.currency} ${x.ea4_kind}`).join(', ');
const actions = (title) => interventionActions(title, PUB).map((a) => `${a.currency} ${a.kind}`).sort().join(', ');

test('R63-01: solo sube la divisa de la autoridad que interviene, también en el ciclo siguiente', async () => {
  const cases = {
    'Japan intervened in FX markets today': 'JPY CONFIRMED',
    'Japan intervened in FX markets today, Swiss franc steady': 'JPY CONFIRMED',
    'SNB intervened in FX market today as yen weakened': 'CHF CONFIRMED',
    'Japan and Switzerland intervened in FX markets': 'JPY CONFIRMED, CHF CONFIRMED',
  };
  const pairs = {};
  for (const [title, want] of Object.entries(cases)) {
    const run = await cycles([[NOW, [[title, PUB]]], ['2026-12-23T13:35:00Z', [[title, PUB]]], ['2026-12-23T13:40:00Z', []]]);
    assert.deepEqual(run.map(ea4), [want, want, want], title);
    pairs[title] = run[0].irisFeed.pair_risk;
  }
  const level = (title, pair) => { const row = pairs[title].find((p) => p.pair === pair); assert.ok(row, pair); return JSON.stringify(row); };
  const [control, mention, snb] = Object.keys(cases);
  for (const pair of ['USDCHF', 'USDJPY']) assert.equal(level(mention, pair), level(control, pair), `${pair}: mencionar el franco no cambia nada`);
  assert.notEqual(level(snb, 'USDCHF'), level(control, 'USDCHF'));
  // El titular conserva las dos etiquetas para buscarlo.
  const [r] = await cycles([[NOW, [[mention, PUB]]]]);
  assert.deepEqual(r.fullState.news[0].currencies, ['JPY', 'CHF']);
  assert.equal(r.fullState.alerts[0].currency, 'JPY');
  assert.deepEqual(r.irisFeed.items[0].intervention_actions.map((a) => a.currency), ['JPY']);
});

test('R63-01: una fila antigua sin agente no reparte CONFIRMED', () => {
  const old = { title: 'x', iris_category: 'Intervencion_EA4', intervention_kind: 'CONFIRMED', published_at: PUB, currencies: ['JPY', 'CHF'] };
  const hit = (item) => buildRiskMap({ items: [item], calendarEvents: [], nowMs: Date.parse(NOW) }).filter((x) => x.ea4_24h).map((x) => x.currency);
  assert.deepEqual(hit(old), []);
  assert.deepEqual(hit({ ...old, currencies: ['JPY'] }), ['JPY'], 'con una sola divisa no hay duda');
});

test('R63-01: quién actúa, quién solo se nombra', () => {
  const cases = {
    'Japan intervened in FX as SNB sold francs': 'CHF CONFIRMED, JPY CONFIRMED',
    'Japan, Switzerland intervene in FX markets': 'CHF CONFIRMED, JPY CONFIRMED',
    'Japan intervened in FX markets; SNB ready to intervene if franc rises': 'CHF VERBAL, JPY CONFIRMED',
    'Japan did not intervene in FX market but SNB intervened': 'CHF CONFIRMED',
    'BOJ says SNB intervened in FX market': 'CHF CONFIRMED',
    'Japan, unlike SNB, intervened in FX markets': 'JPY CONFIRMED',
    'SNB intervened in FX market in Tokyo trading': 'CHF CONFIRMED',
    'FX intervention by Japan confirmed, franc higher': 'JPY CONFIRMED',
    'Suspected yen intervention, Swiss franc steady': 'JPY SUSPECTED',
    'Swiss franc jumps after suspected SNB intervention, yen follows': 'CHF SUSPECTED',
    'Yen and franc jump, suspected FX intervention': '',
    'South Korean authorities intervened in FX market as yen weakens': '',
    'Yen weakest since 1990, Japan intervened in FX market': 'JPY CONFIRMED',
  };
  for (const [title, want] of Object.entries(cases)) assert.equal(actions(title), want, title);
});

test('R63-02: el día cuenta con preposición o sin ella, y solo si fecha la acción', () => {
  for (const [act, on] of [['Japan intervened in FX markets', 'JPY CONFIRMED'], ['SNB intervened in FX market', 'CHF CONFIRMED']]) {
    for (const when of ['Monday', 'on Monday', 'late Monday', 'Monday night', 'Monday to curb moves', 'Dec. 21', 'last Friday']) assert.equal(actions(`${act} ${when}`), '', `${act} ${when}`);
    for (const when of ['today', 'yesterday', 'Tuesday', 'on Tuesday', 'Wednesday', 'today, Monday figures revised', 'ahead of Monday meeting']) assert.equal(actions(`${act} ${when}`), on, `${act} ${when}`);
    assert.equal(actions(`${act}, Monday figures revised`), on);
    assert.equal(actions(`${act}, BOJ meets Friday`), on, 'el viernes es de otra cosa');
  }
  for (const title of ['On Monday, Japan intervened in FX market', 'Yen slid Monday as Japan intervened in FX market', 'Japan confirmed Monday it intervened in FX market', 'Suspected yen intervention Monday', 'Yen intervention Monday totalled 3 trln yen, MOF says']) assert.equal(actions(title), '', title);
  assert.equal(actions('Japan intervened in FX market Monday, SNB intervened today'), 'CHF CONFIRMED', 'cada acción con su fecha');
});

test('R63-03: con la agenda de respaldo, sin previsión ni previo, tampoco sale antes de la hora', async () => {
  const at = (h) => `2027-01-27T${h}Z`;
  const early = ['Fed holds rates steady at 4.25%', 'US Federal Funds Rate ACTUAL 4.25%'];
  const free = 'Fed expected to hold rates at 4.25%';
  const show = [...early, free].map((t) => [t, at('18:59:30')]);
  const run = await cycles([[at('18:59:40'), show], [at('19:00:40'), show], [at('19:05:40'), show]]);
  const fed = run[0].fullState.calendar.find((e) => e.currency === 'USD');
  assert.deepEqual([fed.forecast, fed.previous, fed.event_at], [null, null, at('19:00:00.000')]);
  for (const t of early) {
    assert.ok(!JSON.stringify([run[0].fullState, run[0].irisFeed, run[0].memoryItems]).includes(t), t);
    for (const r of run.slice(1)) assert.equal(r.fullState.news.filter((n) => n.title === t).length, 1, t);
  }
  assert.equal(run[0].fullState.news.filter((n) => n.title === free).length, 1, 'una previsión sale con normalidad');
  assert.deepEqual(run.map((r) => r.fullState.last_sync.inserted), [1, 2, 0]);
  for (const r of run) assert.equal(r.fullState.calendar.find((e) => e.currency === 'USD').actual, null, 'el sello adelantado no rellena la cifra');
});

test('R63-03: los ocho bancos con la agenda de respaldo; los discursos no se retienen', () => {
  const say = { USD: 'Fed cuts rates by 25 bps, as expected', EUR: 'ECB leaves deposit rate at 2.00%', GBP: 'Bank of England votes 5-4 to cut rates', JPY: 'BoJ raises rates to 1.25%', CHF: 'SNB leaves policy rate at 0%', CAD: 'BoC cuts rates by 25 basis points', AUD: 'RBA leaves cash rate unchanged at 4.10%', NZD: 'RBNZ holds OCR at 2.25%' };
  for (const [currency, title] of Object.entries(say)) {
    const day = Date.parse(`${CB_SCHEDULE[currency].dates[0]}T00:00:00Z`) - 86_400_000;
    const e = officialMeetings(day).find((x) => x.currency === currency);
    const T = Date.parse(e.event_at); const iso = (ms) => new Date(ms).toISOString();
    const n = { title, published_at: iso(T - 30_000) };
    linkReleases([n], [e], { capturedAt: iso(T - 20_000) });
    assert.equal(Boolean(n.figure_pending), currency !== 'JPY', `${currency}: el Banco de Japón no fija su hora`);
    linkReleases([n], [e], { capturedAt: iso(T) });
    assert.ok(!n.figure_pending); assert.equal(e.actual, null);
  }
  const n = { title: 'Fed Chair Powell speaks: 2% goal intact', published_at: PUB };
  linkReleases([n], [{ currency: 'USD', title: 'Fed Chair Powell Speaks', event_at: '2026-12-23T13:30:00Z', forecast: null, previous: null, actual: null }], { capturedAt: NOW });
  assert.ok(!n.figure_pending);
});
