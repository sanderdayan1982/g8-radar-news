// Lote 1 (27-dic-2026): página en inglés; aquí solo cambia el texto esperado.
// 20-dic-2026 (acta T20DIC-NOISE): spam de conversores cripto, prop trading y homónimos fuera de la cinta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOURCES } from '../src/config.js';
import { noiseReason, splitNoise } from '../src/noiseFilter.js';
import { deduplicateAndFilterWindow } from '../src/irisCollector.js';
import { sourcesSummary, connectionState } from '../public/domain.js';

const src = (id) => SOURCES.find((s) => s.id === id);
const now = Date.parse('2026-12-20T08:30:00Z');
const at = (h) => new Date(now - h * 3600_000).toISOString();

test('conversores cripto (Bleap, Bybit, Crypto.com) son ruido', () => {
  const chPress = src('ch-press');
  for (const title of [
    '1 TONY to CHF - The Mog-scot to Swiss Franc Live Exchange Rate - Bleap',
    'CHF to JESUS - Swiss Franc to Jesus Christ Live Exchange Rate - Bleap',
    'Convert 500 CHF (Swiss Franc) to BTC (Bitcoin) - Bybit',
    'DSFR/HKD Price: Convert Digital Swiss Franc to Hong Kong Dollar - Crypto.com',
  ]) {
    assert.notEqual(noiseReason({ title, source_type: 'agencia', source_id: 'ch-press' }, chPress), null, title);
  }
});

test('prop trading es ruido en cualquier fuente de agencia', () => {
  assert.equal(noiseReason({ title: 'How prediction market prop trading works and what to watch for', source_type: 'agencia', source_id: 'investinglive' }), 'prop_trading');
  assert.equal(noiseReason({ title: 'Find the best Prop Firm for your trading!', source_type: 'breaking', source_id: 'financialjuice' }), 'prop_trading');
});

test('homónimos fuera de tema caen por la guardia temática; noticias macro pasan', () => {
  assert.equal(noiseReason({ title: 'Kara Schlegel - Sports Illustrated', source_type: 'agencia', source_id: 'ch-press' }), 'off_topic');
  assert.equal(noiseReason({ title: 'Bullock Cart Races Make Historic Comeback At Kila Raipur', source_type: 'agencia', source_id: 'au-press' }), 'off_topic');
  for (const [id, title] of [
    ['ch-press', 'Swiss franc remains near 20-month low as Swiss rates hold at zero - www.tmgm.com'],
    ['ch-press', 'SNB holds policy rate at 0% - Reuters'],
    ['au-press', 'NAB brings forward rate cut tip amid rising jobless rate - The Nightly'],
    ['au-press', 'Reserve Bank of Australia Sells Nearly Half of Its Gold Reserves - WSJ'],
    ['nz-press', 'ANZ-Roy Morgan NZ Consumer Confidence wobbles in December, down 5.1 points to 95.1'],
    ['nz-press', 'New Zealand Economy Weaker Than Expected in Third Quarter - WSJ'],
  ]) {
    assert.equal(noiseReason({ title, source_type: 'agencia', source_id: id }), null, title);
  }
});

test('las fuentes oficiales nunca se filtran', () => {
  assert.equal(noiseReason({ title: 'Live exchange rate statistics', source_type: 'oficial', source_id: 'snb-press' }), null);
});

test('splitNoise cuenta motivos y deduplicateAndFilterWindow purga el ruido ya almacenado', () => {
  const items = [
    { title: '1 ELON to CHF - Elon Coin to Swiss Franc Live Exchange Rate - Bleap', url: 'https://x/1', source_type: 'agencia', source_id: 'ch-press', published_at: at(2) },
    { title: 'SNB sight deposits rise again as franc firms', url: 'https://x/2', source_type: 'agencia', source_id: 'ch-press', published_at: at(3) },
  ];
  const r = splitNoise(items);
  assert.equal(r.dropped, 1);
  assert.deepEqual(r.reasons, { converter_page: 1 });
  const { allWindowItems } = deduplicateAndFilterWindow([], items, now);
  assert.deepEqual(allWindowItems.map((x) => x.url), ['https://x/2']);
});

test('UI: las fuentes en caché cuentan como activas (mismo contrato que health.sources_active)', () => {
  const sources = [{ status: 'ok' }, { status: 'ok' }, { status: 'cached' }];
  assert.deepEqual(sourcesSummary(sources), { total: 3, live: 2, active: 3, cached: 1 });
  const data = { sources, last_sync: { finished_at: new Date().toISOString() } };
  assert.notEqual(connectionState(data, null, Date.now()).kind, 'partial');
  const bad = { ...data, sources: [...sources, { status: 'error' }] };
  assert.equal(connectionState(bad, null, Date.now()).kind, 'partial');
});

test('T20DIC-COV: el banner cuenta las fuentes en caché como activas y nombra las fuentes sin publicar', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const fn = app.slice(app.indexOf('function isSourceActiveWithinWindow'), app.indexOf('function liveCoverage'));
  assert.match(fn, /!sourceActive\(s\)/);
  assert.doesNotMatch(app, /Datos degradados: cobertura Act/);
  assert.match(app, /not publishing: /);
  assert.doesNotMatch(app, /Actual publicado \$\{cov\.matched\}/);
});
