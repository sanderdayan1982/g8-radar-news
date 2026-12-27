// Lote 1 «Nada falso» (27-dic-2026). Reglas en docs/LOTE1_REGLAS.md.
// Los titulares son los reales que produjeron una cifra falsa entre el 3-nov y el 27-dic, salvo los marcados «simulado».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { linkReleases } from '../src/releaseMatch.js';
import { linkNewsToCalendar, carryActuals } from '../src/calendar.js';
import { agendaStatus, ledgerAsEvents, updateLedger } from '../src/agenda.js';
import { officialMeetings, withOfficialMeetings, CB_SCHEDULE, CB_SOURCE, officialScheduleThrough } from '../src/cbMeetings.js';
import { interventionKind } from '../src/intervention.js';
import { buildRiskMap } from '../src/riskMap.js';
import { irisHealth, publishSignature } from '../src/sourceHealth.js';
import { parseMacro } from '../src/enrich.js';
import { scoreReleases, computeClose } from '../src/surp.js';
import { agendaWarning, computeLiveCalendarBadge, riskMapBoardHtml } from '../public/app.js';

const ev = (currency, title, event_at, forecast = null, previous = null, extra = {}) => ({ id: `${currency}-${title}`, currency, title, event_at, impact: 'High', forecast, previous, actual: null, news_item_id: null, ...extra });
const news = (title, published_at, currencies = [], extra = {}) => ({ id: title.slice(0, 20), title, published_at, currencies, source: 'InvestingLive', source_id: 'investinglive', ...extra });
const run = (headline, event, at, extra) => { const e = ev(...event); linkReleases([news(headline, at, [event[0]], extra)], [e]); return e; };

test('RN-01: los pedidos duraderos del 23-dic salen negativos', () => {
  const e = run('US Durable Goods for the month of November -1.6% vs -0.6% estimate', ['USD', 'Durable Goods Orders m/m', '2026-12-23T13:30:00Z', '-0.7%', '0.2%'], '2026-12-23T13:31:00Z', { url: 'https://investinglive.com/news/us-durable-goods-for-the-month-of-november-0-6-vs-0-6-estimate' });
  assert.equal(e.actual, '-1.6%');
  assert.equal(e.actual_evidence.rule, 'RM-1');
});

test('RN-03: ni antes de la hora, ni otra variable, ni otro periodo', () => {
  assert.equal(run('US CPI m/m Actual 0.4% (Forecast 0.2%, Previous 0.1%)', ['USD', 'CPI m/m', '2026-12-23T13:30:00Z', '0.2%', '0.1%'], '2026-12-23T13:29:00Z').actual, null, 'simulado de Astra: un minuto antes');
  assert.equal(run('US CPI m/m Actual 0.4% (Forecast 0.2%, Previous 0.1%)', ['USD', 'CPI m/m', '2026-12-23T13:30:00Z', '0.2%', '0.1%'], '2026-12-23T13:30:10Z').actual, '0.4%');
  assert.equal(run('US GDP Price Index q/q Actual 2.9%', ['USD', 'Final GDP q/q', '2026-12-23T13:30:00Z', '4.3%', '4.3%'], '2026-12-23T13:31:00Z').actual, null, 'precios del PIB no son PIB');
  assert.equal(run('US core PCE y/y 2.9% vs 2.9% expected', ['USD', 'Core PCE Price Index m/m', '2026-12-23T15:00:00Z', '0.2%', '0.2%'], '2026-12-23T15:01:00Z').actual, null, 'anual no es mensual');
  assert.equal(run('US Initial jobless claims 181K vs 190K estimate', ['USD', 'Unemployment Claims', '2026-12-23T13:30:00Z', '190K', '181K'], '2026-12-23T13:31:00Z').actual, '181K');
  assert.equal(run('US continuing jobless claims 1.9M vs 1.9M estimate', ['USD', 'Unemployment Claims', '2026-12-23T13:30:00Z', '190K', '181K'], '2026-12-23T13:31:00Z').actual, null);
});

test('la previsión es la prueba: si no coincide con la de la agenda, la cifra no entra', () => {
  const event = ['USD', 'Retail Sales m/m', '2026-12-16T13:30:00Z', '0.3%', '0.6%'];
  assert.equal(run('US retail sales m/m Actual 1.1% (Forecast 2.4%, Previous 2.2%)', event, '2026-12-16T13:31:00Z').actual, null);
  assert.equal(run('US retail sales m/m Actual 1.1% (Forecast 0.3%, Previous 0.6%)', event, '2026-12-16T13:31:00Z').actual, '1.1%');
});

