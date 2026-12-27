// Lote 2 v7.2 «Fuentes por divisa» (27-dic-2026). Orden del dueño: «AHORA LOTE 2».
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOURCES } from '../src/config.js';
import { fillOfficialFigures, judgeOfficial, officialDue, parseFredCsv, parseStatcan, seriesFor } from '../src/officialFigures.js';
import { parseSnbAll, parseSnbDeposits } from '../src/officialFeeds.js';
import { classifyIrisItem, comparableTitle, deduplicateAndFilterWindow, documentKey, oneAlertPerRelease, pullOrReuse } from '../src/irisCollector.js';
import { enrichRaw, parseRss } from '../src/enrich.js';
import { splitNoise } from '../src/noiseFilter.js';
import { interventionOf } from '../src/intervention.js';
import { ledgerAsEvents, updateLedger } from '../src/agenda.js';
import { carryActuals } from '../src/calendar.js';
import { linkReleases } from '../src/releaseMatch.js';
import { irisHealth, labelLiveAgainstActions, publishSignature } from '../src/sourceHealth.js';
import { figureProof } from '../public/app.js';
import { CHANNEL_NOTE, sourceName } from '../public/labels.js';

const at = '2026-12-14T13:30:00.000Z';
const clock = Date.parse(at) + 4 * 60_000;
const cpi = (o = {}) => ({ id: 'x', currency: 'CAD', title: 'CPI m/m', event_at: at, impact: 'High', forecast: '0.1%', previous: '0.2%', actual: null, ...o });
const [serie] = seriesFor(cpi());
const doc = (points, released = '2026-12-14T13:30:00.000Z', o = {}) => ({ points, releases: { '2026-11': released }, source: 'Statistics Canada', source_id: 'statcan-wds', url: 'https://www150.statcan.gc.ca/x', ...o });
// Nivel del índice: +0,2 % en octubre y +0,3 % en noviembre.
const good = { '2026-09': 100, '2026-10': 100.2, '2026-11': 100.5 };
const readers = (d) => ({ [serie.via]: async () => ({ [serie.id]: d }) });

