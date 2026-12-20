import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classifyIrisItem, computeItemSha256, deduplicateAndFilterWindow } from '../src/irisCollector.js';
import { classifyAgent, MMT_SOVEREIGNTY, computeCalendarLock } from '../src/classifyCurrencies.js';
import { OP_VERSION } from '../src/shadowCalibration.js';

test('IRIS Classifier: detecta las 9 divisas (G8 + XAU) y las 6 categorías institucionales en < 1ms sin LLMs', () => {
  const t0 = performance.now();

  const bcItem = classifyIrisItem({
    title: 'Fed Chair Powell signals FOMC will hold interest rates steady; ECB Lagarde concurs',
    url: 'https://example.com/fed-ecb-1',
    published_at: new Date().toISOString(),
  });
  assert.ok(bcItem.currencies.includes('USD'));
  assert.ok(bcItem.currencies.includes('EUR'));
  assert.equal(bcItem.iris_category, 'BC');

  const fiscalItem = classifyIrisItem({
    title: 'UK Gilts and French OAT bond yields surge ahead of Treasury budget auction deficit',
    url: 'https://example.com/fiscal-1',
    published_at: new Date().toISOString(),
  });
  assert.ok(fiscalItem.currencies.includes('GBP'));
  assert.ok(fiscalItem.currencies.includes('EUR'));
  assert.ok(fiscalItem.iris_categories.includes('Fiscal'));

  const infItem = classifyIrisItem({
    title: 'US Core CPI YoY and Nonfarm Payrolls NFP beat expectations; unemployment drops',
    url: 'https://example.com/cpi-nfp-1',
    published_at: new Date().toISOString(),
  });
  assert.ok(infItem.currencies.includes('USD'));
  assert.equal(infItem.iris_category, 'Inflacion_Empleo');

  const commItem = classifyIrisItem({
    title: 'Spot Gold XAU hits record high as WTI crude oil, iron ore and New Zealand GDT dairy auction rise',
    url: 'https://example.com/comm-1',
    published_at: new Date().toISOString(),
  });
  assert.ok(commItem.currencies.includes('XAU'));
  assert.ok(commItem.currencies.includes('AUD'));
  assert.ok(commItem.currencies.includes('NZD'));
  assert.ok(commItem.currencies.includes('CAD'));
  assert.equal(commItem.iris_category, 'Commodities_ToT');

  const intItem = classifyIrisItem({
    title: 'Japan MoF conducts FX intervention rate check after verbal warning on excessive moves; SNB intervention eyed',
    url: 'https://example.com/mof-1',
    published_at: new Date().toISOString(),
  });
  assert.ok(intItem.currencies.includes('JPY'));
  assert.ok(intItem.currencies.includes('CHF'));
  assert.equal(intItem.iris_category, 'Intervencion_EA4');

  const riskItem = classifyIrisItem({
    title: 'Strait of Hormuz geopolitical escalation sparks systemic bank stress and emergency liquidity swap line',
    url: 'https://example.com/risk-1',
    published_at: new Date().toISOString(),
  });
  assert.equal(riskItem.iris_category, 'Riesgo_Sistemico');

  // Latency is measured warm and per item: a single cold wall-clock sample on a shared CI runner
  // includes JIT/regex compilation and made the publication gate flaky (25.16 ms on 2026-11-08).
  void t0;
  const sample = { title: 'Strait of Hormuz geopolitical escalation sparks systemic bank stress', url: 'https://example.com/x', published_at: new Date().toISOString() };
  for (let i = 0; i < 50; i++) classifyIrisItem(sample);
  const N = 500, w0 = performance.now();
  for (let i = 0; i < N; i++) classifyIrisItem(sample);
  const perItemMs = (performance.now() - w0) / N;
  assert.ok(perItemMs < 1, `Clasificación determinista < 1 ms por titular (media ${perItemMs.toFixed(3)} ms)`);
});

