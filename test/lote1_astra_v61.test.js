// Lote 1 v6.1 (27-dic-2026): los cinco fallos que Astra reprodujo en la v6.0 (B1-B5) y sus casos vecinos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { linkReleases } from '../src/releaseMatch.js';
import { carryActuals } from '../src/calendar.js';
import { agendaStatus, keepUnexplained, ledgerAsEvents, updateLedger } from '../src/agenda.js';
import { interventionKind } from '../src/intervention.js';
import { isSeriesIssuer } from '../src/officialIssuers.js';
import { buildRiskMap } from '../src/riskMap.js';
import { agendaWarning } from '../public/app.js';

const ev = (currency, title, event_at, forecast = null, previous = null, extra = {}) => ({ id: `${currency}-${title}`, currency, title, event_at, impact: 'High', forecast, previous, actual: null, news_item_id: null, ...extra });
const news = (title, published_at, extra = {}) => ({ id: title, title, published_at, currencies: ['USD'], source: 'InvestingLive', source_id: 'investinglive', ...extra });
const T = '2026-12-23T13:30:00Z';
const LATER = '2026-12-23T14:00:00Z';
const cpi = () => ev('USD', 'CPI m/m', T, '0.2%', '0.1%');
const link = (e, items, capturedAt = LATER) => { linkReleases(items, [e], { capturedAt }); return e; };

test('B1: la cifra espera al reloj de la captura (−60 s, 0 s, +60 s)', () => {
  const claims = () => ev('USD', 'Unemployment Claims', T, '190K', '181K');
  const item = () => news('US Initial jobless claims 181K vs 190K estimate', T);
  const early = item();
  assert.equal(link(claims(), [early], '2026-12-23T13:29:00Z').actual, null);
  assert.equal(early.figure_pending, true, 'el titular se conserva, marcado');
  assert.equal(link(claims(), [early], T).actual, '181K');
  assert.equal(early.figure_pending, undefined, 'llegada la hora se quita la marca');
  assert.equal(link(claims(), [item()], '2026-12-23T13:31:00Z').actual, '181K');
  assert.equal(link(claims(), [news('US Initial jobless claims 181K vs 190K estimate', '2026-12-23T13:35:00Z')], '2026-12-23T13:31:00Z').actual, null, 'ni antes de la hora del titular');
});

test('B1: agenda, registro y herencia tampoco adelantan una cifra', () => {
  const proof = { rule: 'RM-1', value: '181K', published_at: T, captured_at: '2026-12-23T13:29:00Z' };
  const bad = () => ({ ...ev('USD', 'Unemployment Claims', T, '190K', '181K'), actual: '181K', actual_evidence: proof });
  assert.equal(updateLedger(null, [bad()], '2026-12-23T13:29:00Z').figures.length, 0);
  assert.equal(updateLedger(null, [bad()], LATER).figures.length, 0, 'una prueba adelantada no vale ni después');
  const next = ev('USD', 'Unemployment Claims', T, '190K', '181K');
  carryActuals([next], [bad()]);
  assert.equal(next.actual, null);
  carryActuals([next], ledgerAsEvents({ figures: [{ ...bad(), evidence: proof }] }));
  assert.equal(next.actual, null);
  assert.equal(link(bad(), []).actual, null, 'y si ya estaba guardada, se borra');
});

const D = 86400_000;
const day = (i, h = 13) => new Date(Date.parse('2026-12-21T00:00:00Z') + i * D + h * 3600_000).toISOString();
const week = () => Array.from({ length: 5 }, (_, i) => [0, 1, 2, 3].map((k) => ({ ...ev(['USD', 'EUR', 'GBP', 'CAD'][k], `Series ${i}${k}`, day(i, 8 + k)), impact: 'Low' }))).flat();
const now = Date.parse('2026-12-23T06:00:00Z');
const cycle = (fresh, previous, nowMs = now) => {
  const kept = keepUnexplained(fresh, previous, nowMs);
  const agenda = agendaStatus({ events: fresh, missing: kept.missing, massive: kept.massive, fetchedAt: new Date(nowMs - 60_000).toISOString(), nowMs });
  const row = (c) => buildRiskMap({ calendarEvents: kept.events, agenda, nowMs }).find((r) => r.currency === c);
  return { kept, agenda, row };
};
const fomc = () => ev('USD', 'Federal Funds Rate', day(3, 19), '3.75%', '4.00%');