test('una cifra del organismo entra con periodo, hora y origen', async () => {
  const e = cpi();
  const r = await fillOfficialFigures([e], { now: clock, clock, readers: readers(doc(good)) });
  assert.equal(r.filled, 1);
  assert.equal(e.actual, '0.3%');
  assert.deepEqual([e.actual_evidence.rule, e.actual_evidence.origin, e.actual_evidence.official], ['RM-1', 'primary', true]);
  assert.match(figureProof(e), /read from the issuer's own data/);
});

test('no entra el mes anterior, ni antes de la hora, ni un tamaño imposible', () => {
  const { '2026-11': _, ...old } = good;
  assert.equal(judgeOfficial(serie, doc(old), cpi(), clock).ok, false);
  assert.equal(judgeOfficial(serie, doc(good, '2026-12-14T12:00:00.000Z'), cpi(), clock).ok, false);
  assert.equal(judgeOfficial(serie, doc(good, '2026-12-14T14:30:00.000Z'), cpi(), clock).ok, false);
  assert.equal(judgeOfficial(serie, doc({ ...good, '2026-11': 140 }), cpi(), clock).ok, false);
  assert.equal(judgeOfficial(serie, doc(good), cpi({ previous: null }), clock).ok, false);
  assert.equal(officialDue([cpi()], Date.parse(at) - 1).length, 0);
});

test('el organismo confirma, corrige solo con previo idéntico y si no lo anota', async () => {
  const agency = (v) => ({ rule: 'RM-1', value: v, source: 'InvestingLive', published_at: at, official: false });
  const same = cpi({ actual: '0.3%', actual_evidence: agency('0.3%') });
  assert.equal((await fillOfficialFigures([same], { now: clock, clock, readers: readers(doc(good)) })).confirmed, 1);
  assert.equal(same.actual_evidence.source, 'InvestingLive');
  assert.match(figureProof(same), /confirmed by the official issuer/);
  const wrong = cpi({ actual: '0.1%', actual_evidence: agency('0.1%') });
  assert.equal((await fillOfficialFigures([wrong], { now: clock, clock, readers: readers(doc(good)) })).corrected, 1);
  assert.equal(wrong.actual, '0.3%');
  assert.equal(wrong.actual_evidence.corrected[0].value, '0.1%');
  const revised = cpi({ previous: '0.4%', actual: '0.1%', actual_evidence: agency('0.1%') });
  const r = await fillOfficialFigures([revised], { now: clock, clock, readers: readers(doc(good)) });
  assert.equal(revised.actual, '0.1%');
  assert.equal(r.corrected, 0);
  assert.match(r.notes.join(' '), /no se corrige/);
});

test('FRED es secundaria: exige el previo y nunca corrige', async () => {
  const e = { id: 'u', currency: 'USD', title: 'CPI m/m', event_at: at, forecast: '0.2%', previous: '0.2%', actual: null };
  const fred = seriesFor(e).find((s) => s.via === 'fred');
  const d = { points: good, source: 'FRED', source_id: 'fred', url: 'https://fred.stlouisfed.org/x' };
  assert.equal(judgeOfficial(fred, d, e, clock).ok, true);
  assert.equal(judgeOfficial(fred, d, { ...e, previous: '0.4%' }, clock).ok, false);
  const put = { ...e, actual: '0.9%', actual_evidence: { rule: 'RM-1', value: '0.9%', source: 'InvestingLive', published_at: at } };
  await fillOfficialFigures([put], { now: clock, clock, readers: { fred: async () => ({ [fred.id]: d }) } });
  assert.equal(put.actual, '0.9%');
});

test('un organismo caído no rompe el ciclo', async () => {
  const e = cpi();
  const r = await fillOfficialFigures([e], { now: clock, clock, readers: { [serie.via]: async () => { throw new Error('HTTP 503'); } } });
  assert.equal(e.actual, null);
  assert.match(r.notes.join(' '), /503/);
});

test('lectores: FRED mensual y Statistics Canada con su hora de Toronto', () => {
  assert.deepEqual(parseFredCsv('observation_date,A,B\n2026-10-01,1.5,.\n2026-11-01,2,3', 'M'), { A: { points: { '2026-10': 1.5, '2026-11': 2 } }, B: { points: { '2026-11': 3 } } });
  const r = parseStatcan([{ status: 'SUCCESS', object: { productId: 1, coordinate: '2.2', vectorDataPoint: [{ refPer: '2026-11-01', value: 167.1, releaseTime: '2026-12-14T08:30' }] } }]);
  assert.equal(r['1|2.2'].releases['2026-11'], at);
});

test('SNB: un documento en varios idiomas y canales es uno, y los avisos vacíos no entran', () => {
  const mk = (lang, title) => ({ title, url: `https://www.snb.ch/${lang}/publications/communication/press-releases/2026/pre_20261210`, source_type: 'oficial', published_at: '2026-12-10T08:30:00Z', sha256: title, currencies: ['CHF'] });
  assert.equal(documentKey(mk('en', 'a')), documentKey(mk('de', 'b')));
  const { allWindowItems } = deduplicateAndFilterWindow([mk('en', 'Monetary policy assessment'), mk('de', 'Geldpolitische Lagebeurteilung'), mk('fr', 'Examen de la situation')], [], Date.parse('2026-12-11T00:00:00Z'));
  assert.equal(allWindowItems.length, 1);
  const item = (t) => `<item><title>${t}</title><link>https://www.snb.ch/en/x</link><pubDate>Fri, 11 Dec 2026 08:00:00 GMT</pubDate></item>`;
  assert.equal(parseSnbAll(`<rss>${item('2026-12-11 - Data portal - New data')}${item('2026-12-11 - Web-TV - Video')}</rss>`).length, 0);
});

test('depósitos a la vista: titular con la variación y nunca intervención', () => {
  const [n] = parseSnbDeposits('"PublishingDate";"2026-12-21 10:00"\n"2026-12-11";"GI";"430000"\n"2026-12-11";"UEB";"29300"\n"2026-12-11";"TG";"459300"\n"2026-12-18";"GI";"427000"\n"2026-12-18";"UEB";"29100"\n"2026-12-18";"TG";"456100"');
  assert.match(n.title, /week ending 18 December 2026: CHF 456\.1bn \(−3\.2bn on the week\)/);
  assert.equal(interventionOf(n.title, n.published_at).kind, null);
  assert.doesNotMatch(classifyIrisItem({ ...n, source_id: 'snb-deposits', source_type: 'oficial', currency: 'CHF' }).iris_category, /Intervencion/);
});

test('una alerta por dato; las de intervención no se agrupan', () => {
  const n = (o) => ({ currencies: ['CHF'], calendar_title: 'SNB Policy Rate', published_at: '2026-12-10T08:30:00Z', iris_category: 'BC', ...o });
  assert.equal([n(), n(), n({ calendar_title: 'CPI m/m' })].filter(oneAlertPerRelease()).length, 2);
  assert.equal([n({ iris_category: 'Intervencion_EA4' }), n({ iris_category: 'Intervencion_EA4' })].filter(oneAlertPerRelease()).length, 2);
  assert.equal([n({ calendar_title: null }), n({ calendar_title: null })].filter(oneAlertPerRelease()).length, 2);
});

test('la etiqueta BC es solo para bancos centrales', () => {
  const cat = (title, source_id = 'cbc') => classifyIrisItem({ title, source_id, source_type: 'agencia', url: 'https://x.test/a', published_at: at }).iris_category;
  assert.equal(cat('Prime minister speech on new governor of the province'), 'Otros');
  assert.equal(cat('Opening remarks', 'fed-speeches'), 'BC');
  assert.equal(cat('Reserve Bank governor warns households'), 'BC');
});

test('el Tesoro británico o el neozelandés no es el de EE. UU.', () => {
  const of = (id, title) => enrichRaw({ title, url: 'https://x.test/a', body: '', published_at: at }, SOURCES.find((s) => s.id === id)).currencies;
  assert.deepEqual(of('hm-treasury', 'Open letters between HM Treasury and Bank of England'), ['GBP']);
  assert.deepEqual(of('nz-treasury', 'NZ Treasury publishes budget outlook'), ['NZD']);
});

test('ruido: cada fuente deja solo lo suyo', () => {
  const kept = (id, titles) => splitNoise(titles.map((title) => ({ title, url: 'https://x.test/a', body: '' })), SOURCES.find((s) => s.id === id)).kept.map((x) => x.title);
  assert.deepEqual(kept('au-abs-treasury', ['Careers - Treasury.gov.au', 'Labour Force, Australia - Australian Bureau of Statistics']), ['Labour Force, Australia - Australian Bureau of Statistics']);
  assert.deepEqual(kept('us-bls-bea', ['Architects - Bureau of Labor Statistics (.gov)', 'Consumer Price Index News Release - Bureau of Labor Statistics (.gov)']), ['Consumer Price Index News Release - Bureau of Labor Statistics (.gov)']);
  assert.deepEqual(kept('srf', ['Der Spitzenkoch gibt Einblick', 'Nationalbank senkt Leitzins']), ['Nationalbank senkt Leitzins']);
});

test('el mismo comunicado por la web y por Google News es uno', () => {
  assert.equal(comparableTitle('Treasury International Capital Data for October - U.S. Department of the Treasury (.gov)'), comparableTitle('Treasury International Capital Data for October'));
});

test('Atom con el título en xhtml (Statistics Canada) y resumen', () => {
  const [r] = parseRss('<feed><entry><title type="xhtml"><div>Consumer Price Index, November 2026</div></title><link href="https://www150.statcan.gc.ca/n1/daily-quotidien/261214/dq261214a-eng.htm"/><updated>2026-12-14T08:30:00-05:00</updated><summary>CPI rose</summary></entry></feed>');
  assert.equal(r.title, 'Consumer Price Index, November 2026');
  assert.equal(Date.parse(r.published_at), Date.parse(at));
});

test('las fuentes nuevas no se piden desde la página y el actualizador respeta su ritmo', async () => {
  const source = SOURCES.find((s) => s.id === 'statcan');
  assert.equal((await pullOrReuse(source, { updater: false })).health.status, 'error');
  const nowMs = Date.parse(at);
  const prev = { id: 'statcan', url: source.url, status: 'ok', last_attempt_at: new Date(nowMs - 5 * 60_000).toISOString() };
  assert.equal((await pullOrReuse(source, { updater: true, previous: [prev], nowMs })).health, prev);
});

test('la página enseña en inglés el nombre y la nota de cada fuente', () => {
  for (const s of SOURCES) {
    assert.doesNotMatch(sourceName(s.name).replace(/^(?:Brújula de Mercados|Negocios TV)$/, ''), /[áéíóúñ]|Negocios|Discursos|Comunicados|Prensa|Francia|Reino/, s.id);
    if (s.channel_note) assert.ok(CHANNEL_NOTE[s.id], s.id);
  }
});

// ---- Auditoría de Astra de la v7.0 (27-dic-2026)
test('R70-01: sin una lectura propia, en la misma dirección, no hay copia', async () => {
  const now = Date.parse('2026-12-27T13:00:00Z');
  const beat = { last_check_at: '2026-12-27T12:59:00Z', failing_sources: [] };
  const down = SOURCES.map((s) => ({ id: s.id, url: s.url, status: 'error', last_error: 'HTTP 404' }));
  const row = (s) => ({ id: s.id, url: s.url, status: 'ok', last_success_at: '2026-12-27T12:59:00Z' });
  const old = SOURCES.slice(0, 34).map(row);
  const before = labelLiveAgainstActions(down, old, now, beat);
  assert.equal(before.filter((s) => s.status === 'cached').length, 34);
  assert.equal(irisHealth(before).status, 'CRITICAL'); // 34/54, por debajo del 80 % de siempre
  assert.equal(irisHealth(labelLiveAgainstActions(down, SOURCES.map(row), now, beat)).status, 'CLEAN');
  assert.equal(labelLiveAgainstActions(down, [], now, beat).filter((s) => s.status === 'cached').length, 0);
  assert.equal(labelLiveAgainstActions(down, SOURCES.map(row), now, null).filter((s) => s.status === 'cached').length, 0);
  const moved = old.map((s, i) => (i ? s : { ...s, url: 'https://news.google.com/rss/search?q=x' }));
  assert.equal(labelLiveAgainstActions(down, moved, now, beat)[0].status, 'error');
  assert.notEqual(publishSignature({ sources: old }), publishSignature({ sources: moved }));
});

test('R70-02: un sello anterior a la cita no rellena ni corrige, ni por un segundo', async () => {
  for (const [s, ok] of [[-301, false], [-300, false], [-1, false], [0, true], [1, true]]) {
    const released = new Date(Date.parse(at) + s * 1000).toISOString();
    const empty = cpi();
    const full = cpi({ actual: '0.1%', actual_evidence: { rule: 'RM-1', value: '0.1%', source: 'InvestingLive', published_at: at } });
    await fillOfficialFigures([empty], { now: clock, clock, readers: readers(doc(good, released)) });
    await fillOfficialFigures([full], { now: clock, clock, readers: readers(doc(good, released)) });
    assert.equal(empty.actual, ok ? '0.3%' : null, `${s} s`);
    assert.equal(full.actual, ok ? '0.3%' : '0.1%', `${s} s`);
    if (ok) assert.deepEqual([empty.actual_evidence.published_at, empty.actual_evidence.issuer_released, empty.actual_evidence.event_at, empty.actual_evidence.captured_at], [released, released, at, new Date(clock).toISOString()]);
  }
});

test('R70-02: la ONS da solo el día y así se enseña', async () => {
  const e = { id: 'g', currency: 'GBP', title: 'CPI y/y', event_at: '2026-12-16T07:00:00.000Z', previous: '3.0%', forecast: '3.0%', actual: null };
  const [s] = seriesFor(e);
  const d = { points: { '2026-10': 3, '2026-11': 3.2 }, released: '2026-12-16T00:00:00.000Z', day: true, source: 'ONS', source_id: 'ons-series', url: 'https://www.ons.gov.uk/x' };
  const now = Date.parse(e.event_at) + 60_000;
  await fillOfficialFigures([e], { now, clock: now, readers: { ons: async () => ({ [s.id]: d }) } });
  assert.equal(e.actual, '3.2%');
  assert.equal(e.actual_evidence.published_basis, 'scheduled');
  assert.match(figureProof(e), /released on 2026-12-16 \(the issuer gives only the day\)/);
});

test('R70-03: los salarios sin primas no vuelven por el registro, la agenda anterior ni sin red', () => {
  const rows = [['2026-11-17', '3.5%', 'UK AVERAGE EARNINGS (EX-BONUS) ACTUAL 3.5% (FORECAST 3.6%, PREVIOUS 3.7%) $MACRO', '3.6%'],
    ['2026-12-15', '3.4%', 'UK AVERAGE EARNINGS (EX-BONUS) ACTUAL 3.4% (FORECAST 3.4%, PREVIOUS 3.5%) $MACRO', '3.3%']];
  for (const [day, value, headline, issuer] of rows) {
    const event_at = `${day}T07:00:00.000Z`;
    const evidence = { rule: 'RM-1', value, headline, published_at: `${day}T07:00:20.000Z`, captured_at: `${day}T07:05:00.000Z` };
    const base = { id: day, currency: 'GBP', title: 'Average Earnings Index 3m/y', event_at };
    const led = { figures: [{ ...base, actual: value, evidence }] };
    const fresh = { ...base, actual: null };
    carryActuals([fresh], ledgerAsEvents(led));
    carryActuals([fresh], [{ ...base, actual: value, actual_evidence: evidence }]);
    assert.equal(fresh.actual, null);
    const kept = { ...base, actual: value, actual_evidence: evidence }; // agenda anterior reutilizada entera
    linkReleases([], [kept], { capturedAt: '2026-12-27T13:00:00Z' });
    assert.equal(kept.actual, null);
    const out = updateLedger(led, [], '2026-12-27T13:00:00Z');
    assert.equal(out.figures.length, 0);
    assert.deepEqual([out.withdrawn[0].actual, out.withdrawn[0].evidence, out.withdrawn[0].issuer_first_value], [value, evidence, issuer]);
    assert.deepEqual(updateLedger(out, [], '2026-12-27T14:00:00Z').withdrawn, out.withdrawn);
  }
});

test('un periodo que ya salió no rellena una segunda cita', async () => {
  const mk = (day) => ({ id: `c${day}`, currency: 'USD', title: 'Unemployment Claims', event_at: `2026-12-${day}T13:30:00.000Z`, previous: '181K', forecast: '190K', actual: null });
  const s = seriesFor(mk(23))[0];
  const opts = (day, history = []) => ({ now: Date.parse(mk(day).event_at) + 60_000, clock: Date.parse(mk(day).event_at) + 60_000, history, readers: { fred: async () => ({ [s.id]: { points: { '2026-12-12': 181000, '2026-12-19': 181000 }, source: 'FRED' } }) } });
  const first = mk(23);
  await fillOfficialFigures([first], opts(23));
  assert.equal(first.actual, '181K');
  const second = mk(24);
  const r = await fillOfficialFigures([second], opts(24, [first]));
  assert.equal(second.actual, null);
  assert.match(r.notes.join(' '), /ya salió el 2026-12-23/);
  const next = mk(31);
  await fillOfficialFigures([next], opts(31, [first]));
  assert.equal(next.actual, null); // la semana del 26 aún no está en la serie
});

test('el previo de FRED se enseña como exacto o como distinto, nunca como coincidente si no lo es', () => {
  const v = { rule: 'RM-1', proof: 'serie', source: 'FRED', headline_previous: '0.3%', calendar_previous: '0.2%' };
  assert.match(figureProof({ actual_evidence: { ...v, proof_exact: false } }), /it now shows 0\.3% as the previous value, the agenda shows 0\.2%/);
  assert.match(figureProof({ actual_evidence: { ...v, proof_exact: true } }), /previous value matches/);
});

test('depósitos del SNB: hora de Zúrich en verano y «on the week» solo si son siete días', () => {
  const csv = (a, b, h) => `"PublishingDate";"${h}"\n"${a}";"TG";"100"\n"${a}";"GI";"90"\n"${a}";"UEB";"10"\n"${b}";"TG";"200"\n"${b}";"GI";"180"\n"${b}";"UEB";"20"`;
  const [summer] = parseSnbDeposits(csv('2026-07-03', '2026-07-10', '2026-07-13 10:00'));
  assert.equal(summer.published_at, '2026-07-13T08:00:00.000Z');
  assert.match(summer.title, /on the week/);
  assert.match(parseSnbDeposits(csv('2026-06-26', '2026-07-10', '2026-07-13 10:00'))[0].title, /since 2026-06-26/);
});

test('las fuentes nuevas se leen cada 15 minutos o más', () => {
  const added = ['snb-all', 'snb-deposits', 'ch-cpi', 'nzz', 'srf', 'nz-herald', 'businessdesk', 'statcan', 'finance-canada', 'cbc', 'census', 'bea', 'fed-speeches', 'hm-treasury', 'boe-speeches', 'bbc', 'ecb-stats', 'insee', 'abc-au', 'smh'];
  for (const id of added) assert.ok(SOURCES.find((s) => s.id === id).pollMs >= 900_000, id);
});

// Auditoría v7.1 de Astra (27-dic-2026): R71-01 a R71-03.
const budget = (id, event_at, o = {}) => ({ id, currency: 'USD', title: 'Federal Budget Balance', event_at, forecast: '-190.0B', previous: '-284.4B', actual: null, ...o });

test('R71-01: una cita que cambia de hora sigue siendo una sola cifra, con su captura y su historia', () => {
  const evidence = { rule: 'RM-1', value: '-183.00B', headline: 'US Federal budget balance -183.00B', published_at: '2026-12-10T19:00:32.000Z', captured_at: '2026-12-10T19:02:00.000Z', event_at: '2026-12-10T18:58:00.000Z' };
  const old = budget('a', '2026-12-10T18:58:00.000Z', { actual: '-183.00B', actual_evidence: evidence });
  const now = '2026-12-10T19:05:00Z';
  const one = updateLedger(null, [old], now);
  const moved = budget('b', '2026-12-10T19:00:00.000Z');
  carryActuals([moved], ledgerAsEvents(one));
  assert.equal(moved.actual, '-183.00B');
  const out = updateLedger(one, [moved], now);
  assert.equal(out.figures.length, 1);
  assert.deepEqual([out.figures[0].id, out.figures[0].evidence, out.figures[0].rescheduled_from], ['b', evidence, [{ id: 'a', event_at: '2026-12-10T18:58:00.000Z' }]]);
  // Estable en los ciclos siguientes, en cualquier orden y aunque la agenda traiga las dos.
  for (const list of [[], [moved], [old, moved], [moved, old]]) assert.deepEqual(updateLedger(out, list, now).figures, out.figures);
  for (const list of [[old, moved], [moved, old]]) assert.deepEqual(updateLedger(null, list, now).figures, out.figures);
  // La cifra sigue llegando a la agenda con cualquiera de las dos horas.
  const back = budget('a', '2026-12-10T18:58:00.000Z');
  carryActuals([back], ledgerAsEvents(out));
  assert.equal(back.actual, '-183.00B');
  // Un repaso posterior del organismo no pierde la historia.
  const confirmed = { ...moved, actual_evidence: { ...evidence, issuer_last: { value: '-183.00B' } } };
  const later = updateLedger(out, [confirmed], now).figures;
  assert.deepEqual([later.length, later[0].evidence.issuer_last.value, later[0].rescheduled_from.length], [1, '-183.00B', 1]);
});

test('R71-01: dos decisiones seguidas o dos semanas no se juntan', () => {
  const mk = (id, event_at, previous, actual) => ({ id, currency: 'USD', title: 'Federal Funds Rate', event_at, previous, forecast: null, actual, actual_evidence: { rule: 'RM-1', value: actual, headline: `Fed ${actual}`, published_at: event_at, event_at } });
  const two = [mk('a', '2026-12-10T13:00:00.000Z', '4.00%', '3.50%'), mk('b', '2026-12-11T12:00:00.000Z', '3.50%', '3.00%')];
  assert.equal(updateLedger(null, two, '2026-12-12T00:00:00Z').figures.length, 2);
  const weeks = [mk('a', '2026-12-10T13:30:00.000Z', '181K', '181K'), mk('b', '2026-12-17T13:30:00.000Z', '181K', '181K')];
  assert.equal(updateLedger(null, weeks, '2026-12-18T00:00:00Z').figures.length, 2);
});

test('R71-02: la ONS se enseña y se compara con la fecha de Londres, en julio y en invierno', () => {
  const v = (issuer_released) => ({ actual_evidence: { proof: 'documento', origin: 'primary', published_basis: 'scheduled', issuer_released } });
  assert.match(figureProof(v('2026-07-14T23:00:00.000Z')), /released on 2026-07-15/);
  assert.match(figureProof(v('2026-12-15T00:00:00.000Z')), /released on 2026-12-15/);
  const e = (event_at) => ({ id: 'g', currency: 'GBP', title: 'CPI y/y', event_at, previous: '3.0%', forecast: '3.0%', actual: null });
  const s = seriesFor(e('2026-07-15T06:00:00.000Z'))[0];
  const judge = (event_at, period, before, released) => judgeOfficial(s, { points: { [before]: 3, [period]: 3.1 }, released, day: true }, e(event_at), Date.parse(event_at) + 60_000);
  assert.equal(judge('2026-07-15T06:00:00.000Z', '2026-06', '2026-05', '2026-07-14T23:00:00.000Z').ok, true);
  assert.equal(judge('2026-07-15T06:00:00.000Z', '2026-06', '2026-05', '2026-07-13T23:00:00.000Z').ok, false);
  assert.equal(judge('2026-12-16T07:00:00.000Z', '2026-11', '2026-10', '2026-12-16T00:00:00.000Z').ok, true);
  assert.equal(judge('2026-12-16T07:00:00.000Z', '2026-11', '2026-10', '2026-12-15T00:00:00.000Z').ok, false);
});

test('R71-03: el orden de la lista no cambia el resultado', async () => {
  const mk = (day) => ({ id: `c${day}`, currency: 'USD', title: 'Unemployment Claims', event_at: `2026-12-${day}T13:30:00.000Z`, previous: '181K', forecast: '190K', actual: null });
  const clock24 = Date.parse('2026-12-24T13:30:00.000Z');
  const src = { fred: async () => ({ [seriesFor(mk(23))[0].id]: { points: { '2026-12-12': 181000, '2026-12-19': 181000 }, source: 'FRED' } }) };
  for (const days of [[23, 24], [24, 23]]) {
    const list = days.map(mk);
    const r = await fillOfficialFigures(list, { now: clock24, clock: clock24, readers: src });
    assert.equal(r.filled, 1);
    assert.deepEqual(list.map((x) => x.id), days.map((d) => `c${d}`)); // la lista del que llama no se reordena
    assert.equal(list.find((x) => x.id === 'c23').actual, '181K');
  }
});

test('R71-03: si el organismo publica después de la cita aplazada, la cifra es de la aplazada', async () => {
  for (const flip of [false, true]) {
    const list = [cpi({ id: 'vieja' }), cpi({ id: 'nueva', event_at: '2026-12-14T15:00:00.000Z' })];
    if (flip) list.reverse();
    const t = Date.parse('2026-12-14T15:04:00.000Z');
    await fillOfficialFigures(list, { now: t, clock: t, readers: readers(doc(good, '2026-12-14T15:00:00.000Z')) });
    assert.equal(list.find((x) => x.id === 'vieja').actual, null);
    assert.equal(list.find((x) => x.id === 'nueva').actual, '0.3%');
  }
});