test('una cifra buena no se sustituye por un titular posterior; solo el organismo oficial corrige y queda anotado', () => {
  const e = ev('USD', 'Retail Sales m/m', '2026-12-16T13:30:00Z', '0.3%', '0.6%');
  linkReleases([news('US retail sales m/m Actual 1.1% (Forecast 0.3%, Previous 0.6%)', '2026-12-16T13:31:00Z', ['USD'])], [e]);
  linkReleases([news('US retail sales m/m Actual 0.9% (Forecast 0.3%, Previous 0.6%)', '2026-12-16T15:31:00Z', ['USD'])], [e]);
  assert.equal(e.actual, '1.1%');
  assert.equal(e.actual_evidence.published_at, '2026-12-16T13:31:00Z');
  linkReleases([news('US retail sales m/m Actual 1.0% (Forecast 0.3%, Previous 0.6%)', '2026-12-16T16:00:00Z', ['USD'], { source: 'US Census Bureau', source_id: 'us-census', source_type: 'oficial', url: 'https://www.census.gov/retail/sales.html' })], [e]);
  assert.equal(e.actual, '1.0%', 'el organismo oficial sí corrige (simulado)');
  assert.equal(e.actual_evidence.corrected[0].value, '1.1%');
});

test('dos ciclos seguidos: la cifra falsa guardada no vuelve, la buena sobrevive a su titular', () => {
  const agenda = () => [ev('USD', 'Durable Goods Orders m/m', '2026-12-23T13:30:00Z', '-0.7%', '0.2%')];
  const old = agenda(); old[0].actual = '0.6%';
  let cycle = agenda(); carryActuals(cycle, old); linkNewsToCalendar([], cycle);
  assert.equal(cycle[0].actual, null, 'sin prueba RM-1 no se hereda');
  linkNewsToCalendar([news('US Durable Goods for the month of November -1.6% vs -0.6% estimate', '2026-12-23T13:31:00Z', ['USD'])], cycle);
  assert.equal(cycle[0].actual, '-1.6%');
  for (let i = 0; i < 2; i += 1) { const next = agenda(); carryActuals(next, cycle); linkNewsToCalendar([], next); cycle = next; assert.equal(cycle[0].actual, '-1.6%'); }
});

test('registro de cifras: guarda la prueba 45 días aunque el titular caduque', () => {
  const e = ev('USD', 'Durable Goods Orders m/m', '2026-12-23T13:30:00Z', '-0.7%', '0.2%');
  linkReleases([news('US Durable Goods for the month of November -1.6% vs -0.6% estimate', '2026-12-23T13:31:00Z', ['USD'])], [e]);
  const first = updateLedger(null, [e], '2026-12-23T14:00:00Z');
  assert.equal(first.figures[0].actual, '-1.6%');
  assert.match(first.figures[0].evidence.headline, /Durable/);
  const blank = [ev('USD', 'Durable Goods Orders m/m', '2026-12-23T13:30:00Z', '-0.7%', '0.2%')];
  carryActuals(blank, ledgerAsEvents(first));
  assert.equal(blank[0].actual, '-1.6%', 'la agenda recupera la cifra del registro');
  assert.equal(updateLedger(first, [], '2027-01-20T00:00:00Z').figures.length, 1);
  assert.equal(updateLedger(first, [], '2027-03-01T00:00:00Z').figures.length, 0);
  assert.equal(updateLedger(null, [{ ...e, actual_evidence: null }]).figures.length, 0, 'sin prueba no entra');
});

test('parseMacro ya no saca cifras de nombres ni de porcentajes a medias', () => {
  assert.equal(parseMacro('Trump 1.0 vs Biden vs Trump 2.0: how do GDP growth and inflation stack up').actual ?? null, null);
});

const week = (from, days = 5) => Array.from({ length: days }, (_, i) => ({ id: `w${i}`, currency: 'USD', title: `Import Prices m/m ${i}`, impact: 'Low', event_at: new Date(Date.parse(from) + i * 86400_000).toISOString() }));

