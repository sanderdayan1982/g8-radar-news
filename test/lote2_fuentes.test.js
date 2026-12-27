// Lote 2 v7.0 «Fuentes por divisa» (27-dic-2026). Orden del dueño: «AHORA LOTE 2».
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOURCES } from '../src/config.js';
import { fillOfficialFigures, judgeOfficial, officialDue, parseFredCsv, parseStatcan, seriesFor } from '../src/officialFigures.js';
import { parseSnbAll, parseSnbDeposits } from '../src/officialFeeds.js';
import { classifyIrisItem, comparableTitle, deduplicateAndFilterWindow, documentKey, oneAlertPerRelease, pullOrReuse } from '../src/irisCollector.js';
import { enrichRaw, parseRss } from '../src/enrich.js';
import { splitNoise } from '../src/noiseFilter.js';
import { interventionOf } from '../src/intervention.js';
import { updateLedger } from '../src/agenda.js';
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

test('el registro anota el previo de la publicación siguiente sin cambiar la cifra', () => {
  const now = '2026-12-20T00:00:00.000Z';
  const e = cpi({ actual: '0.3%', actual_evidence: { rule: 'RM-1', value: '0.3%', published_at: at, captured_at: at } });
  const next = cpi({ id: 'y', event_at: '2027-01-19T13:30:00.000Z', previous: '0.4%' });
  const { figures } = updateLedger(null, [e, next], now);
  assert.equal(figures.length, 1);
  assert.equal(figures[0].actual, '0.3%');
  assert.deepEqual(figures[0].next_release, { event_at: next.event_at, previous: '0.4%', same: false });
});

test('la página enseña en inglés el nombre y la nota de cada fuente', () => {
  for (const s of SOURCES) {
    assert.doesNotMatch(sourceName(s.name).replace(/^(?:Brújula de Mercados|Negocios TV)$/, ''), /[áéíóúñ]|Negocios|Discursos|Comunicados|Prensa|Francia|Reino/, s.id);
    if (s.channel_note) assert.ok(CHANNEL_NOTE[s.id], s.id);
  }
});
