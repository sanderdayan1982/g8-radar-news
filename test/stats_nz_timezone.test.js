// Stats NZ publica PageDate en hora local Pacific/Auckland, sin zona.
// El parser no puede añadir Z a ciegas: en diciembre NZDT es UTC+13 y en julio NZST es UTC+12.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHtmlList } from '../src/enrich.js';
import {
  buildCoverage,
  deduplicateAndFilterWindow,
  retainHeadlines,
  OFFICIAL_WINDOW_DAYS,
} from '../src/irisCollector.js';

const STATS_NZ_LISTING = 'https://www.stats.govt.nz/news/';

function statsNzPaginatedHtml({ title, path, pageDate, isPublished = null }) {
  const page = {
    Title: title,
    PageLink: path,
    PageDate: pageDate,
    MetaDescription: `${title}. Official Stats NZ release used to keep the data-value payload above the parser length floor.`,
  };
  if (isPublished != null) page.IsPublished = isPublished;
  const json = JSON.stringify({ PaginatedBlockPages: [page] }).replace(/"/g, '&quot;');
  return `<div class="listing" data-value="${json}"></div>`;
}

function statsNzItem(overrides = {}) {
  return {
    title: 'Economic snapshot: Fuel prices fall in September 2026 quarter but remain higher than a year ago',
    body: 'Fuel prices fell in the September 2026 quarter compared with the June 2026 quarter.',
    source: 'Stats NZ',
    source_id: 'stats-nz',
    source_type: 'oficial',
    url: 'https://www.stats.govt.nz/news/economic-snapshot-fuel-prices-fall-in-september-2026-quarter-but-remain-higher-than-a-year-ago/',
    published_at: '2026-12-22T10:45:00.000Z',
    currencies: ['NZD'],
    ...overrides,
  };
}

test('PageDate naive de Stats NZ en diciembre se interpreta como NZDT (UTC+13)', () => {
  const html = statsNzPaginatedHtml({
    title: 'Economic snapshot: Fuel prices fall in September 2026 quarter but remain higher than a year ago',
    path: '/news/economic-snapshot-fuel-prices-fall-in-september-2026-quarter-but-remain-higher-than-a-year-ago/',
    pageDate: '2026-12-22 10:45:00',
  });
  const items = parseHtmlList(html, STATS_NZ_LISTING);
  assert.equal(items.length, 1);
  assert.equal(items[0].published_at, '2026-12-21T21:45:00.000Z');
});

test('PageDate naive de Stats NZ en julio se interpreta como NZST (UTC+12)', () => {
  const html = statsNzPaginatedHtml({
    title: 'Labour market statistics: June 2026 quarter employment release',
    path: '/news/labour-market-statistics-june-2026-quarter-employment-release/',
    pageDate: '2026-07-15 10:45:00',
  });
  const items = parseHtmlList(html, STATS_NZ_LISTING);
  assert.equal(items.length, 1);
  assert.equal(items[0].published_at, '2026-07-14T22:45:00.000Z');
});

test('IsPublished naive de Stats NZ usa Pacific/Auckland cuando PageDate falta', () => {
  const html = statsNzPaginatedHtml({
    title: 'Retail activity up 2.2 percent in the September 2026 quarter',
    path: '/news/retail-activity-up-2-2-percent-in-the-september-2026-quarter/',
    pageDate: '',
    isPublished: '2026-12-16 10:45:00',
  });
  const items = parseHtmlList(html, STATS_NZ_LISTING);
  assert.equal(items.length, 1);
  assert.equal(items[0].published_at, '2026-12-15T21:45:00.000Z');
});

test('PageDate de Stats NZ con Z u offset explícito no se reinterpreta como hora local', () => {
  const withZ = parseHtmlList(statsNzPaginatedHtml({
    title: 'GDP increases 0.3 percent in the September 2026 quarter',
    path: '/news/gdp-increases-0-3-percent-in-the-september-2026-quarter/',
    pageDate: '2026-12-17T10:45:00Z',
  }), STATS_NZ_LISTING);
  assert.equal(withZ[0].published_at, '2026-12-17T10:45:00.000Z');

  const withOffset = parseHtmlList(statsNzPaginatedHtml({
    title: 'Current account deficit $4.5 billion in the September 2026 quarter',
    path: '/news/current-account-deficit-4-5-billion-in-the-september-2026-quarter/',
    pageDate: '2026-12-16T10:45:00+13:00',
  }), STATS_NZ_LISTING);
  assert.equal(withOffset[0].published_at, '2026-12-15T21:45:00.000Z');
});

test('un published_at futuro no entra a last_item_at ni deja hours_since_last en 0', () => {
  const now = Date.parse('2026-12-22T05:15:00.000Z');
  const past = {
    title: 'RBNZ official statement on the OCR decision path',
    url: 'https://www.rbnz.govt.nz/news/ocr-path',
    source: 'RBNZ',
    source_id: 'rbnz',
    source_type: 'oficial',
    published_at: '2026-12-22T02:00:00.000Z',
    currencies: ['NZD'],
  };
  const future = {
    title: 'Future stamped official headline that must not lead coverage',
    url: 'https://example.com/future-nzd',
    source: 'RBNZ',
    source_id: 'rbnz',
    source_type: 'oficial',
    published_at: '2026-12-22T08:00:00.000Z',
    currencies: ['NZD'],
  };

  const coverage = buildCoverage([past, future], now);
  assert.equal(coverage.NZD.last_item_at, past.published_at);
  assert.equal(coverage.NZD.hours_since_last, 3.3);
  assert.notEqual(coverage.NZD.hours_since_last, 0);

  const { allWindowItems } = deduplicateAndFilterWindow([past, future], [], now, 72);
  assert.equal(allWindowItems.some((item) => item.url === future.url), false);
  assert.equal(allWindowItems.some((item) => item.url === past.url), true);
});

test('ítems stats-nz ya guardados con PageDate local sellada como Z se corrigen al entrar desde el store', () => {
  const now = Date.parse('2026-12-22T05:15:00.000Z');
  const storedFuture = statsNzItem();
  const storedShifted = statsNzItem({
    title: 'Fuel prices fall in November',
    url: 'https://www.stats.govt.nz/news/fuel-prices-fall-in-november/',
    published_at: '2026-12-18T10:45:00.000Z',
  });
  const storedWinter = statsNzItem({
    title: 'Labour market statistics: June 2026 quarter employment release',
    url: 'https://www.stats.govt.nz/news/labour-market-statistics-june-2026-quarter-employment-release/',
    published_at: '2026-07-15T10:45:00.000Z',
  });

  const retained = retainHeadlines([], [storedFuture, storedShifted], now);
  const byUrl = new Map(retained.memoryItems.map((item) => [item.url, item]));
  assert.equal(byUrl.get(storedFuture.url)?.published_at, '2026-12-21T21:45:00.000Z');
  assert.equal(byUrl.get(storedShifted.url)?.published_at, '2026-12-17T21:45:00.000Z');
  assert.equal(retained.coverage.NZD.last_item_at, '2026-12-21T21:45:00.000Z');
  assert.ok(retained.coverage.NZD.hours_since_last > 0);
  assert.notEqual(retained.coverage.NZD.last_item_at, '2026-12-22T10:45:00.000Z');

  const winter = retainHeadlines([], [storedWinter], Date.parse('2026-07-16T00:00:00.000Z'));
  assert.equal(winter.memoryItems[0].published_at, '2026-07-14T22:45:00.000Z');
});

test('un stats-nz ya convertido a UTC no se vuelve a desplazar', () => {
  const now = Date.parse('2026-12-22T05:15:00.000Z');
  const corrected = statsNzItem({ published_at: '2026-12-21T21:45:00.000Z' });
  const retained = retainHeadlines([], [corrected], now);
  assert.equal(retained.memoryItems[0].published_at, '2026-12-21T21:45:00.000Z');
  assert.equal(retained.coverage.NZD.last_item_at, '2026-12-21T21:45:00.000Z');
});

test('la ventana oficial congelada sigue en 45 días', () => {
  assert.equal(OFFICIAL_WINDOW_DAYS, 45);
});