test('Deduplicación estricta sha256(url || title) y ventana limpia de 72 horas', () => {
  const now = Date.now();
  const sha1 = computeItemSha256('https://www.ft.com/content/abc/', 'BOJ rate decision');
  const sha2 = computeItemSha256('http://www.ft.com/content/abc', '  boj rate decision ');
  assert.equal(sha1, sha2, 'URLs equivalentes HTTP/HTTPS y títulos con espacios deben colapsar al mismo SHA-256');

  const recent = {
    title: 'RBA holds cash rate at 4.35%',
    url: 'https://www.rba.gov.au/mr-1',
    source_type: 'breaking',
    published_at: new Date(now - 2 * 3600_000).toISOString(),
  };
  const duplicateRecent = {
    title: 'RBA holds cash rate at 4.35%',
    url: 'https://www.rba.gov.au/mr-1/',
    source_type: 'breaking',
    published_at: new Date(now - 2 * 3600_000).toISOString(),
  };
  const expiredBreaking = {
    title: 'Old breaking news from 5 days ago',
    url: 'https://t.me/FinancialJuice/100',
    source_type: 'breaking',
    published_at: new Date(now - 120 * 3600_000).toISOString(),
  };

  const { allWindowItems } = deduplicateAndFilterWindow([recent, duplicateRecent, expiredBreaking], [], now, 72);
  assert.equal(allWindowItems.length, 1);
  assert.equal(allWindowItems[0].title, 'RBA holds cash rate at 4.35%');
});

