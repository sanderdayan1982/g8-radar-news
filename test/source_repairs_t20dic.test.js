// 20-dic-2026: snb-bills live, rnz-business intermitente, jp-mof estancado, RDF <items>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseRss } from '../src/enrich.js';
import { SOURCES } from '../src/config.js';
import { pullSingleSourceFast, sourceFetchTimeoutMs } from '../src/irisCollector.js';

const rdf = `<?xml version="1.0"?>
<rdf:RDF xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Reserve Bank of Australia | Media Releases</title>
    <items><rdf:Seq><rdf:li rdf:resource="https://www.rba.gov.au/media-releases/2026/mr-26-35.html"/></rdf:Seq></items>
    <dc:date>2026-12-10T15:45+10:00</dc:date>
  </channel>
  <item rdf:about="https://www.rba.gov.au/media-releases/2026/mr-26-35.html">
    <title>Appointments to the Payments System Board</title>
    <link>https://www.rba.gov.au/media-releases/2026/mr-26-35.html</link>
    <dc:date>2026-12-10T15:45+10:00</dc:date>
  </item>
  <item rdf:about="https://www.rba.gov.au/media-releases/2026/mr-26-34.html">
    <title>Review of Payments System Regulation</title>
    <link>https://www.rba.gov.au/media-releases/2026/mr-26-34.html</link>
    <dc:date>2026-12-09T11:00+10:00</dc:date>
  </item>
</rdf:RDF>`;

test('parseRss no trata el envoltorio RDF <items> como un titular y lee dc:date', () => {
  const rows = parseRss(rdf);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].title, 'Appointments to the Payments System Board');
  assert.equal(rows[0].published_at, '2026-12-10T05:45:00.000Z');
  assert.equal(rows[1].title, 'Review of Payments System Regulation');
});

test('snb-bills eleva el timeout live de 700 ms al mínimo del PDF oficial', () => {
  const src = SOURCES.find((s) => s.id === 'snb-bills');
  assert.equal(sourceFetchTimeoutMs(src, 700), 8000);
  assert.equal(sourceFetchTimeoutMs(src, 3800), 8000);
  assert.equal(sourceFetchTimeoutMs({ id: 'fed' }, 700), 700);
});

function rssResponse(xml, url) {
  return {
    ok: true,
    status: 200,
    url,
    headers: { get: (name) => (String(name).toLowerCase() === 'content-type' ? 'application/rss+xml' : null) },
    async text() { return xml; },
    async arrayBuffer() { return new TextEncoder().encode(xml).buffer; },
  };
}

function pdfResponse(buf, url) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return {
    ok: true,
    status: 200,
    url,
    headers: { get: (name) => (String(name).toLowerCase() === 'content-type' ? 'application/pdf' : null) },
    async text() { return new TextDecoder('utf-8').decode(bytes); },
    async arrayBuffer() { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); },
  };
}