test('RN-02: agenda antigua o descarga caída no dan BAJO, y los avisos conocidos se mantienen', () => {
  const nowMs = Date.parse('2026-12-27T03:00:00Z');
  const old = [{ id: 'old', currency: 'USD', title: 'CPI m/m', impact: 'High', event_at: '2026-12-01T13:30:00Z' }];
  const agenda = agendaStatus({ events: old, fetchedAt: '2026-12-27T02:50:00Z', failed: true, nowMs });
  assert.equal(agenda.confirmed, false);
  const map = buildRiskMap({ calendarEvents: old, agenda, nowMs });
  const row = (c) => map.find((r) => r.currency === c);
  assert.equal(row('USD').risk_level, 'NO_CONFIRMADO');
  assert.equal(row('NZD').risk_level, 'NO_CONFIRMADO');
  const known = [...old, { id: 'fed', currency: 'USD', title: 'Federal Funds Rate', impact: 'High', event_at: '2026-12-28T03:00:00Z' }];
  assert.equal(buildRiskMap({ calendarEvents: known, agenda, nowMs })[0].risk_level, 'ALTO');
  assert.notEqual(irisHealth([{ id: 'a', status: 'ok' }], 1, agenda).status, 'CLEAN');
  assert.equal(irisHealth([{ id: 'a', status: 'ok' }], 1, { ...agenda, confirmed: true, state: 'UP_TO_DATE' }).status, 'CLEAN');
});

test('estados de la agenda: semana normal, caída, fin de semana, cambio de semana y de año', () => {
  const events = week('2026-12-21T13:30:00Z');
  const st = (now, extra = {}) => agendaStatus({ events, fetchedAt: new Date(Date.parse(now) - 60_000).toISOString(), nowMs: Date.parse(now), ...extra }).state;
  assert.equal(st('2026-12-23T12:00:00Z'), 'UP_TO_DATE');
  assert.equal(st('2026-12-23T12:00:00Z', { failed: true }), 'VALID_COPY');
  assert.equal(st('2026-12-23T12:00:00Z', { fetchedAt: '2026-12-22T11:00:00Z' }), 'STALE');
  assert.equal(st('2026-12-26T12:00:00Z'), 'NO_COVERAGE', 'sábado: la semana siguiente aún no está');
  assert.equal(st('2026-12-27T22:00:00Z'), 'STALE', 'domingo tarde sin renovar');
  const crossing = week('2026-12-28T13:30:00Z');
  assert.equal(agendaStatus({ events: crossing, fetchedAt: '2026-12-31T23:00:00Z', nowMs: Date.parse('2026-12-31T23:30:00Z') }).state, 'UP_TO_DATE');
  assert.equal(agendaStatus({ events: crossing, fetchedAt: '2027-01-01T00:20:00Z', nowMs: Date.parse('2027-01-01T00:30:00Z') }).state, 'UP_TO_DATE');
  assert.equal(agendaStatus({ events: [], fetchedAt: '2026-12-23T12:00:00Z', nowMs: Date.parse('2026-12-23T12:00:00Z') }).state, 'NO_COVERAGE');
});

test('bancos centrales: hora correcta con el cambio de hora, y un domingo no se pierde una decisión del lunes al miércoles', () => {
  const at = (ccy, date) => officialMeetings(Date.parse(`${date}T00:00:00Z`) - 86400_000).find((e) => e.currency === ccy && e.event_at.startsWith(date))?.event_at;
  assert.equal(at('USD', '2027-01-27'), '2027-01-27T19:00:00.000Z');
  assert.equal(at('USD', '2027-03-17'), '2027-03-17T18:00:00.000Z', 'EE. UU. ya en verano');
  assert.equal(at('GBP', '2027-03-18'), '2027-03-18T12:00:00.000Z', 'Londres aún en invierno');
  assert.equal(at('GBP', '2027-04-29'), '2027-04-29T11:00:00.000Z');
  assert.equal(at('CHF', '2027-06-24'), '2027-06-24T07:30:00.000Z');
  assert.equal(CB_SCHEDULE.USD.dates.includes('2027-10-27'), false, 'la Fed quitó esa decisión el 12-nov-2026');
  assert.equal(Object.keys(CB_SCHEDULE).length, 8);
  assert.ok(officialScheduleThrough() >= '2027-12-08');
  const sunday = Date.parse('2027-02-07T03:00:00Z');
  const agenda = withOfficialMeetings(week('2027-02-01T13:30:00Z'), sunday);
  const status = agendaStatus({ events: agenda, fetchedAt: '2027-02-07T02:59:00Z', nowMs: sunday });
  assert.equal(status.confirmed, false);
  const map = buildRiskMap({ calendarEvents: agenda, agenda: status, nowMs: sunday + 86400_000 / 2 });
  assert.equal(map.find((r) => r.currency === 'AUD').lock_level, 'TOTAL');
  const weekly = [{ id: 'ff', currency: 'AUD', title: 'Cash Rate', impact: 'High', event_at: '2027-02-09T03:30:00Z' }];
  assert.equal(withOfficialMeetings(weekly, sunday).filter((e) => e.currency === 'AUD' && e.source === CB_SOURCE).length, 0, 'sin duplicados');
});

