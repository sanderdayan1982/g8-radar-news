// 22-dic-2026: impacto de ataques a infraestructura energética/marítima y datos G8 de alto impacto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOURCES } from '../src/config.js';
import { categorize, enrichRaw, impactOf } from '../src/enrich.js';
import { resolveCalendarImpact } from '../src/calendar.js';

const INVESTINGLIVE = SOURCES.find((s) => s.id === 'investinglive');

const LIVE_HEADLINE = 'Oil prices jump as Houthis attack Saudi energy and Iran renews shipping attacks';
const STORED_HEADLINE = 'Oil prices jump as houthis attack saudi energy and iran renews shipping attacks';

function scoreHeadline(title, extra = {}) {
  const item = enrichRaw({
    title,
    body: extra.body || '',
    url: extra.url || 'https://t.me/InvestingLiveNews/182145',
    published_at: extra.published_at || '2026-12-22T13:35:24.000Z',
  }, INVESTINGLIVE);
  return item;
}

test('InvestingLive 22-dic: Houthis/Saudi energy/Iran shipping queda en impacto crítico (>=4)', () => {
  for (const title of [LIVE_HEADLINE, STORED_HEADLINE]) {
    const item = scoreHeadline(title);
    assert.equal(item.category, 'geopolitica', title);
    assert.ok(item.impact >= 4, `${title} impact=${item.impact}`);
    assert.ok(item.impact <= 5, `${title} impact=${item.impact}`);
  }
});

test('ataques a energía, petroleros y estrechos suben a impacto alto/crítico', () => {
  const headlines = [
    'Houthi missile hits Red Sea tanker near Bab el-Mandeb',
    'Iran seizes tanker in Strait of Hormuz',
    'Drone attack on Saudi Aramco facility disrupts oil output',
    'Oil hits $117 as missile attack in Hormuz sparks war risk',
    'Missiles strike Gulf energy infrastructure, crude supply at risk',
    'Explosion reported at Saudi oil terminal after drone attack',
  ];
  for (const title of headlines) {
    const item = scoreHeadline(title);
    assert.equal(categorize(title), 'geopolitica', title);
    assert.ok(item.impact >= 4, `${title} impact=${item.impact}`);
  }
});

test('comentario rutinario de petróleo o geopolítica no se infla a impacto crítico', () => {
  const routine = [
    'Oil prices ease as traders weigh OPEC+ output',
    'Analysts say oil could rise if Middle East tensions persist',
    'Saudi energy minister comments on oil market outlook',
    'Geopolitical tensions flare up after sanctions on Iran',
    'Oil inventory report preview: what to watch this week',
    'Brent crude little changed ahead of OPEC+ meeting',
  ];
  for (const title of routine) {
    const item = scoreHeadline(title);
    assert.ok(item.impact < 4, `${title} impact=${item.impact} category=${item.category}`);
  }
});

test('impactOf no trata un discurso oficial como ataque crítico', () => {
  const impact = impactOf({
    title: 'Urgent remarks on the economic outlook',
    body: 'Shipping lanes and energy markets remain in focus.',
    currencies: ['NZD', 'USD'],
    category: 'otro',
    source_type: 'oficial',
    url: 'https://www.beehive.govt.nz/speech/enduring-partnership-changing-world',
  });
  assert.ok(impact <= 3, `speech impact=${impact}`);
});

test('CB Consumer Confidence, ADP mensual y GDP Final G8 quedan en High', () => {
  const high = [
    ['CB Consumer Confidence', 'USD', 'Medium'],
    ['ADP', 'USD', 'Low'],
    ['ADP Non-Farm Employment Change', 'USD', 'Medium'],
    ['ADP Employment Change', 'USD', 'Low'],
    ['Non-Farm Employment Change', 'USD', 'High'],
    ['UK Final GDP', 'GBP', 'Low'],
    ['Final GDP q/q', 'GBP', 'Low'],
    ['Final GDP q/q', 'USD', 'High'],
    ['Advance GDP q/q', 'USD', 'Medium'],
    ['Prelim GDP q/q', 'EUR', 'Low'],
    ['Preliminary GDP q/q', 'GBP', 'Low'],
    ['GDP m/m', 'CAD', 'High'],
    ['GDP q/q', 'JPY', 'Low'],
    ['GDP q/q', 'AUD', 'Medium'],
    ['GDP q/q', 'NZD', 'Low'],
    ['GDP q/q', 'CHF', 'Low'],
    ['Unemployment Rate', 'JPY', 'Low'],
    ['Michigan Consumer Sentiment', 'USD', 'Medium'],
    ['Prelim UoM Consumer Sentiment', 'USD', 'Medium'],
    ['Unemployment Claims', 'USD', 'Low'],
  ];
  for (const [title, currency, feed] of high) {
    assert.equal(
      resolveCalendarImpact(title, currency, feed),
      'High',
      `${currency} ${title} feed=${feed}`,
    );
  }
});

test('datos secundarios de calendario siguen Low y no se promocionan', () => {
  const low = [
    ['ADP Weekly Employment Change', 'USD', 'Low'],
    ['Revised Business Investment q/q', 'GBP', 'Low'],
    ['Richmond Manufacturing Index', 'USD', 'Low'],
    ['NHPI m/m', 'CAD', 'Low'],
    ['Consumer Confidence', 'EUR', 'Low'],
    ['API Weekly Statistical Bulletin', 'USD', 'Low'],
    ['Crude Oil Inventories', 'USD', 'Low'],
    ['Natural Gas Storage', 'USD', 'Low'],
    ['Final GDP Price Index q/q', 'USD', 'Medium'],
    ['Core Durable Goods Orders m/m', 'USD', 'Low'],
    ['Personal Income m/m', 'USD', 'Low'],
    ['CBI Realized Sales', 'GBP', 'Low'],
    ['Current Account', 'GBP', 'Low'],
    ['Housing Starts y/y', 'JPY', 'Low'],
  ];
  for (const [title, currency, feed] of low) {
    assert.equal(
      resolveCalendarImpact(title, currency, feed),
      feed,
      `${currency} ${title} feed=${feed}`,
    );
  }
});

test('Holiday del feed se conserva', () => {
  assert.equal(resolveCalendarImpact('Bank Holiday', 'USD', 'Holiday'), 'Holiday');
});
