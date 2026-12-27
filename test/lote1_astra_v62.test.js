// Lote 1 v6.2 (27-dic-2026): los tres bloqueos R61-01 a R61-03 de Astra, sus dos avisos menores y lo que salió al contrastar el registro.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.RADARNEWS_DATA_DIR = mkdtempSync(join(tmpdir(), 'radar-'));
const { linkReleases, releaseIdentity } = await import('../src/releaseMatch.js');
const { interventionKind } = await import('../src/intervention.js');
const { DISPROVEN } = await import('../src/disprovenHeadlines.js');
const { classifyIrisItem, collectRadarAndIrisData } = await import('../src/irisCollector.js');

const T = '2026-12-23T13:30:00Z';
const { updateLedger } = await import('../src/agenda.js');
// LOTE2 v7.1 (R70-03, auditoría de Astra, 27-dic-2026): copia fija del registro, pasada por el código de hoy.
// El registro vivo borra a los 45 días y esta prueba habría empezado a fallar sola en enero.
const ledger = updateLedger(JSON.parse(readFileSync(new URL('./fixtures/figures_ledger_2026-12-27.json', import.meta.url), 'utf8')), [], '2026-12-27T13:00:00Z').figures;
const fill = (currency, title, forecast, previous, headlines, event_at = T, extra = {}) => {
  const e = { id: 'e', currency, title, event_at, impact: 'High', forecast, previous, actual: null };
  linkReleases(headlines.map((h) => ({ title: h, published_at: event_at, source_type: 'breaking', ...extra })), [e], { capturedAt: new Date(Date.parse(event_at) + 3600_000).toISOString() });
  return e.actual;
};

