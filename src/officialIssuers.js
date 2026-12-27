/**
 * Qué organismo publica cada serie y desde qué dominio. Solo ese documento puede corregir una cifra
 * (regla RM-1, punto 6). Un agregador, un enlace vacío u otro organismo no corrigen nada.
 */
const S = (...ids) => new Set(ids);

export const ISSUERS = Object.freeze({
  us: [
    ['bls.gov', S('nfp', 'unemployment', 'participation', 'hourly_earnings', 'cpi', 'ppi', 'jolts', 'unit_labor', 'productivity', 'import_prices', 'export_prices')],
    ['bea.gov', S('gdp', 'gdp_price', 'pce', 'personal_income', 'personal_spending', 'trade', 'goods_trade', 'current_account')],
    ['census.gov', S('retail', 'durable', 'factory_orders', 'starts', 'permits', 'new_home', 'trade', 'goods_trade')],
    ['dol.gov', S('claims', 'claims_cont')],
    ['federalreserve.gov', S('policy_rate', 'ip', 'mp', 'capacity')],
    ['eia.gov', S('crude', 'natgas')],
    ['treasury.gov', S('budget_us', 'tic_long')],
  ],
  ez: [
    ['ecb.europa.eu', S('policy_rate', 'm3', 'current_account')],
    ['ec.europa.eu', S('cpi', 'hicp', 'gdp', 'unemployment', 'employment', 'ppi', 'retail', 'ip', 'trade', 'consumer_conf', 'labor_cost')],
  ],
  de: [['destatis.de', S('cpi', 'hicp', 'gdp', 'ppi', 'wpi', 'import_prices', 'retail', 'ip', 'factory_orders', 'trade')], ['arbeitsagentur.de', S('unemployment', 'unemployment_change')]],
  fr: [['insee.fr', S('cpi', 'hicp', 'gdp', 'ppi', 'ip', 'consumer_conf', 'private_payrolls')]],
  it: [['istat.it', S('cpi', 'hicp', 'gdp', 'ppi', 'ip', 'retail', 'trade', 'unemployment')]],
  es: [['ine.es', S('cpi', 'hicp', 'gdp', 'ip', 'retail')]],
  gb: [
    ['ons.gov.uk', S('cpi', 'rpi', 'gdp', 'unemployment', 'earnings_index', 'claimant', 'hmrc', 'retail', 'ip', 'mp', 'construction_output', 'trade', 'goods_trade', 'current_account', 'psnb', 'ppi_input', 'ppi_output', 'hpi')],
    ['bankofengland.co.uk', S('policy_rate', 'mortgage_approvals', 'm4')],
  ],
  jp: [
    ['boj.or.jp', S('policy_rate', 'tankan', 'ppi', 'sppi', 'm2')],
    ['stat.go.jp', S('cpi', 'unemployment', 'household_spending')],
    ['cao.go.jp', S('gdp', 'machinery', 'consumer_conf', 'watchers', 'lei')],
    ['meti.go.jp', S('retail', 'ip')],
    ['mof.go.jp', S('trade', 'current_account', 'capex')], ['customs.go.jp', S('trade')],
    ['mhlw.go.jp', S('cash_earnings')],
  ],
  ch: [['snb.ch', S('policy_rate')], ['bfs.admin.ch', S('cpi', 'ppi', 'retail')], ['statistik.admin.ch', S('cpi', 'ppi', 'retail')], ['seco.admin.ch', S('gdp', 'unemployment', 'consumer_conf')]],
  ca: [
    ['statcan.gc.ca', S('cpi', 'gdp', 'unemployment', 'employment', 'retail', 'trade', 'current_account', 'ippi', 'rmpi', 'permits', 'nhpi', 'productivity')],
    ['bankofcanada.ca', S('policy_rate')],
  ],
  au: [
    ['abs.gov.au', S('cpi', 'gdp', 'unemployment', 'employment', 'retail', 'goods_trade', 'trade', 'current_account', 'wage_index', 'ppi', 'approvals', 'capex', 'company_profits', 'household_spending')],
    ['rba.gov.au', S('policy_rate')],
  ],
  nz: [
    ['stats.govt.nz', S('cpi', 'gdp', 'unemployment', 'employment', 'labor_cost', 'retail', 'trade', 'current_account', 'ppi_input', 'ppi_output', 'approvals', 'food_price')],
    ['rbnz.govt.nz', S('policy_rate', 'infl_exp')],
  ],
});

/** ¿Es este titular un documento propio del organismo que publica la serie? */
export function isSeriesIssuer(item, series) {
  if (item?.source_type !== 'oficial' || !series?.place) return false;
  let url;
  try { url = new URL(String(item.url || '')); } catch { return false; }
  if (url.protocol !== 'https:') return false;
  const host = url.hostname.toLowerCase();
  return (ISSUERS[series.place] || []).some(([domain, ids]) => ids.has(series.indicator) && (host === domain || host.endsWith(`.${domain}`)));
}
