// t17dic (orden de Rumi, 17-dic-2026) · RadarNews snb-bills
// 1 · irisCollector.js usaba isSnbBillsFallback / parseIssuedSnbBillsPdf sin importarlos: el respaldo PDF lanzaba
//     ReferenceError, se ignoraba y la fuente quedaba «HTTP null con 0 titulares extraídos» desde el 13-nov.
// 2 · El PDF oficial escribe día/mes sin cero inicial («11.1.2027»): esas filas (subasta 10.12.2026) se perdían.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseIssuedSnbBillsText } from '../src/snbBills.js';

test('irisCollector importa el respaldo oficial de SNB Bills', () => {
  const src = readFileSync(new URL('../src/irisCollector.js', import.meta.url), 'utf8');
  assert.match(src, /import \{[^}]*\bisSnbBillsFallback\b[^}]*\} from '\.\/snbBills\.js'/);
  assert.match(src, /import \{[^}]*\bparseIssuedSnbBillsPdf\b[^}]*\} from '\.\/snbBills\.js'/);
});

test('filas con día o mes sin cero inicial se leen y se normalizan a ISO', () => {
  const text = [
    "10.12.2026   CH1478193332   1'000'000   N   28   14.12.2026   11.1.2027   VR, A   100.0042",
    "10.12.2026   CH1478193340   1'000'000   N   84   14.12.2026   8.3.2027    VR, A   100.0120",
    "03.12.2026   CH1478193316   1'000'000   N   28   07.12.2026   04.01.2027  VR, A   100.0015",
  ].join('\n');
  const rows = parseIssuedSnbBillsText(text);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].published_at, '2026-12-10T17:00:00.000Z');
  assert.match(rows[0].body, /redemption 2027-01-11/);
  assert.match(rows[1].body, /redemption 2027-03-08/);
});
