// 21-dic-2026: higiene de cinta (sufijo RNZ, conversores ch-press) y falso impacto 5 en discurso NZ.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOURCES } from '../src/config.js';
import { noiseReason } from '../src/noiseFilter.js';
import { deduplicateAndFilterWindow, OFFICIAL_WINDOW_DAYS } from '../src/irisCollector.js';
import {
  categorize, cleanHeadline, enrichRaw, impactOf, isHistoricalCommemoration,
} from '../src/enrich.js';

const NZ_TREASURY = SOURCES.find((s) => s.id === 'nz-treasury');
const RNZ = SOURCES.find((s) => s.id === 'rnz-business');
const FJ = { id: 'investinglive', name: 'InvestingLive', type: 'agencia', currency: null };

const SPEECH_BODY = [
  'Its modern foundations were laid during the Second World War, and for more than eight decades our countries have worked together.',
  'The times are urgent and so must be our actions because the very future of our country depends on it.',
].join(' ');

test('cleanHeadline quita el sufijo « - RNZ» de Google News', () => {
  assert.equal(
    cleanHeadline('AI agents can now do our Christmas shopping. But can we trust them? - RNZ', 'https://news.google.com/rss/articles/x', 'RNZ'),
    'AI agents can now do our Christmas shopping. But can we trust them?',
  );
  assert.equal(
    cleanHeadline('Business confidence slips slightly in December', 'https://www.rnz.co.nz/news/business/1', 'RNZ'),
    'Business confidence slips slightly in December',
  );
});

test('deduplicateAndFilterWindow colapsa pares rnz-business que solo difieren en « - RNZ»', () => {
  const now = Date.parse('2026-12-21T00:00:00Z');
  const official = {
    title: 'AI agents can now do our Christmas shopping. But can we trust them?',
    url: 'https://www.rnz.co.nz/news/business/3282262/ai-agents-can-now-do-our-christmas-shopping-but-can-we-trust-them',
    source: 'RNZ',
    source_id: 'rnz', // LOTE2 (orden «AHORA LOTE 2», 27-dic-2026): rnz-business solo publica titulares de economía
    source_type: 'agencia',
    published_at: '2026-12-20T06:10:00.000Z',
    currencies: ['NZD'],
  };
  const google = {
    title: 'AI agents can now do our Christmas shopping. But can we trust them? - RNZ',
    url: 'https://news.google.com/rss/articles/CBMirgFBVV95cUxNexample',
    source: 'RNZ',
    source_id: 'rnz', // LOTE2 (orden «AHORA LOTE 2», 27-dic-2026): rnz-business solo publica titulares de economía
    source_type: 'agencia',
    published_at: '2026-12-20T06:20:44.000Z',
    currencies: ['NZD'],
  };
  const other = {
    title: 'Hundreds of IKEA workers strike for third time this year - RNZ',
    url: 'https://news.google.com/rss/articles/ikea',
    source: 'RNZ',
    source_id: 'rnz', // LOTE2 (orden «AHORA LOTE 2», 27-dic-2026): rnz-business solo publica titulares de economía
    source_type: 'agencia',
    published_at: '2026-12-19T08:00:00.000Z',
    currencies: ['NZD'],
  };
  const officialIkea = {
    title: 'Hundreds of IKEA workers strike for third time this year',
    url: 'https://www.rnz.co.nz/news/business/3269268/hundreds-of-ikea-workers-strike-for-third-time-this-year',
    source: 'RNZ',
    source_id: 'rnz', // LOTE2 (orden «AHORA LOTE 2», 27-dic-2026): rnz-business solo publica titulares de economía
    source_type: 'agencia',
    published_at: '2026-12-19T07:50:00.000Z',
    currencies: ['NZD'],
  };
  const distinct = {
    title: 'Rents show once in a generation weakness',
    url: 'https://www.rnz.co.nz/news/business/3267687/rents-show-once-in-a-generation-weakness',
    source: 'RNZ',
    source_id: 'rnz', // LOTE2 (orden «AHORA LOTE 2», 27-dic-2026): rnz-business solo publica titulares de economía
    source_type: 'agencia',
    published_at: '2026-12-18T12:00:00.000Z',
    currencies: ['NZD'],
  };

  const { allWindowItems } = deduplicateAndFilterWindow(
    [google, official, other, officialIkea, distinct],
    [],
    now,
  );
  const titles = allWindowItems.map((x) => x.title).sort();
  assert.equal(allWindowItems.length, 3, titles.join(' | '));
  assert.ok(titles.every((t) => !/\s-\sRNZ$/i.test(t)), titles.join(' | '));
  const keptAi = allWindowItems.find((x) => /AI agents/.test(x.title));
  assert.match(keptAi.url, /rnz\.co\.nz/);
  const keptIkea = allWindowItems.find((x) => /IKEA/.test(x.title));
  assert.match(keptIkea.url, /rnz\.co\.nz/);
});

test('enrichRaw de rnz-business publica el titular sin « - RNZ»', () => {
  const item = enrichRaw({
    title: 'Where are the crowds? Northland visitor spending plunges 20 percent - RNZ',
    url: 'https://news.google.com/rss/articles/northland',
    body: '',
    published_at: '2026-12-18T19:32:33.000Z',
  }, RNZ);
  assert.equal(item.title, 'Where are the crowds? Northland visitor spending plunges 20 percent');
});