test('R61-01: el PIB de EE. UU. del 25-nov es el del BEA y el 3,5 % no vuelve', () => {
  const gdp = ledger.find((f) => f.id === 'e7d153d4d84ab82d');
  assert.equal(gdp.actual, '4.3%');
  assert.match(gdp.evidence.url, /^https:\/\/www\.bea\.gov\//);
  assert.equal(gdp.evidence.corrected[0].value, '3.5%');
  assert.ok(gdp.evidence.reconstructed_at && gdp.evidence.captured_at === null);
  const at = '2026-11-25T13:30:00Z';
  assert.equal(fill('USD', 'Prelim GDP q/q', '3.5%', '3.4%', ['Us gdp 2nd estimate for the 3rd quarter 3.5 vs 3.5 estimate'], at), null);
  assert.equal(fill('USD', 'Prelim GDP Price Index q/q', '2.3%', '2.3%', ['US GDP PRICE INDEX ACTUAL 2.3% (FORECAST 2.3%, PREVIOUS 2.3%) $MACRO'], at), null, 'desmentido por el BEA');
  for (const bad of DISPROVEN) assert.ok(!ledger.some((f) => f.evidence.headline === bad.headline), bad.headline);
});

test('R61-01: un titular abreviado no da signo ni repite la previsión', () => {
  assert.equal(fill('USD', 'Trade Balance', '-50B', '-51B', ['Us trade balance 3b vs 50b expected']), null);
  assert.equal(fill('CHF', 'SNB Policy Rate', '0.25%', '0.25%', ['Swiss snb policy rate 0.25 vs 0.25 expected']), null);
  assert.equal(fill('CAD', 'Building Permits m/m', '4.0%', '5.0%', ['Canada building permits m m 3.0 vs 4.0 expected']), null, 'la variación sí puede ser negativa');
  assert.equal(fill('USD', 'Unemployment Claims', '190K', '181K', ['Us initial jobless claims 190k vs 190k estimate']), null, 'enlace redactado antes del dato');
  assert.equal(fill('USD', 'Unemployment Claims', '190K', '181K', ['Us initial jobless claims 185k vs 190k estimate']), '185K');
  assert.equal(fill('USD', 'Unemployment Claims', '190K', '181K', ['US Initial jobless claims 190K vs 190K estimate']), '190K', 'con el titular completo sí puede coincidir');
  assert.ok(ledger.every((f) => /[A-Z]/.test(f.evidence.headline.slice(1))), 'ninguna fila se apoya en un titular abreviado');
});

test('el ISM no rellena el PMI de S&P, ni una parte del ISM el índice', () => {
  assert.equal(releaseIdentity('Ism us november services pmi').indicator, 'ism_svc');
  assert.equal(fill('USD', 'Final Services PMI', '54.7', '54.7', ['ISM US November services PMI 55.8 vs 54.5 expected']), null);
  assert.equal(fill('USD', 'ISM Services PMI', '54.5', '54.5', ['ISM US November services PMI 55.8 vs 54.5 expected']), '55.8');
  assert.equal(fill('USD', 'ISM Services PMI', '54.5', '54.5', ['ISM services employment index 50.1 vs 54.5 expected']), null);
});

test('un cero sin decimales no se confunde con otra cifra pequeña', () => {
  assert.equal(fill('USD', 'CPI m/m', '0.2%', '0.1%', ['US CPI m/m Actual 0.4% (Previous 0%)']), null);
  assert.equal(fill('USD', 'CPI m/m', '0.2%', '0.0%', ['US CPI m/m Actual 0.4% (Previous 0%)']), '0.4%');
});

test('R61-02: a −60 s no sale ni el texto; a la hora sale una vez, y sigue a +60 s', async () => {
  const claims = 'US Initial jobless claims 181K vs 190K estimate';
  const agenda = [{ id: 'c', currency: 'USD', title: 'Unemployment Claims', impact: 'High', event_at: T, forecast: '190K', previous: '181K', actual: null }];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => (/raw\.githubusercontent\.com/.test(String(u?.url || u)) ? new Response('{}', { status: 200 }) : new Response('', { status: 404 }));
  try {
    const at = async (now, published_at) => {
      mock.timers.enable({ apis: ['Date'], now: Date.parse(now) });
      try {
        const existingItems = [classifyIrisItem({ title: claims, source: 'sim', source_id: 'investinglive', url: 'https://example.org/claims-181k', source_type: 'breaking', impact: 5, published_at, actual: '181K' })];
        return await collectRadarAndIrisData({ existingItems, previousCalendar: structuredClone(agenda), timeoutMs: 200 });
      } finally { mock.timers.reset(); }
    };
    const early = await at('2026-12-23T13:29:00Z', T);
    assert.doesNotMatch(JSON.stringify([early.fullState, early.irisFeed, early.memoryItems]), /181K vs|181k/, 'ni cinta, ni alerta, ni feed, ni memoria pública');
    // Sellado antes de la hora oficial, pero con la cifra: manda la hora más tardía.
    assert.doesNotMatch(JSON.stringify((await at('2026-12-23T13:29:40Z', '2026-12-23T13:29:30Z')).fullState), /181K vs/);
    for (const now of [T, '2026-12-23T13:31:00Z']) {
      const { fullState, irisFeed } = await at(now, T);
      assert.equal(fullState.calendar.find((e) => e.id === 'c').actual, '181K', now);
      for (const list of [fullState.news, fullState.alerts, irisFeed.items]) assert.equal(list.filter((n) => n.title.includes(claims)).length, 1, now);
    }
    // Un avance de horas antes no es la cifra y no se esconde.
    const preview = await at('2026-12-23T09:00:00Z', '2026-12-23T08:50:00Z');
    assert.equal(preview.fullState.news.length, 1);
  } finally { globalThis.fetch = realFetch; }
});

test('R61-03: CONFIRMED exige acción hecha, agente oficial y actualidad', () => {
  const cases = {
    'Japan says yen intervention has not been confirmed': null,
    'Yen intervention not yet confirmed by MOF': null,
    'MOF declines to confirm yen intervention': null,
    'Suspected yen intervention not confirmed by MOF': 'SUSPECTED',
    'BOJ intervened in FX market, MOF will not confirm the amount': 'CONFIRMED',
    'Japan intervened in FX markets last year': null,
    'Last month, Japan intervened in the FX market': null,
    'Japanese banks bought yen after BOJ decision': null,
    'Hedge funds sold yen as BOJ holds': null,
    'Japan intervenes in FX market for first time since 2022': 'CONFIRMED',
    'Japan intervenes in currency market as yen hits record low': 'CONFIRMED',
    'Finance minister Katayama: we intervened in the FX market': 'CONFIRMED',
    'BOJ bought yen on behalf of MOF': 'CONFIRMED',
    'Japan intervened in FX market, sources say': 'SUSPECTED',
    'Japan confirms readiness for FX intervention': null,
    'Japan to intervene in FX market if needed': null,
    'BOJ Ueda comments on FX intervention': null,
    'SNB intervenes in the Swiss bond market': null,
  };
  for (const [title, want] of Object.entries(cases)) assert.equal(interventionKind(title), want, title);
});

test('una nota oficial antigua que llega tarde no deshace la última, aunque la última repitiera el valor', () => {
  const e = { currency: 'USD', title: 'CPI m/m', event_at: T, forecast: '0.2%', previous: '0.1%' };
  for (const [m, v] of [[31, '0.3'], [40, '0.3'], [35, '0.1']]) {
    linkReleases([{ title: `US CPI m/m Actual ${v}% (Forecast 0.2%, Previous 0.1%)`, source_type: 'oficial', url: `https://www.bls.gov/${m}`, published_at: `2026-12-23T13:${m}:00Z` }], [e], { capturedAt: '2026-12-23T13:45:00Z' });
  }
  assert.equal(e.actual, '0.3%');
  assert.equal(e.actual_evidence.published_at, '2026-12-23T13:31:00Z', 'cuándo cambió el valor');
  assert.equal(e.actual_evidence.issuer_last.published_at, '2026-12-23T13:40:00Z', 'cuándo habló el emisor por última vez');
});