test('un cambio de impacto o de estado de la agenda se publica', () => {
  const base = { items: [], calendar: week('2026-12-21T13:30:00Z'), calendar_sync: { state: 'UP_TO_DATE', confirmed: true } };
  const impact = structuredClone(base); impact.calendar[0].impact = 'High';
  const state = structuredClone(base); state.calendar_sync = { state: 'STALE', confirmed: false };
  assert.notEqual(publishSignature(base), publishSignature(impact));
  assert.notEqual(publishSignature(base), publishSignature(state));
  assert.equal(publishSignature(base), publishSignature(structuredClone(base)));
});

test('intervención: solo comprar o vender divisa; el aviso verbal va aparte', () => {
  assert.equal(interventionKind('Japan MOF confirms it intervened in the currency market, bought yen'), 'CONFIRMED');
  assert.equal(interventionKind("Japan's Katayama: will take appropriate action against excessive FX moves"), 'VERBAL');
  for (const t of ['Government intervention in the housing market', 'US military intervention in Iran', 'Fed intervention in repo market']) assert.equal(interventionKind(t), null, t);
});

test('RN-04: cada serie tiene su muestra y sin 12 publicaciones propias no hay cálculo publicado', () => {
  const row = (i, title, actual, forecast) => ({ id: i, currency: 'USD', title, actual, forecast, event_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString() });
  const homes = Array.from({ length: 12 }, (_, i) => row(i, 'New Home Sales', `${500 + i * 10}K`, '500K'));
  const oil = row(70, 'Crude Oil Inventories', '1M', '-1M');
  const alone = scoreReleases([oil]).at(-1);
  const mixed = scoreReleases([...homes, oil]).at(-1);
  assert.equal(mixed.z, alone.z);
  assert.equal(scoreReleases([...homes, oil], { requireSample: true }).at(-1).z, null);
  const block = computeClose({ releases: [oil], closeAt: Date.UTC(2026, 2, 13, 21), loopUpdatedAt: Date.UTC(2026, 2, 13, 21), sourceUpdatedAt: Date.UTC(2026, 2, 13, 21), requireSample: true });
  assert.ok(block.rows.every((r) => r.surp === 'UNAVAILABLE'));
});

test('página: NOT CONFIRMED visible, «TIME PASSED» en vez de «Publicado», aviso de agenda y todo en inglés', () => {
  const html = riskMapBoardHtml([{ currency: 'NZD', risk_level: 'NO_CONFIRMADO', lock_level: 'NINGUNO', reasons: ['agenda sin confirmar'], ea4_kind: 'VERBAL' }]);
  assert.match(html, /NOT CONFIRMED/); assert.match(html, /agenda not confirmed/); assert.match(html, /VERBAL WARNING/);
  const nowMs = Date.parse('2026-12-23T18:00:00Z');
  const badge = computeLiveCalendarBadge('USD', {}, [ev('USD', 'CPI y/y', '2026-12-23T13:30:00Z', '2.5%', '2.6%')], nowMs);
  assert.match(badge, /TIME PASSED · NOT CONFIRMED/); assert.doesNotMatch(badge, /✓|Publicado/);
  assert.match(agendaWarning({ state: 'NO_COVERAGE', confirmed: false }), /not covered/);
  assert.equal(agendaWarning({ state: 'UP_TO_DATE', confirmed: true }), '');
  const index = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(index, /<html lang="en">/); assert.doesNotMatch(index, /[áéíóúñ¿¡]/);
});