test('B2: una agenda cortada no pasa por completa y conserva los avisos conocidos', () => {
  const full = [...week(), fomc()].sort((a, b) => a.event_at.localeCompare(b.event_at));
  const first = cycle(full.filter((e) => e.event_at < day(3)), full);
  assert.equal(first.agenda.confirmed, false);
  assert.equal(first.agenda.partial, true);
  assert.equal(first.row('USD').risk_level, 'ALTO', 'la decisión conocida sigue avisando');
  assert.equal(first.row('NZD').risk_level, 'NO_CONFIRMADO');
  const second = cycle(full.filter((e) => e.event_at < day(3)), first.kept.events, now + 300_000);
  assert.equal(second.agenda.confirmed, false, 'en el ciclo siguiente no se olvida');
  assert.equal(second.row('USD').risk_level, 'ALTO');
  const back = cycle(full, second.kept.events, now + 600_000);
  assert.equal(back.agenda.confirmed, true);
  assert.equal(back.kept.missing.length, 0);
  const holes = cycle(full.filter((e, i) => i % 2 === 0 || e.event_at > day(4)), full);
  assert.equal(holes.agenda.confirmed, false, 'faltan muchas filas por el medio');
});

test('B2: una sola cita importante que desaparece deja sin confirmar solo su divisa, hasta que caduca', () => {
  const full = [...week(), ev('AUD', 'Employment Change', day(3, 0), '20K', '10K')];
  const gone = cycle(week(), full);
  assert.equal(gone.agenda.confirmed, true);
  assert.deepEqual(gone.agenda.unverified_currencies, ['AUD']);
  assert.equal(gone.row('AUD').agenda_confirmed, false);
  assert.notEqual(gone.row('AUD').risk_level, 'BAJO');
  assert.equal(gone.row('NZD').risk_level, 'BAJO');
  assert.match(agendaWarning(gone.agenda), /AUD.*NOT VERIFIED/);
  assert.equal(keepUnexplained(week(), gone.kept.events, Date.parse(day(4, 1))).missing.length, 0, '24 h después de su hora caduca');
});

test('B2: cambio de hora, semana de festivos, semana nueva y respuesta vacía', () => {
  const moved = cycle([...week(), { ...fomc(), id: 'otro', event_at: day(4, 19) }], [...week(), fomc()]);
  assert.equal(moved.kept.missing.length, 0, 'reprogramada: no falta');
  const holiday = [ev('USD', 'Final GDP q/q', day(1)), { ...ev('CAD', 'Bank Holiday', day(4)), impact: 'Holiday' }];
  assert.equal(cycle(holiday, holiday).agenda.confirmed, true, 'pocas filas no es una lista cortada');
  const sunday = Date.parse('2026-12-27T07:00:00Z');
  const next = week().map((e) => ({ ...e, id: `n${e.id}`, event_at: new Date(Date.parse(e.event_at) + 7 * D).toISOString() }));
  assert.equal(cycle(next, week(), sunday).agenda.confirmed, true, 'la semana pasada no cuenta como desaparecida');
  assert.equal(cycle([], week()).agenda.confirmed, false);
});

test('B3: el objeto de la intervención es la divisa, y la negación solo cuenta sobre ella', () => {
  const cases = {
    'BOJ intervenes in Japanese bond market': null,
    'SNB intervenes in the Swiss bond market': null,
    'Yen jumps as BOJ intervenes in bond market': null,
    'Japan MOF will not hesitate to intervene in FX market': 'VERBAL',
    "Japan's Katayama does not rule out FX intervention": 'VERBAL',
    'Japan confirms yen intervention, declines to comment on amount': 'CONFIRMED',
    'Japan intervenes in FX market without US consent': 'CONFIRMED',
    'Japan declines to comment on yen intervention': null,
    'Japan did not intervene in FX market, says MOF': null,
    'MOF denies it intervened to support the yen': null,
    'Japan MOF confirms no yen intervention in November': null,
    '‼ BREAKING: Suspected Yen Intervention': 'SUSPECTED',
  };
  for (const [title, want] of Object.entries(cases)) assert.equal(interventionKind(title), want, title);
});