test('Candado Anti-Cobro Netlify ([skip netlify]) presente en workflow y netlify.toml', () => {
  // orden Sander 26-nov t395u: RadarNews ignora public/data en netlify.toml
  const wf = readFileSync(new URL('../.github/workflows/update_radar_news.yml', import.meta.url), 'utf8');
  const toml = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  assert.match(wf, /cron:\s*'\*\/5 \* \* \* \*'/);
  const loop = readFileSync(new URL('../scripts/sync_loop.sh', import.meta.url), 'utf8');
  assert.match(loop, /chore\(feed\): sync radar news \[skip netlify\]/);
  assert.match(toml, /\/api\/iris-feed/);
  assert.match(toml, /\/api\/radar-full/);

  const ignoreMatch = toml.match(/^\s*ignore\s*=\s*"([^"]+)"/m);
  assert.ok(ignoreMatch, 'netlify.toml debe definir una regla ignore');
  const ignoreCmd = ignoreMatch[1];
  assert.equal(ignoreCmd, 'bash scripts/netlify_ignore.sh');
  const ignoreScript = readFileSync(new URL('../scripts/netlify_ignore.sh', import.meta.url), 'utf8');
  assert.match(ignoreScript, /CACHED_COMMIT_REF/);
  assert.match(ignoreScript, /COMMIT_REF/);
  assert.match(ignoreScript, /public\/data/);
  assert.match(ignoreScript, /exit 1/);
  const installAt = wf.search(/npm install --omit=dev/);
  const syncAt = wf.indexOf('name: Sync loop');
  assert.ok(installAt > 0 && syncAt > installAt, 'npm install --omit=dev corre antes del Sync loop');
  assert.match(wf, /package-lock\.json/);
  assert.match(wf, /npm ci --omit=dev/);

  const tmp = mkdtempSync(join(tmpdir(), 't395u-ignore-'));
  const gitEnv = {
    ...process.env,
    GIT_AUTHOR_NAME: 't395u',
    GIT_AUTHOR_EMAIL: 't395u@test',
    GIT_COMMITTER_NAME: 't395u',
    GIT_COMMITTER_EMAIL: 't395u@test',
  };
  const git = (...args) => execFileSync('git', args, { cwd: tmp, env: gitEnv, encoding: 'utf8' });
  const ignoreScriptPath = new URL('../scripts/netlify_ignore.sh', import.meta.url).pathname;
  const runIgnore = (cached, commit) => spawnSync('bash', [ignoreScriptPath], {
    cwd: tmp,
    env: { ...gitEnv, CACHED_COMMIT_REF: cached, COMMIT_REF: commit },
    encoding: 'utf8',
  });

  try {
    git('init', '-q', '-b', 'main');
    mkdirSync(join(tmp, 'public', 'data'), { recursive: true });
    mkdirSync(join(tmp, 'netlify'), { recursive: true });
    writeFileSync(join(tmp, 'public/index.html'), 'v1\n');
    writeFileSync(join(tmp, 'public/data/feed.json'), '{"n":1}\n');
    writeFileSync(join(tmp, 'netlify.toml'), 'placeholder\n');
    writeFileSync(join(tmp, 'SPEC.md'), 'spec\n');
    git('add', '.');
    git('commit', '-qm', 'base');
    const base = git('rev-parse', 'HEAD').trim();

    writeFileSync(join(tmp, 'public/data/feed.json'), '{"n":2}\n');
    git('add', 'public/data/feed.json');
    git('commit', '-qm', 'data only');
    const dataSha = git('rev-parse', 'HEAD').trim();
    const dataRun = runIgnore(base, dataSha);
    assert.equal(dataRun.status, 0, 'commit solo public/data debe ignorarse (exit 0 = no publicar)');

    git('checkout', '-q', '-B', 'code', base);
    writeFileSync(join(tmp, 'public/index.html'), 'v2-code\n');
    git('add', 'public/index.html');
    git('commit', '-qm', 'code');
    const codeSha = git('rev-parse', 'HEAD').trim();
    const codeRun = runIgnore(base, codeSha);
    assert.equal(codeRun.status, 1, 'commit de código debe publicar (exit 1)');

    const expectPublish = (label, mutate) => {
      git('checkout', '-q', '-B', 'probe', base);
      mutate();
      git('add', '-A');
      git('commit', '-qm', label);
      const sha = git('rev-parse', 'HEAD').trim();
      const run = runIgnore(base, sha);
      assert.equal(run.status, 1, `${label} debe publicar (exit 1)`);
    };
    expectPublish('src', () => {
      mkdirSync(join(tmp, 'src'), { recursive: true });
      writeFileSync(join(tmp, 'src/irisCollector.js'), 'v2\n');
    });
    expectPublish('package.json', () => {
      writeFileSync(join(tmp, 'package.json'), '{"dependencies":{}}\n');
    });
    expectPublish('scripts', () => {
      mkdirSync(join(tmp, 'scripts'), { recursive: true });
      writeFileSync(join(tmp, 'scripts/sync_loop.sh'), 'echo v2\n');
    });
    expectPublish('package-lock.json', () => {
      writeFileSync(join(tmp, 'package-lock.json'), '{"lockfileVersion":3}\n');
    });

    const emptyCached = runIgnore('', dataSha);
    assert.equal(emptyCached.status, 1, 'CACHED_COMMIT_REF vacío debe publicar (exit 1)');
    const missingCached = runIgnore('deadbeefdeadbeefdeadbeefdeadbeefdeadbeef', dataSha);
    assert.equal(missingCached.status, 1, 'CACHED_COMMIT_REF irresoluble debe publicar (exit 1)');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('ignore de Netlify publica d8556be8..HEAD y salta un commit solo de public/data', () => {
  const repo = new URL('..', import.meta.url).pathname;
  const script = new URL('../scripts/netlify_ignore.sh', import.meta.url).pathname;
  const run = (cached, commit) => spawnSync('bash', [script], {
    cwd: repo,
    env: { ...process.env, CACHED_COMMIT_REF: cached, COMMIT_REF: commit },
    encoding: 'utf8',
  });

  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  let stale = '';
  try {
    stale = execFileSync('git', ['rev-parse', 'd8556be8'], { cwd: repo, encoding: 'utf8' }).trim();
  } catch {
    stale = '';
  }
  if (stale) {
    const codeRun = run(stale, head);
    assert.equal(codeRun.status, 1, `d8556be8..HEAD debe publicar (exit 1), obtuve ${codeRun.status} ${codeRun.stderr}`);
  }

  const dataSha = execFileSync('git', ['log', '-1', '--format=%H', '--', 'public/data/radar_status.json'], {
    cwd: repo,
    encoding: 'utf8',
  }).trim();
  if (dataSha) {
    let parent = '';
    try {
      parent = execFileSync('git', ['rev-parse', `${dataSha}^`], { cwd: repo, encoding: 'utf8' }).trim();
    } catch {
      parent = '';
    }
    if (parent) {
      const names = execFileSync('git', ['diff', '--name-only', parent, dataSha], { cwd: repo, encoding: 'utf8' })
        .trim()
        .split('\n')
        .filter(Boolean);
      if (names.length && names.every((name) => name.startsWith('public/data/'))) {
        const dataRun = run(parent, dataSha);
        assert.equal(dataRun.status, 0, `commit solo public/data debe saltar el build (exit 0), obtuve ${dataRun.status}`);
      }
    }
  }
});

test('mmt-agent-op-v4.1-G8: Regla 1 (PMI < 50 + AiG AUD) y Ajustes v4.1 (Freno B12 EUR, CONTEXTO_GENERAL sin A1/B2 por defecto, Contracción Laboral NZD)', () => {
  assert.equal(OP_VERSION, 'mmt-agent-op-v4.1-G8');
  assert.equal(MMT_SOVEREIGNTY.USD, 'SOBERANO_EMISOR');
  assert.equal(MMT_SOVEREIGNTY.EUR, 'USUARIO_MONEDA');

  const now = Date.now();
  const pubIso = new Date(now - 30 * 60_000).toISOString();

  // Caso real AUD: Services PMI 48.5 (prev 47.9) + AiG Manufacturing -20.1 + AiG Construction -26.9
  const audPmiSub50 = {
    title: 'AUSTRALIAN SERVICES PMI FINAL ACTUAL 48.5 (FORECAST -, PREVIOUS 47.9)',
    actual: '48.5',
    previous: '47.9',
    currencies: ['AUD'],
    category: 'dato_macro',
    source_type: 'breaking',
    published_at: pubIso,
    fingerprint: 'aud-pmi-485',
  };
  const audAigMfg = {
    title: 'AUSTRALIAN AIG MANUFACTURING INDEX ACTUAL -20.1 (PREVIOUS -8.3)',
    actual: '-20.1',
    previous: '-8.3',
    currencies: ['AUD'],
    category: 'dato_macro',
    source_type: 'breaking',
    published_at: pubIso,
    fingerprint: 'aud-aig-mfg',
  };
  const audAigConst = {
    title: 'AUSTRALIAN AIG CONSTRUCTION INDEX ACTUAL -26.9 (PREVIOUS -18.4)',
    actual: '-26.9',
    previous: '-18.4',
    currencies: ['AUD'],
    category: 'dato_macro',
    source_type: 'breaking',
    published_at: pubIso,
    fingerprint: 'aud-aig-const',
  };

  // Incluso si saliera solo el PMI 48.5 vs 47.9, su impacto máximo es <= +5 y jamás "Dato real fuerte"
  const soloRows = classifyAgent([audPmiSub50], now);
  const audSolo = soloRows.find((r) => r.currency === 'AUD');
  assert.ok(audSolo.score <= 5, `PMI 48.5 < 50 aislado no puede superar +5 (obtuvo ${audSolo.score})`);
  assert.ok(!audSolo.drivers.some((d) => /Dato real fuerte/i.test(d)), 'Prohibido etiquetar PMI < 50 como Dato real fuerte');

  // Combinado con AiG -20.1 y -26.9 en la misma ventana, el neto de actividad real queda negativo
  const clusterRows = classifyAgent([audPmiSub50, audAigMfg, audAigConst], now);
  const audCluster = clusterRows.find((r) => r.currency === 'AUD');
  assert.ok(audCluster.score < 0, `AUD con PMI 48.5 + AiG -20.1/-26.9 debe quedar en terreno negativo (obtuvo ${audCluster.score})`);
  assert.equal(audCluster.ficha_v6, 'B2');

  // Regla 2: Aranceles PM Carney EE.UU.-Canadá -> COST_PUSH / RIESGO EA-1 (STAG_TRAP)
  const carneyTariff = classifyIrisItem({
    title: 'PM Carney warns US-Canada trade tariffs risk supply-chain inflation shock',
    url: 'https://example.com/carney-tariff',
    currencies: ['CAD'],
    published_at: pubIso,
  });
  assert.equal(carneyTariff.ficha_v6, 'EA-1');
  assert.equal(carneyTariff.mmt_lens, 'COST_PUSH_STAG_TRAP');

  // Ajuste 2 v4.1: EUR con B12_EUR_FRAG_RIESGO activo (presupuesto Francia / BCE) frena todo score positivo <= 0
  const eurFragItem = classifyIrisItem({
    title: "ECB's Nagel on France Budget: This isn't a task for monetary policy.",
    url: 'https://example.com/eur-frag',
    currencies: ['EUR'],
    published_at: pubIso,
    fingerprint: 'eur-frag-nagel',
  });
  const eurHawkItem = classifyIrisItem({
    title: 'ECB hawkish rate hike expectations rise 15 bps',
    url: 'https://example.com/eur-hawk',
    currencies: ['EUR'],
    published_at: pubIso,
    fingerprint: 'eur-hawk-1',
  });
  assert.equal(eurFragItem.ficha_v6, 'B12');
  assert.equal(eurFragItem.mmt_lens, 'B12_EUR_FRAG_RIESGO');
  const eurRows = classifyAgent([eurFragItem, eurHawkItem], now);
  const eurRow = eurRows.find((r) => r.currency === 'EUR');
  assert.ok(eurRow.score <= 0, `EUR con B12_EUR_FRAG_RIESGO activo nunca puede tener score > 0 (obtuvo ${eurRow.score})`);
  assert.equal(eurRow.ficha_v6, 'B12');
  assert.equal(eurRow.sovereignty_mmt, 'B12_EUR_FRAG_RIESGO');

  // Ajuste 3 v4.1: Noticias generales/corporativas sin términos de tasas/BC reciben CONTEXTO_GENERAL (ficha_v6: null)
  for (const generalTitle of [
    "Baseball's championship series ran through Milwaukee and Tampa - Bureau of Labor Statistics (.gov)",
    'Northland to get fourth Rural Training Hub',
    'Meta Platforms to price $15B senior notes',
  ]) {
    const item = classifyIrisItem({ title: generalTitle, published_at: pubIso });
    assert.equal(item.ficha_v6, null, `Noticia general no debe tener Ficha A1/B2: ${generalTitle}`);
    assert.equal(item.mmt_lens, 'CONTEXTO_GENERAL');
  }

  // Ajuste 4 v4.1: Desempleo NZ 5.7% vs 5.5% + Wage Growth +0.5% vs +0.6% -> Ficha B2 / Contracción Laboral
  const nzdUnemp = classifyIrisItem({
    title: 'NEW ZEALAND UNEMPLOYMENT RATE ACTUAL 5.7% (FORECAST 5.5%, PREVIOUS 5.4%) $MACRO',
    currencies: ['NZD'],
    category: 'dato_macro',
    source_type: 'breaking',
    published_at: pubIso,
    fingerprint: 'nzd-unemp-57',
  });
  const nzdWage = classifyIrisItem({
    title: 'NEW ZEALAND WAGE GROWTH QOQ ACTUAL 0.5% (FORECAST 0.6%, PREVIOUS 0.6%) $MACRO',
    currencies: ['NZD'],
    category: 'dato_macro',
    source_type: 'breaking',
    published_at: pubIso,
    fingerprint: 'nzd-wage-05',
  });
  assert.equal(nzdUnemp.ficha_v6, 'B2');
  assert.equal(nzdUnemp.mmt_lens, 'CONTRACCION_LABORAL_B2');
  assert.equal(nzdWage.ficha_v6, 'B2');
  assert.equal(nzdWage.mmt_lens, 'CONTRACCION_LABORAL_B2');
  const nzdRows = classifyAgent([nzdUnemp, nzdWage], now);
  const nzdRow = nzdRows.find((r) => r.currency === 'NZD');
  assert.ok(nzdRow.score < -20, `NZD con deterioro laboral doble debe caer bajo -20 (obtuvo ${nzdRow.score})`);
  assert.equal(nzdRow.ficha_v6, 'B2');
  assert.match(nzdRow.drivers[0], /Ficha B2 \/ Contracción Laboral/i);

  // Regla 4: Official Bank Rate dentro de 48 h es TOTAL; el dato ya publicado es POST-EVENTO.
  const calEvents = [
    {
      id: 'boe-1',
      currency: 'GBP',
      title: 'Official Bank Rate',
      impact: 'High',
      event_at: new Date(now + 18 * 3600_000).toISOString(),
    },
    {
      id: 'nzd-1',
      currency: 'NZD',
      title: 'Unemployment Rate',
      impact: 'High',
      actual: '5.7%',
      forecast: '5.5%',
      previous: '5.4%',
      event_at: new Date(now - 4 * 3600_000).toISOString(),
    },
  ];
  const gbpLock = computeCalendarLock('GBP', calEvents, now);
  assert.equal(gbpLock.lock_class, 'DECISION_BC');
  assert.equal(gbpLock.lock_level, 'TOTAL');
  assert.equal(gbpLock.calendar_lock, 'TOTAL');
  const nzdLock = computeCalendarLock('NZD', calEvents, now);
  assert.equal(nzdLock.lock_level, 'NINGUNO');
  assert.equal(nzdLock.calendar_lock, '✓ POST-EVENTO');
  assert.match(nzdLock.post_event_status, /5\.7%.*5\.5%/);
});
