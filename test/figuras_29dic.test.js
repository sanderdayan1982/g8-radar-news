// 29-dic-2026: cifras oficiales que salían vacías (FRED sin respuesta y citas sin serie).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OFFICIAL_WINDOW_MS, fillOfficialFigures, isPrimary, judgeOfficial, officialDue, parseCensus, parseEcb, seriesFor } from '../src/officialFigures.js';

const item = (guid, date, text) => `<item><title>${guid}</title><link>https://www.census.gov/x</link><description><![CDATA[${text}]]></description><guid isPermaLink="false">${guid}</guid><pubDate>${date}</pubDate></item>`;
const XML = [
  item('adv_intl_trade', 'Mon, 28 Dec 2026 08:30:00 -0500', 'The advance international trade deficit in goods increased to $162.7 billion in November from $149.7 billion in October as exports decreased and imports increased.<p><br>November 2026: 8.7° % Change<br>October 2026: 10.7° % Change<br></p>'),
  item('adv_mwts', 'Mon, 28 Dec 2026 08:30:00 -0500', 'November end-of-month inventories were $1,028.0 billion, up 0.2 percent.<p><br>November 2026: +0.2* % Change in Inventories<br>October 2026 (r): +1.1 % Change in Inventories<br></p>'),
  item('intl_trade', 'Tue, 05 Jan 2027 08:30:00 -0500', "The nation's international trade deficit in goods and services decreased to $99.5 billion in January from $104.5 billion in December (revised).<p><br>January 2027: -4.8° % Change<br>December 2026 (r): -0.8° % Change<br></p>"),
].join('');
const census = () => Object.fromEntries(Object.entries(parseCensus(XML)).map(([k, v]) => [k, { ...v, source: 'US Census Bureau', source_id: 'census' }]));
const ev = (title, at, previous, forecast, currency = 'USD') => ({ id: title, currency, title, event_at: at, previous, forecast, actual: null });

test('la balanza avanzada de bienes entra con el saldo del Census, su signo y su mes', async () => {
  const goods = ev('Goods Trade Balance', '2026-12-28T13:30:00.000Z', '-149.5B', '-145.7B');
  const stock = ev('Prelim Wholesale Inventories m/m', '2026-12-28T13:30:00.000Z', '0.9%', '0.5%');
  const now = Date.parse('2026-12-28T13:35:00Z');
  const r = await fillOfficialFigures([goods, stock], { now, clock: now, readers: { census: async () => census() } });
  assert.equal(r.filled, 2);
  assert.equal(goods.actual, '-162.7B');
  assert.equal(goods.actual_evidence.official, true);
  assert.equal(stock.actual, '0.2%');
});

test('el saldo toma el año de cada mes, también entre diciembre y enero', () => {
  assert.deepEqual(census().intl_trade.by.level, { '2027-01': -99.5e9, '2026-12': -104.5e9 });
  assert.deepEqual(census().adv_mwts.by.level, {});
});

test('antes de la hora, el Census no rellena', () => {
  const e = ev('Goods Trade Balance', '2026-12-28T13:30:01.000Z', '-149.5B', '-145.7B');
  assert.equal(judgeOfficial(seriesFor(e)[0], census().adv_intl_trade, e, Date.parse('2026-12-28T14:00:00Z')).ok, false);
});

test('Case-Shiller de 20 ciudades: variación anual y previo comprobado', () => {
  const e = ev('S&P/CS Composite-20 HPI y/y', '2026-12-29T14:00:00.000Z', '2.6%', '2.4%');
  const doc = { points: { '2025-09': 338.3220411434, '2025-10': 337.4240101441, '2026-09': 346.9653673748, '2026-10': 345.674715226 } };
  const v = judgeOfficial(seriesFor(e)[0], doc, e, Date.parse('2026-12-29T18:00:00Z'));
  assert.deepEqual([v.ok, v.value, v.previous, v.previousExact], [true, '2.4%', '2.6%', true]);
});

test('BCE: solo rellena, y solo si el mes es el que toca y el previo cuadra', () => {
  const e = ev('M3 Money Supply y/y', '2026-12-30T09:00:00.000Z', '3.6%', '3.5%', 'EUR');
  const [s] = seriesFor(e);
  const csv = (rows) => parseEcb(`KEY,FREQ,TIME_PERIOD,OBS_VALUE,OBS_STATUS\n${rows.map(([p, v]) => `BSI.X,M,${p},${v},A`).join('\n')}`);
  const clock = Date.parse('2026-12-30T09:05:00Z');
  assert.equal(isPrimary(s), false);
  assert.equal(judgeOfficial(s, csv([['2026-09', 3.57], ['2026-10', 3.5624]]), e, clock).ok, false);
  assert.equal(judgeOfficial(s, csv([['2026-10', 3.5624], ['2026-11', 3.41]]), e, clock).value, '3.4%');
  assert.equal(judgeOfficial(s, csv([['2026-10', 3.1], ['2026-11', 3.41]]), e, clock).ok, false);
});

test('una cifra oficial se busca durante 72 h, para que un corte de un día no la pierda', () => {
  const e = ev('Goods Trade Balance', '2026-12-28T13:30:00.000Z', '-149.5B', '-145.7B');
  assert.equal(OFFICIAL_WINDOW_MS, 72 * 3_600_000);
  assert.equal(officialDue([e], Date.parse('2026-12-30T00:01:00Z')).length, 1);
  assert.equal(officialDue([e], Date.parse('2026-12-31T14:01:00Z')).length, 0);
});

test('FRED se lee con curl y sin hacerse pasar por un navegador', () => {
  const src = readFileSync(new URL('../src/officialFigures.js', import.meta.url), 'utf8');
  assert.match(src, /await getFred\(`https:\/\/fred\.stlouisfed\.org/);
  assert.doesNotMatch(src, /execFile\('curl',[^)]*(?:-A|user-agent)/i);
});