test('B4: ajuste estacional, previo exacto y nunca solo por el nombre', () => {
  assert.equal(link(cpi(), [news('US CPI NSA m/m Actual 0.4% (Forecast 0.2%, Previous 0.1%)', T)]).actual, null, 'sin ajustar');
  assert.equal(link(cpi(), [news('US CPI SA m/m Actual 0.4% (Forecast 0.2%, Previous 0.1%)', T)]).actual, '0.4%');
  assert.equal(link(cpi(), [news('US CPI m/m Actual 0.4% (Previous 0.3%)', T)]).actual, null, 'previo parecido no es prueba');
  assert.equal(link(cpi(), [news('US CPI m/m Actual 0.4% (Previous 0.1%)', T)]).actual_evidence.proof, 'previo');
  assert.equal(link(cpi(), [news('US CPI Actual 0.4% (Previous 0.1%)', T)]).actual, null, 'previo pequeño sin periodo');
  assert.equal(link(cpi(), [news('US CPI m/m Actual 0.4%', T)]).actual, null, 'solo el nombre');
  assert.equal(link(ev('USD', 'CPI m/m', T), [news('US CPI m/m Actual 0.4%', T)]).actual, null, 'tampoco si la agenda no trae nada');
  assert.equal(link(cpi(), [news('US CPI m/m Actual 0.5% (Forecast 0.4%)', T)]).actual, null, 'previsión a dos décimas y sin previo');
  assert.equal(link(cpi(), [news('US CPI m/m Actual 0.5% (Forecast 0.3%)', T)]).actual_evidence.proof_exact, false, 'a una décima entra, y se dice que no es idéntica');
});

test('B5: solo corrige el organismo que publica la serie, y se guarda cada prueba sustituida', () => {
  const first = news('US CPI m/m Actual 0.4% (Forecast 0.2%, Previous 0.1%)', T);
  const fix = (value, at, source_type, url) => news(`US CPI m/m Actual ${value} (Forecast 0.2%, Previous 0.1%)`, at, { id: url + at, source: 'x', source_type, url });
  const at = '2026-12-23T13:40:00Z';
  for (const url of ['', 'https://news.google.com/rss/articles/bls.gov', 'https://www.bea.gov/x', 'https://example.com/bls.gov', 'https://bls.gov.example.com/x', 'http://www.bls.gov/x']) {
    assert.equal(link(cpi(), [first, fix('-0.2%', at, 'oficial', url)]).actual, '0.4%', url || 'enlace vacío');
  }
  assert.equal(link(cpi(), [first, fix('-0.2%', at, 'prensa', 'https://www.bls.gov/x')]).actual, '0.4%');
  const e = link(cpi(), [first, fix('0.3%', at, 'oficial', 'https://www.bls.gov/a')]);
  assert.equal(e.actual, '0.3%');
  link(e, [first, fix('0.3%', at, 'oficial', 'https://www.bls.gov/a'), fix('0.5%', '2026-12-23T13:50:00Z', 'oficial', 'https://www.bls.gov/b')]);
  assert.equal(e.actual, '0.5%');
  assert.deepEqual(e.actual_evidence.corrected.map((c) => [c.value, c.published_at, c.url ?? null]), [['0.4%', T, null], ['0.3%', at, 'https://www.bls.gov/a']]);
  assert.ok(e.actual_evidence.corrected.every((c) => c.headline && c.replaced_at && c.captured_at));
  link(e, [fix('0.3%', at, 'oficial', 'https://www.bls.gov/a')]);
  assert.equal(e.actual, '0.5%', 'un comunicado anterior no deshace el último');
  assert.equal(isSeriesIssuer({ source_type: 'oficial', url: 'https://www.census.gov/r' }, { place: 'us', indicator: 'retail' }), true);
  assert.equal(isSeriesIssuer({ source_type: 'oficial', url: 'https://www.bea.gov/r' }, { place: 'us', indicator: 'retail' }), false);
});