test('ch-press descarta páginas de conversor / tipo de cambio y deja noticias macro', () => {
  const spam = [
    'Danish Krone - Swiss Franc (DKK - CHF) Exchange Rate - Business Insider',
    'Swiss Franc - United States Dollar (CHF - USD) Exchange Rate - Business Insider',
    'Argentine Peso - Swiss Franc (ARS - CHF) Exchange Rate - Business Insider',
    'Israeli New Shekel - Swiss Franc (ILS - CHF) Exchange Rate - Business Insider',
    'USD to CHF Currency Converter - Live Rates',
    'Currency Converter: Convert 1000 USD to CHF',
  ];
  for (const title of spam) {
    assert.notEqual(
      noiseReason({ title, source_type: 'agencia', source_id: 'ch-press' }),
      null,
      title,
    );
  }
  for (const title of [
    'Swiss franc remains near 20-month low as Swiss rates hold at zero - www.tmgm.com',
    'SNB holds policy rate at 0% - Reuters',
    'Pound To New Zealand Dollar 2027 Forecast: UBS Raises Target To 2.53 - Exchange Rates UK',
    'Australia’s RBA converts $4.67 billion in gold into foreign currency - The Business Standard',
  ]) {
    assert.equal(noiseReason({ title, source_type: 'agencia', source_id: title.startsWith('Pound') || title.startsWith('Australia') ? 'nz-press' : 'ch-press' }), null, title);
  }
});

test('deduplicateAndFilterWindow purga conversores ch-press ya almacenados', () => {
  const now = Date.parse('2026-12-21T00:00:00Z');
  const items = [
    {
      title: 'Swiss Franc - United States Dollar (CHF - USD) Exchange Rate - Business Insider',
      url: 'https://news.google.com/rss/articles/chf-usd',
      source_type: 'agencia',
      source_id: 'ch-press',
      published_at: '2026-12-20T10:00:00.000Z',
    },
    {
      title: 'SNB holds policy rate at 0% - Reuters',
      url: 'https://news.google.com/rss/articles/snb-hold',
      source_type: 'agencia',
      source_id: 'ch-press',
      published_at: '2026-12-20T11:00:00.000Z',
    },
  ];
  const { allWindowItems } = deduplicateAndFilterWindow([], items, now);
  assert.deepEqual(allWindowItems.map((x) => x.title), ['SNB holds policy rate at 0% - Reuters']);
});

test('discurso NZ «An enduring partnership in a changing world» no es impacto 5', () => {
  const item = enrichRaw({
    title: 'An enduring partnership in a changing world',
    body: SPEECH_BODY,
    url: 'https://www.beehive.govt.nz/speech/enduring-partnership-changing-world',
    published_at: '2026-12-03T20:51:45.000Z',
  }, NZ_TREASURY);
  assert.equal(isHistoricalCommemoration(`${item.title} ${item.body}`), true);
  assert.notEqual(item.category, 'geopolitica');
  assert.ok(item.impact <= 3, `impact=${item.impact} category=${item.category}`);
});

test('GEO exige límite de palabra y no trata «warehouse» como guerra', () => {
  assert.equal(categorize('Warehouse fire hits Auckland port logistics hub'), 'otro');
  assert.equal(categorize('Geopolitical tensions flare up after sanctions on Iran'), 'geopolitica');
  assert.equal(categorize('Hostilities resume near the Strait of Hormuz'), 'geopolitica');
});

test('titulares breaking/geopolíticos reales siguen en impacto 5; «urgent» en el cuerpo no basta', () => {
  const geo = enrichRaw({
    title: 'BREAKING: Missile attack closes Hormuz, war risk',
    body: '',
    url: 'https://t.me/InvestingLiveNews/9001',
    published_at: '2026-12-20T12:00:00.000Z',
  }, FJ);
  assert.equal(geo.category, 'geopolitica');
  assert.equal(geo.impact, 5);

  const oil = enrichRaw({
    title: 'Oil hits $117 as missile attack in Hormuz sparks war risk',
    body: '',
    url: 'https://t.me/InvestingLiveNews/9002',
    published_at: '2026-12-20T12:05:00.000Z',
  }, FJ);
  assert.equal(oil.category, 'geopolitica');
  assert.ok(oil.impact >= 3);

  const bodyOnlyUrgent = impactOf({
    title: 'RBNZ holds OCR at 3.25 percent',
    body: 'The times are urgent and so must be our actions.',
    currencies: ['NZD'],
    category: 'banco_central',
    source_type: 'oficial',
    url: 'https://www.rbnz.govt.nz/news/ocr',
  });
  assert.equal(bodyOnlyUrgent, 3);

  const speechBreakingTitle = impactOf({
    title: 'Urgent remarks on the economic outlook',
    body: SPEECH_BODY,
    currencies: ['NZD', 'USD'],
    category: 'otro',
    source_type: 'oficial',
    url: 'https://www.beehive.govt.nz/speech/enduring-partnership-changing-world',
  });
  assert.ok(speechBreakingTitle <= 3, `speech impact=${speechBreakingTitle}`);
});

test('PRE-REG_RADAR_v5.1: la ventana oficial sigue en 45 días', () => {
  assert.equal(OFFICIAL_WINDOW_DAYS, 45);
});
