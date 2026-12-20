/** Official SNB Bills results (t330u): the RSS channel is valid but empty;
 *  current issuances are published in the "Issued SNB Bills" PDF. */

export const SNB_BILLS_PAGE_URL = 'https://www.snb.ch/en/publications/financial-markets/snb_bills_res';
export const SNB_BILLS_RESULTS_PDF_URL =
  'https://www.snb.ch/public/asset/en/www-snb-ch/publications/financial-markets/snb_bills_res/publications0_en/snb_bills_res.n.pdf';

const ROW_RE =
  /(\d{1,2}\.\d{1,2}\.\d{4})\s+(CH\d{10,12})\s+(\S+)\s+([NA])\s+(\d{1,4})\s+(\d{1,2}\.\d{1,2}\.\d{4})\s+(\d{1,2}\.\d{1,2}\.\d{4})/;

function dmyToIso(dmy) {
  const [dd, mm, yyyy] = dmy.split('.');
  return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
}

function rowFromMatch(m, pageUrl) {
  const [, auction, isin, _denom, kind, term, payment, redemption] = m;
  const iso = dmyToIso(auction);
  const kindLabel = kind === 'A' ? 'Increase' : 'Issuance';
  return {
    key: `${iso}|${isin}`,
    item: {
      title: `${iso} - Issued SNB Bills (${isin}, ${kindLabel}, ${term}d)`,
      url: pageUrl,
      published_at: `${iso}T17:00:00.000Z`,
      body: `Auction ${iso} · ISIN ${isin} · ${kindLabel} · ${term} days · payment ${dmyToIso(payment)} · redemption ${dmyToIso(redemption)}`,
    },
  };
}

export function parseIssuedSnbBillsText(text, pageUrl = SNB_BILLS_PAGE_URL) {
  const seen = new Set();
  const rows = [];
  const push = (m) => {
    const { key, item } = rowFromMatch(m, pageUrl);
    if (seen.has(key)) return;
    seen.add(key);
    rows.push(item);
  };
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.match(ROW_RE);
    if (m) push(m);
  }
  if (rows.length === 0) {
    const globalRe = new RegExp(ROW_RE.source, 'g');
    let m;
    while ((m = globalRe.exec(String(text || '')))) push(m);
  }
  return rows;
}

function toU8(buf) {
  if (!buf) return new Uint8Array();
  if (buf instanceof Uint8Array && buf.constructor === Uint8Array) return buf;
  return Uint8Array.from(buf);
}

function looksLikePdf(buf) {
  if (!buf) return false;
  const u8 = toU8(buf);
  return u8.length >= 5 && u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46; // %PDF
}

// pdfjs-dist initializes `new DOMMatrix()` at module load. Node has no DOMMatrix, and the
// Netlify esbuild bundle cannot require the optional native `@napi-rs/canvas` polyfill.
class PdfJsDOMMatrix {
  constructor(init) {
    this.a = 1; this.b = 0; this.c = 0; this.d = 1; this.e = 0; this.f = 0;
    if (init == null) return;
    if (typeof init === 'string') return;
    if (Array.isArray(init) || ArrayBuffer.isView(init)) {
      if (init.length >= 6) {
        this.a = Number(init[0]); this.b = Number(init[1]); this.c = Number(init[2]);
        this.d = Number(init[3]); this.e = Number(init[4]); this.f = Number(init[5]);
      }
      return;
    }
    if (typeof init === 'object') {
      this.a = Number(init.a ?? init.m11 ?? 1);
      this.b = Number(init.b ?? init.m12 ?? 0);
      this.c = Number(init.c ?? init.m21 ?? 0);
      this.d = Number(init.d ?? init.m22 ?? 1);
      this.e = Number(init.e ?? init.m41 ?? 0);
      this.f = Number(init.f ?? init.m42 ?? 0);
    }
  }
  get m11() { return this.a; }
  get m12() { return this.b; }
  get m21() { return this.c; }
  get m22() { return this.d; }
  get m41() { return this.e; }
  get m42() { return this.f; }
  multiplySelf(other) {
    const a = this.a * other.a + this.c * other.b;
    const b = this.b * other.a + this.d * other.b;
    const c = this.a * other.c + this.c * other.d;
    const d = this.b * other.c + this.d * other.d;
    const e = this.a * other.e + this.c * other.f + this.e;
    const f = this.b * other.e + this.d * other.f + this.f;
    this.a = a; this.b = b; this.c = c; this.d = d; this.e = e; this.f = f;
    return this;
  }
  preMultiplySelf(other) {
    const next = new PdfJsDOMMatrix(other).multiplySelf(this);
    this.a = next.a; this.b = next.b; this.c = next.c; this.d = next.d; this.e = next.e; this.f = next.f;
    return this;
  }
  invertSelf() {
    const det = this.a * this.d - this.b * this.c;
    if (!det) {
      this.a = this.b = this.c = this.d = this.e = this.f = NaN;
      return this;
    }
    const a = this.d / det;
    const b = -this.b / det;
    const c = -this.c / det;
    const d = this.a / det;
    const e = (this.c * this.f - this.d * this.e) / det;
    const f = (this.b * this.e - this.a * this.f) / det;
    this.a = a; this.b = b; this.c = c; this.d = d; this.e = e; this.f = f;
    return this;
  }
  translate(tx = 0, ty = 0) {
    return new PdfJsDOMMatrix(this).translateSelf(tx, ty);
  }
  translateSelf(tx = 0, ty = 0) {
    this.e += this.a * tx + this.c * ty;
    this.f += this.b * tx + this.d * ty;
    return this;
  }
  scale(sx = 1, sy = sx) {
    return new PdfJsDOMMatrix(this).scaleSelf(sx, sy);
  }
  scaleSelf(sx = 1, sy = sx) {
    this.a *= sx; this.b *= sx; this.c *= sy; this.d *= sy;
    return this;
  }
}

export function ensurePdfJsDomPolyfills() {
  if (typeof globalThis.DOMMatrix !== 'function') globalThis.DOMMatrix = PdfJsDOMMatrix;
}

async function pdfToText(buf) {
  const data = toU8(buf);
  ensurePdfJsDomPolyfills();
  // Fake worker loads `./pdf.worker.mjs` next to the bundle; Netlify only ships the bundled file.
  // Preload the worker so pdfjs uses globalThis.pdfjsWorker instead of that missing path.
  if (!globalThis.pdfjsWorker?.WorkerMessageHandler) {
    globalThis.pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  }
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await getDocument({ data, disableWorker: true, isEvalSupported: false }).promise;
  const parts = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const lines = [];
    let curY = null;
    let cur = [];
    for (const it of content.items) {
      const y = it.transform ? it.transform[5] : 0;
      const str = it.str || '';
      if (curY != null && Math.abs(y - curY) > 2) {
        lines.push(cur.join(' '));
        cur = [];
      }
      curY = y;
      cur.push(str);
    }
    if (cur.length) lines.push(cur.join(' '));
    parts.push(lines.join('\n'));
  }
  return parts.join('\n');
}

export async function parseIssuedSnbBillsPdf(buf, pageUrl = SNB_BILLS_PAGE_URL) {
  if (!looksLikePdf(buf)) {
    const text = typeof buf === 'string' ? buf : Buffer.from(buf || '').toString('utf8');
    return parseIssuedSnbBillsText(text, pageUrl);
  }
  const text = await pdfToText(buf);
  return parseIssuedSnbBillsText(text, pageUrl);
}

export function isSnbBillsFallback(source) {
  return source?.id === 'snb-bills' || source?.fallbackKind === 'snb_bills_results';
}
