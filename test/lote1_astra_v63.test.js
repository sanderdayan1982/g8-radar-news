// Lote 1 v6.3 (27-dic-2026): R62-01 y R62-02 de Astra, la variante «Swiss francs» y la entrega única entre ciclos.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.RADARNEWS_DATA_DIR = mkdtempSync(join(tmpdir(), 'radar-'));
const { linkReleases } = await import('../src/releaseMatch.js');
const { interventionOf } = await import('../src/intervention.js');
const { collectRadarAndIrisData } = await import('../src/irisCollector.js');

const T = '2026-12-23T13:30:00Z';
const PUB = '2026-12-23T13:29:30Z';
const EARLY = '2026-12-23T13:29:40Z';
const agenda = [{ id: 'c', currency: 'USD', title: 'Unemployment Claims', impact: 'High', event_at: T, forecast: '190K', previous: '181K', actual: null }];
const event = (currency, title, forecast, previous) => ({ id: title, currency, title, event_at: T, impact: 'High', forecast, previous, actual: null });

/** Una fuente RSS simulada; las demás no responden. Cada ciclo recibe la memoria pública del anterior. */
async function cycles(steps) {
  const realFetch = globalThis.fetch;
  let shown = [];
  globalThis.fetch = async (u) => {
    const url = String(u?.url || u);
    if (/raw\.githubusercontent\.com/.test(url)) return new Response('{}', { status: 200 });
    if (!/ft\.com/.test(url) || !/global-economy|economy/.test(url)) return new Response('', { status: 404 });
    return new Response(`<rss><channel>${shown.map(([t, at]) => `<item><title>${t}</title><link>https://www.ft.com/content/${t.toLowerCase().replace(/[^a-z0-9]+/g, '-')}</link><pubDate>${new Date(at).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`, { status: 200 });
  };
  let memory = []; let calendar = structuredClone(agenda); const out = [];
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
const count = (r, title) => [r.fullState.news, r.fullState.alerts, r.irisFeed.items, r.memoryItems].map((l) => l.filter((n) => n.title.includes(title)).length);
const everything = (r) => JSON.stringify([r.fullState, r.irisFeed, r.memoryItems]);
const actual = (r) => r.fullState.calendar.find((e) => e.id === 'c').actual;

test('R62-01: antes de la hora no sale el resultado, tenga o no una previsión que cuadre', async () => {
  const held = ['US Initial jobless claims 181K vs 190K estimate', 'US Initial jobless claims 181K vs 220K estimate', 'US Initial jobless claims ACTUAL 181K'];
  const free = ['US jobless claims expected at 190K, prior 181K', 'US Durable goods orders -1.6% vs -0.6% expected'];
  const [before, after] = await cycles([[EARLY, [...held, ...free].map((t) => [t, PUB])], ['2026-12-23T13:35:00Z', [...held, ...free].map((t) => [t, PUB])]]);
  for (const t of held) { assert.deepEqual(count(before, t), [0, 0, 0, 0], t); assert.ok(!everything(before).includes(t)); }
  for (const t of free) assert.equal(count(before, t)[0], 1, `${t}: sale con normalidad`);
  assert.equal(actual(before), null);
  for (const t of held) assert.equal(count(after, t)[0], 1, `${t}: sale a su hora`);
  assert.equal(actual(after), null, 'un titular sellado antes de la hora no rellena la cifra');
});

test('R62-01: ciclos encadenados, el titular sale una sola vez aunque la fuente lo repita o lo borre', async () => {
  const t = 'US Initial jobless claims 181K vs 220K estimate';
  const run = await cycles([[EARLY, [[t, PUB]]], ['2026-12-23T13:31:00Z', [[t, PUB]]], ['2026-12-23T13:36:00Z', [[t, PUB]]], ['2026-12-23T13:41:00Z', []]]);
  assert.deepEqual(run.map((r) => count(r, t)[0]), [0, 1, 1, 1]);
  assert.deepEqual(run.map((r) => r.fullState.last_sync.inserted), [0, 1, 0, 0], 'nuevo en un solo ciclo');
  assert.equal(new Set(run.slice(1).map((r) => r.memoryItems.find((n) => n.title === t).id)).size, 1, 'la misma identidad en todos los ciclos');
  // Si la fuente lo borra mientras espera, no se publica nada: tampoco queda rastro de que existió.
  const gone = await cycles([[EARLY, [[t, PUB]]], ['2026-12-23T13:31:00Z', []], ['2026-12-23T13:36:00Z', []]]);
  for (const r of gone) { assert.ok(!everything(r).includes('181K vs')); assert.equal(actual(r), null); }
});

test('R62-01: qué parece un resultado y qué no', () => {
  const claims = event('USD', 'Unemployment Claims', '190K', '181K'); const cpi = event('USD', 'CPI m/m', '0.2%', '0.1%');
  const nfp = event('USD', 'Non-Farm Employment Change', '50K', '-6K'); const fed = event('USD', 'Federal Funds Rate', '3.75%', '3.75%');
  const cases = [
    [claims, 'US jobless claims 181K, expected 190K', true], [claims, 'US jobless claims fall more than expected', true], [claims, 'Us initial jobless claims 190k vs 190k estimate', true],
    [claims, 'Preview: US initial jobless claims seen at 190K vs prior 181K', false], [claims, 'US initial jobless claims due at 13:30 GMT', false],
    [claims, 'Gold rises 0.5% ahead of US jobless claims', false], [claims, 'Canada CPI 0.3% vs 0.2% expected', false],
    [cpi, 'US inflation slows to 2.9%', true], [cpi, 'UK inflation slows to 2.9%', false], [cpi, 'US CPI forecast: 0.2% m/m', false],
    [nfp, 'US adds 80K jobs in December', true], [nfp, 'US jobs report due today, 50K expected', false],
    [fed, 'Fed holds rates steady', true], [fed, 'Fed expected to hold rates at 3.75%', false], [fed, 'ECB holds rates at 2.00%', false],
  ];
  for (const [e, title, wait] of cases) {
    const n = { title, published_at: PUB };
    linkReleases([n], [{ ...e }], { capturedAt: EARLY });
    assert.equal(Boolean(n.figure_pending), wait, title);
    linkReleases([n], [{ ...e }], { capturedAt: T });
    assert.ok(!n.figure_pending, `${title}: a la hora oficial sale`);
  }
  // El cuerpo del mensaje también se publica.
  const n = { title: 'US initial jobless claims', body: 'ACTUAL 181K (FORECAST 220K)', published_at: PUB };
  linkReleases([n], [{ ...claims }], { capturedAt: EARLY });
  assert.ok(n.figure_pending);
});

test('R62-02: la vigencia cuenta desde la acción, en yenes y en francos', () => {
  for (const act of ['Japan intervened in FX markets', 'SNB intervened in FX market']) {
    for (const [when, hours] of [['', 0], ['today', 0], ['2 hours ago', 2], ['23 hours ago', 23], ['24 hours ago', 24], ['25 hours ago', null], ['48 hours ago', null], ['two days ago', null], ['last year', null], ['this week', null], ['in the past two days', null]]) {
      const r = interventionOf(`${act} ${when}`.trim(), PUB);
      assert.equal(r.kind, hours === null ? null : 'CONFIRMED', `${act} ${when}`);
      if (hours !== null) assert.equal((Date.parse(PUB) - Date.parse(r.at)) / 3600_000, hours, `${act} ${when}`);
    }
  }
  const cases = {
    'Japan intervened in FX markets yesterday': 'CONFIRMED', 'Japan intervened in FX markets on Monday': null, 'Japan intervened in FX market on Dec. 21': null,
    'Two days ago, Japan intervened in FX market': null, 'Japan intervened in FX market today after warning two days ago': 'CONFIRMED',
    'Japan intervenes in FX market, two days after BOJ hike': 'CONFIRMED', 'Suspected yen intervention two days ago': null, 'Suspected yen intervention': 'SUSPECTED',
    'Mimura: excessive moves in yen over past two days undesirable': 'VERBAL',
    'SNB sold Swiss francs in FX market': 'CONFIRMED', 'SNB sold francs in FX market': 'CONFIRMED', 'Swiss banks sold Swiss francs': null, 'SNB sold Swiss franc bills': null, 'SNB sold Swiss francs last quarter': null,
  };
  for (const [title, want] of Object.entries(cases)) assert.equal(interventionOf(title, PUB).kind, want, title);
  assert.equal(interventionOf('Japan intervened in FX markets yesterday', PUB).at, '2026-12-22T15:00:00.000Z', '«ayer» acaba a medianoche de Tokio');
});

test('R62-02: una reseña tardía no renueva las 24 h del mapa de riesgo', async () => {
  const jpy = (r) => { const row = r.fullState.risk_map.find((x) => x.currency === 'JPY'); return [row.ea4_24h, row.ea4_kind ?? null]; };
  const recap = 'Japan intervened in FX markets 23 hours ago';
  const run = await cycles([[EARLY, [[recap, PUB]]], ['2026-12-23T14:29:00Z', [[recap, PUB]]], ['2026-12-23T14:31:00Z', [[recap, PUB]]]]);
  assert.deepEqual(run.map((r) => jpy(r)[0]), [true, true, false], 'le queda una hora, no veinticuatro');
  const [old] = await cycles([[EARLY, [['Japan intervened in FX markets two days ago', PUB]]]]);
  assert.equal(jpy(old)[0], false);
  assert.equal(old.fullState.news.length, 1, 'el titular sigue en la cinta como información');
});