test('snb-bills parsea el PDF aunque el caller pida 700 ms y el RSS oficial falle', async () => {
  const source = SOURCES.find((s) => s.id === 'snb-bills');
  const pdf = readFileSync(new URL('./fixtures/snb_bills_min.pdf', import.meta.url));
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('snbbbills')) {
      const err = new Error('HTTP 500');
      err.httpStatus = 500;
      throw err;
    }
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, 1200);
      opts.signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(opts.signal.reason || new Error('The operation was aborted due to timeout'));
      });
    });
    return pdfResponse(pdf, u);
  };
  try {
    const { health, items } = await pullSingleSourceFast(source, Date.now(), 700);
    assert.equal(health.ok, true, health.last_error || 'snb-bills debía parsear el PDF');
    assert.equal(health.status, 'ok');
    assert.ok(items.length >= 1);
    assert.match(items[0].title, /Issued SNB Bills/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('rnz-business reintenta un RSS HTTP 200 vacío y recupera ítems reales', async () => {
  const source = SOURCES.find((s) => s.id === 'rnz-business');
  const empty = `<?xml version="1.0"?><rss version="2.0"><channel><title>RNZ Business Headlines</title></channel></rss>`;
  const full = `<?xml version="1.0"?><rss version="2.0"><channel><title>RNZ Business Headlines</title>
    <item><title>Retail spending subdued ahead of holiday season</title>
    <link>https://www.rnz.co.nz/news/business/1</link>
    <pubDate>Sun, 20 Dec 2026 13:49:51 +1300</pubDate></item></channel></rss>`;
  let hits = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    hits += 1;
    return rssResponse(hits === 1 ? empty : full, String(url));
  };
  try {
    const { health, items } = await pullSingleSourceFast(source, Date.now(), 2000);
    assert.equal(health.ok, true);
    assert.equal(items.length, 1);
    assert.match(items[0].title, /Retail spending subdued/);
    assert.ok(hits >= 2, 'debía reintentar el RSS vacío');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('rnz-business usa el fallback Google News si el RSS oficial sigue vacío', async () => {
  const source = SOURCES.find((s) => s.id === 'rnz-business');
  const empty = `<?xml version="1.0"?><rss version="2.0"><channel><title>RNZ Business Headlines</title></channel></rss>`;
  const news = `<?xml version="1.0"?><rss version="2.0"><channel>
    <item><title>Where are the crowds? Northland visitor spending plunges 20 percent - RNZ</title>
    <link>https://news.google.com/rss/articles/example</link>
    <pubDate>Fri, 18 Dec 2026 19:32:33 GMT</pubDate></item></channel></rss>`;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('news.google.com')) return rssResponse(news, u);
    return rssResponse(empty, u);
  };
  try {
    const { health, items } = await pullSingleSourceFast(source, Date.now(), 2000);
    assert.equal(health.ok, true);
    assert.equal(items.length, 1);
    assert.match(items[0].title, /Northland visitor spending/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('burbuja-mercados completa Telegram parado con el RSS oficial del sitio', async () => {
  const source = SOURCES.find((s) => s.id === 'burbuja-mercados');
  assert.equal(source.fallbackUrl, 'https://www.brujulademercados.net/rss/');
  const telegram = `<div class="tgme_widget_message_wrap"><div class="tgme_widget_message_text">Informe de mercado: resumen diario</div><time datetime="2026-12-06T10:37:35+00:00"></time><a href="https://t.me/BrujulaDeMercados/100">x</a></div>`;
  const site = `<?xml version="1.0"?><rss version="2.0"><channel>
    <item><title>La historia Oculta de la Reserva Federal (2019)</title>
    <link>https://www.brujulademercados.net/la-historia-oculta-de-la-reserva-federal-2019/</link>
    <pubDate>Wed, 09 Dec 2026 12:09:10 GMT</pubDate></item></channel></rss>`;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('brujulademercados.net')) return rssResponse(site, u);
    return {
      ok: true,
      status: 200,
      url: u,
      headers: { get: () => 'text/html' },
      async text() { return telegram; },
    };
  };
  try {
    const now = Date.parse('2026-12-20T07:00:00.000Z');
    const { health, items } = await pullSingleSourceFast(source, now, 2000);
    assert.equal(health.ok, true);
    assert.ok(items.some((it) => /historia Oculta de la Reserva Federal/i.test(it.title)));
    assert.equal(health.last_news_published_at, '2026-12-09T12:09:10.000Z');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('jp-mof lee el RSS oficial en inglés del Ministerio de Finanzas', async () => {
  const source = SOURCES.find((s) => s.id === 'jp-mof');
  const xml = `<?xml version="1.0"?><rss version="2.0"><channel>
    <item><title>Auction Result of 20-Year JGBs on December 17, 2026</title>
    <link>https://www.mof.go.jp/english/policy/jgbs/auction/calendar/eresul/eresul20261217.htm</link>
    <pubDate>Thu, 17 Dec 2026 03:35:00 GMT</pubDate></item></channel></rss>`;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => rssResponse(xml, String(url));
  try {
    const { health, items } = await pullSingleSourceFast(source, Date.now(), 2000);
    assert.equal(health.ok, true);
    assert.equal(items[0].published_at, '2026-12-17T03:35:00.000Z');
    assert.match(items[0].title, /20-Year JGBs/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('la función Netlify radar_live se puede empaquetar con esbuild e incluye pdfjs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'radar-live-bundle-'));
  const outfile = join(dir, 'radar_live.bundle.mjs');
  try {
    const result = spawnSync('./node_modules/.bin/esbuild', [
      'netlify/functions/radar_live.mjs',
      '--bundle',
      '--platform=node',
      '--format=esm',
      `--outfile=${outfile}`,
    ], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const bundled = readFileSync(outfile, 'utf8');
    assert.match(bundled, /getDocument/);
    assert.match(bundled, /pdfjs/);
    assert.doesNotMatch(bundled, /from ['"]pdfjs-dist\/legacy\/build\/pdf\.mjs['"]/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el bundle de snb-bills parsea el PDF oficial sin DOMMatrix nativo ni canvas', () => {
  const dir = mkdtempSync(join(tmpdir(), 'snb-bills-bundle-'));
  const outfile = join(dir, 'snbBills.bundle.mjs');
  try {
    const built = spawnSync('./node_modules/.bin/esbuild', [
      'src/snbBills.js',
      '--bundle',
      '--platform=node',
      '--format=esm',
      `--outfile=${outfile}`,
    ], { encoding: 'utf8' });
    assert.equal(built.status, 0, built.stderr || built.stdout);
    const pdfPath = new URL('./fixtures/snb_bills_min.pdf', import.meta.url).pathname;
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', `
      delete globalThis.DOMMatrix;
      delete globalThis.ImageData;
      delete globalThis.Path2D;
      const { parseIssuedSnbBillsPdf } = await import(${JSON.stringify(outfile)});
      const { readFileSync } = await import('node:fs');
      const rows = await parseIssuedSnbBillsPdf(readFileSync(${JSON.stringify(pdfPath)}));
      if (!rows.length) throw new Error('0 rows');
      process.stdout.write(rows[0].title);
    `], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr || run.stdout);
    assert.match(run.stdout, /Issued SNB Bills/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
