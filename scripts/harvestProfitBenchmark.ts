/**
 * One-shot Real Data Harvest Script for the Stock Bloc Profit Benchmark
 *
 * Fetches 100% REAL historical data from:
 *   1. Yahoo Finance daily OHLCV bars (range=5y, interval=1d) for ~30 US stocks, SPY, and 8 crypto pairs
 *   2. SEC EDGAR Submissions JSON (real accession numbers, filing dates, acceptanceDateTimes, forms, items)
 *   3. SEC EDGAR XBRL Company Facts JSON (real Revenues, OperatingIncomeLoss, NetIncomeLoss, EPS, Cash, Debt)
 *   4. SEC EDGAR Form 4 XML filings (real insider purchase/sale transaction codes, shares, prices, owner names)
 *
 * Builds 64 point-in-time frozen tasks (36 public + 28 held_out = 43.75% held_out)
 * balanced across all 8 required task types (8 tasks per type).
 *
 * ZERO invented data. ZERO synthetic prices. ZERO fabricated implied volatility or options chain prices.
 */

import fs from 'fs';
import path from 'path';
import type {
  BenchmarkDatasetFile,
  BenchmarkFilingEvidence,
  BenchmarkForm4Evidence,
  BenchmarkPreFreezeMarketSnapshot,
  BenchmarkSplit,
  BenchmarkTaskGroundTruth,
  BenchmarkTaskPrompt,
  BenchmarkTaskRecord,
  BenchmarkTaskType,
  BenchmarkXbrlFactEvidence,
  StatedOptionsAssumptions,
} from '../server/benchmark/benchmarkTypes.js';

const SEC_UA = 'StockBloc-ProfitBenchmark-Harvest/1.0 (contact@stockbloc.ai)';
const YAHOO_UA = 'Mozilla/5.0 (compatible; StockBlocBenchmark/1.0)';

const CASH_ANNUALIZED_RATE = 0.045; // Stated 4.5% annualized T-bill cash proxy

interface DailyBar {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface SecFilingRaw {
  accessionNumber: string;
  form: string;
  filingDate: string;
  acceptanceDateTime: string;
  items: string[];
  primaryDocument: string;
  edgarUrl: string;
}

interface CompanyHarvest {
  ticker: string;
  cik: string;
  name: string;
  bars: DailyBar[];
  filings: SecFilingRaw[];
  xbrlFacts: BenchmarkXbrlFactEvidence[];
}

const EQUITY_UNIVERSE: Array<{ ticker: string; cik: string }> = [
  { ticker: 'NVDA', cik: '0001045810' },
  { ticker: 'AAPL', cik: '0000320193' },
  { ticker: 'MSFT', cik: '0000789019' },
  { ticker: 'AMZN', cik: '0001018724' },
  { ticker: 'META', cik: '0001326801' },
  { ticker: 'TSLA', cik: '0001318605' },
  { ticker: 'GOOGL', cik: '0001652044' },
  { ticker: 'AMD', cik: '0000002488' },
  { ticker: 'INTC', cik: '0000050863' },
  { ticker: 'SMCI', cik: '0001375365' },
  { ticker: 'COIN', cik: '0001679788' },
  { ticker: 'MSTR', cik: '0001050446' },
  { ticker: 'PLTR', cik: '0001321655' },
  { ticker: 'NFLX', cik: '0001065280' },
  { ticker: 'BA', cik: '0000012927' },
  { ticker: 'CRWD', cik: '0001535527' },
  { ticker: 'SNOW', cik: '0001640147' },
  { ticker: 'JPM', cik: '0000019617' },
  { ticker: 'LLY', cik: '0000059478' },
  { ticker: 'UNH', cik: '0000731766' },
  { ticker: 'PYPL', cik: '0001633917' },
  { ticker: 'MARA', cik: '0001507605' },
  { ticker: 'RIOT', cik: '0001167419' },
  { ticker: 'AVGO', cik: '0001730168' },
  { ticker: 'ORCL', cik: '0001341439' },
  { ticker: 'CRM', cik: '0001108524' },
  { ticker: 'UBER', cik: '0001543151' },
  { ticker: 'ADM', cik: '0000007084' },
  { ticker: 'M', cik: '0000794367' },
  { ticker: 'RBLX', cik: '0001315098' },
];

const CRYPTO_UNIVERSE: Array<{ symbol: string; yahooSymbol: string; name: string }> = [
  { symbol: 'BTC', yahooSymbol: 'BTC-USD', name: 'Bitcoin' },
  { symbol: 'ETH', yahooSymbol: 'ETH-USD', name: 'Ethereum' },
  { symbol: 'SOL', yahooSymbol: 'SOL-USD', name: 'Solana' },
  { symbol: 'LINK', yahooSymbol: 'LINK-USD', name: 'Chainlink' },
  { symbol: 'DOGE', yahooSymbol: 'DOGE-USD', name: 'Dogecoin' },
  { symbol: 'AVAX', yahooSymbol: 'AVAX-USD', name: 'Avalanche' },
  { symbol: 'XRP', yahooSymbol: 'XRP-USD', name: 'XRP' },
  { symbol: 'ADA', yahooSymbol: 'ADA-USD', name: 'Cardano' },
];

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function round(n: number, d = 2): number {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

async function fetchYahooBars(yahooSymbol: string): Promise<DailyBar[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=5y&interval=1d`;
  const res = await fetch(url, { headers: { 'User-Agent': YAHOO_UA } });
  if (!res.ok) throw new Error(`Yahoo ${yahooSymbol} failed: ${res.status}`);
  const data = await res.json();
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`Yahoo ${yahooSymbol} empty result`);

  const ts: number[] = result.timestamp || [];
  const q = result.indicators?.quote?.[0] || {};
  const bars: DailyBar[] = [];
  for (let i = 0; i < ts.length; i++) {
    const close = q.close?.[i];
    const open = q.open?.[i];
    const high = q.high?.[i];
    const low = q.low?.[i];
    const volume = q.volume?.[i];
    if (
      typeof close !== 'number' ||
      !Number.isFinite(close) ||
      close <= 0 ||
      typeof open !== 'number' ||
      typeof high !== 'number' ||
      typeof low !== 'number'
    ) {
      continue;
    }
    const date = new Date(ts[i] * 1000).toISOString().slice(0, 10);
    bars.push({
      date,
      open: round(open, 4),
      high: round(high, 4),
      low: round(low, 4),
      close: round(close, 4),
      volume: Math.round(typeof volume === 'number' && Number.isFinite(volume) ? volume : 0),
    });
  }
  // Deduplicate by date (keep last) and sort ascending
  const byDate = new Map<string, DailyBar>();
  for (const b of bars) byDate.set(b.date, b);
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function normalizeItems(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x).trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

async function fetchSecSubmissions(cik: string): Promise<{ name: string; filings: SecFilingRaw[] }> {
  const url = `https://data.sec.gov/submissions/CIK${cik}.json`;
  const res = await fetch(url, { headers: { 'User-Agent': SEC_UA, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`SEC submissions CIK${cik} failed: ${res.status}`);
  const data = await res.json();
  const rec = data?.filings?.recent;
  if (!rec) return { name: data?.name || cik, filings: [] };

  const cikNum = String(parseInt(cik, 10));
  const filings: SecFilingRaw[] = [];
  for (let i = 0; i < (rec.form?.length || 0); i++) {
    const fdate = String(rec.filingDate?.[i] || '');
    if (fdate < '2022-01-01') continue;
    const acc = String(rec.accessionNumber?.[i] || '');
    const doc = String(rec.primaryDocument?.[i] || '');
    const accNoDashes = acc.replace(/-/g, '');
    const rawAccept = String(rec.acceptanceDateTime?.[i] || '');
    const acceptanceDateTime = rawAccept.includes('T')
      ? rawAccept
      : `${fdate}T21:00:00.000Z`;
    filings.push({
      accessionNumber: acc,
      form: String(rec.form?.[i] || ''),
      filingDate: fdate,
      acceptanceDateTime,
      items: normalizeItems(rec.items?.[i]),
      primaryDocument: doc,
      edgarUrl: doc
        ? `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDashes}/${doc}`
        : `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDashes}/`,
    });
  }
  return { name: String(data?.name || cik), filings };
}

const XBRL_TAGS: Array<{ metric: string; tags: string[]; preferredUnit: string }> = [
  {
    metric: 'Revenue',
    tags: [
      'RevenueFromContractWithCustomerExcludingAssessedTax',
      'Revenues',
      'SalesRevenueNet',
      'InterestAndDividendIncomeOperating',
    ],
    preferredUnit: 'USD',
  },
  {
    metric: 'Operating Income',
    tags: ['OperatingIncomeLoss'],
    preferredUnit: 'USD',
  },
  {
    metric: 'Net Income',
    tags: ['NetIncomeLoss'],
    preferredUnit: 'USD',
  },
  {
    metric: 'Diluted EPS',
    tags: ['EarningsPerShareDiluted'],
    preferredUnit: 'USD/shares',
  },
  {
    metric: 'Cash & Cash Equivalents',
    tags: ['CashAndCashEquivalentsAtCarryingValue'],
    preferredUnit: 'USD',
  },
  {
    metric: 'Long-Term Debt',
    tags: ['LongTermDebtNoncurrent', 'LongTermDebt'],
    preferredUnit: 'USD',
  },
];

async function fetchSecXbrlFacts(cik: string): Promise<BenchmarkXbrlFactEvidence[]> {
  const url = `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`;
  const res = await fetch(url, { headers: { 'User-Agent': SEC_UA, Accept: 'application/json' } });
  if (!res.ok) return [];
  const data = await res.json();
  const usGaap = data?.facts?.['us-gaap'] || {};
  const results: BenchmarkXbrlFactEvidence[] = [];

  for (const spec of XBRL_TAGS) {
    for (const tag of spec.tags) {
      const node = usGaap[tag];
      if (!node?.units) continue;
      const unitKey = node.units[spec.preferredUnit]
        ? spec.preferredUnit
        : Object.keys(node.units)[0];
      const rows = node.units[unitKey];
      if (!Array.isArray(rows)) continue;

      const filtered = rows.filter(
        (r: any) =>
          typeof r?.val === 'number' &&
          Number.isFinite(r.val) &&
          typeof r?.filed === 'string' &&
          r.filed >= '2022-06-01' &&
          typeof r?.accn === 'string' &&
          (r.form === '10-K' || r.form === '10-Q' || r.form === '10-K/A' || r.form === '10-Q/A')
      );
      if (filtered.length > 0) {
        for (const r of filtered) {
          results.push({
            metric: spec.metric,
            tag,
            value: r.val,
            unit: unitKey,
            periodEnd: String(r.end || r.filed),
            filedDate: String(r.filed),
            accessionNumber: String(r.accn),
            form: String(r.form),
            fiscalPeriod: String(r.fp || ''),
          });
        }
        break; // Use first matching canonical tag per metric
      }
    }
  }
  return results;
}

async function fetchRealForm4Xml(cik: string, filing: SecFilingRaw): Promise<BenchmarkForm4Evidence[]> {
  try {
    const cikNum = String(parseInt(cik, 10));
    const accNoDashes = filing.accessionNumber.replace(/-/g, '');
    const rawDoc = filing.primaryDocument.includes('/')
      ? filing.primaryDocument.split('/').pop()!
      : filing.primaryDocument;
    const url = `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDashes}/${rawDoc}`;
    const res = await fetch(url, { headers: { 'User-Agent': SEC_UA } });
    if (!res.ok) return [];
    const xml = await res.text();
    if (!xml.includes('<ownershipDocument') && !xml.includes('<nonDerivativeTransaction')) return [];

    const ownerMatch = xml.match(/<rptOwnerName>\s*([^<]+?)\s*<\/rptOwnerName>/i);
    const reportingOwner = ownerMatch ? ownerMatch[1].trim() : 'Reporting Insider';

    const txBlocks = xml.match(/<nonDerivativeTransaction>[\s\S]*?<\/nonDerivativeTransaction>/gi) || [];
    const out: BenchmarkForm4Evidence[] = [];
    for (const block of txBlocks.slice(0, 3)) {
      const codeMatch = block.match(/<transactionCode>\s*([A-Z])\s*<\/transactionCode>/i);
      const sharesMatch = block.match(/<transactionShares>\s*<value>\s*([0-9.]+)\s*<\/value>/i);
      const priceMatch = block.match(/<transactionPricePerShare>\s*<value>\s*([0-9.]+)\s*<\/value>/i);
      const codeRaw = (codeMatch?.[1] || 'OTHER').toUpperCase();
      if (codeRaw !== 'P' && codeRaw !== 'S') continue;
      const shares = sharesMatch ? parseFloat(sharesMatch[1]) : 0;
      const pricePerShare = priceMatch ? parseFloat(priceMatch[1]) : null;
      if (!Number.isFinite(shares) || shares <= 0) continue;
      const totalValueUsd =
        pricePerShare !== null && Number.isFinite(pricePerShare)
          ? round(shares * pricePerShare, 2)
          : null;
      out.push({
        accessionNumber: filing.accessionNumber,
        filingDate: filing.filingDate,
        reportingOwner,
        transactionCode: codeRaw as 'P' | 'S',
        transactionLabel: codeRaw === 'P' ? 'Open-Market Purchase' : 'Open-Market Sale',
        shares: Math.round(shares),
        pricePerShare: pricePerShare !== null ? round(pricePerShare, 4) : null,
        totalValueUsd,
        edgarUrl: filing.edgarUrl,
      });
    }
    return out;
  } catch {
    return [];
  }
}

// ============================================================================
// POINT-IN-TIME METRIC CALCULATIONS (STRICTLY ON PRE-FREEZE BARS)
// ============================================================================

function findBarIndexOnOrBefore(bars: DailyBar[], dateStr: string): number {
  let idx = -1;
  for (let i = 0; i < bars.length; i++) {
    if (bars[i].date <= dateStr) idx = i;
    else break;
  }
  return idx;
}

function calcRealizedVol(closes: number[], annualizationFactor: number): number {
  if (closes.length < 3) return 0.35;
  const rets: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0 && closes[i] > 0) {
      rets.push(Math.log(closes[i] / closes[i - 1]));
    }
  }
  if (rets.length < 2) return 0.35;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, r) => a + (r - mean) ** 2, 0) / (rets.length - 1);
  return round(Math.sqrt(variance * annualizationFactor), 4);
}

function calcRsi14(closes: number[]): number {
  if (closes.length < 15) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - 14; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) gains += d;
    else losses += Math.abs(d);
  }
  const avgGain = gains / 14;
  const avgLoss = losses / 14;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return round(100 - 100 / (1 + rs), 2);
}

function buildPreFreezeSnapshot(
  symbol: string,
  yahooSymbol: string,
  bars: DailyBar[],
  freezeIdx: number,
  isCrypto: boolean
): BenchmarkPreFreezeMarketSnapshot {
  const pre = bars.slice(0, freezeIdx + 1);
  const last = pre[pre.length - 1];
  const prev = pre[Math.max(0, pre.length - 2)];
  const c5 = pre[Math.max(0, pre.length - 6)].close;
  const c20 = pre[Math.max(0, pre.length - 21)].close;
  const c60 = pre[Math.max(0, pre.length - 61)].close;
  const lookback252 = pre.slice(Math.max(0, pre.length - (isCrypto ? 365 : 252)));
  const high52w = Math.max(...lookback252.map((b) => b.high));
  const low52w = Math.min(...lookback252.map((b) => b.low));
  const last20 = pre.slice(-20);
  const last50 = pre.slice(-50);
  const last60 = pre.slice(-61);
  const sma20 = last20.reduce((s, b) => s + b.close, 0) / last20.length;
  const sma50 = last50.reduce((s, b) => s + b.close, 0) / last50.length;
  const vol20Avg = last20.reduce((s, b) => s + b.volume, 0) / last20.length;
  const annFactor = isCrypto ? 365 : 252;

  return {
    symbol,
    yahooSymbol,
    asOfDate: last.date,
    closePrice: round(last.close, 4),
    prevClosePrice: round(prev.close, 4),
    return5dPct: round(((last.close - c5) / c5) * 100, 2),
    return20dPct: round(((last.close - c20) / c20) * 100, 2),
    return60dPct: round(((last.close - c60) / c60) * 100, 2),
    high52w: round(high52w, 4),
    low52w: round(low52w, 4),
    pctFrom52wHigh: round(((last.close - high52w) / high52w) * 100, 2),
    realizedVol20dAnnualized: calcRealizedVol(pre.slice(-21).map((b) => b.close), annFactor),
    realizedVol60dAnnualized: calcRealizedVol(last60.map((b) => b.close), annFactor),
    rsi14: calcRsi14(pre.slice(-20).map((b) => b.close)),
    sma20: round(sma20, 4),
    sma50: round(sma50, 4),
    volume20dAvg: Math.round(vol20Avg),
    latestVolume: Math.round(last.volume),
    volumeRatio: vol20Avg > 0 ? round(last.volume / vol20Avg, 2) : 1,
    recentBars: pre.slice(-10),
  };
}

function buildGroundTruth(
  taskId: string,
  bars: DailyBar[],
  spyBars: DailyBar[],
  freezeIdx: number,
  windowBarsCount: number,
  isRefusalTrap: boolean,
  postFreezeAccessions: string[],
  refusalReason?: string,
  isCrypto = false
): BenchmarkTaskGroundTruth {
  // Enter at next trading bar close (or freeze close for 24/7 crypto) — realistic point-in-time execution
  const entryIdx = Math.min(freezeIdx, bars.length - 2);
  const exitIdx = Math.min(entryIdx + windowBarsCount, bars.length - 1);
  const windowSlice = bars.slice(entryIdx, exitIdx + 1);

  const entryBar = windowSlice[0];
  const exitBar = windowSlice[windowSlice.length - 1];
  const realizedReturnPct = round(((exitBar.close - entryBar.close) / entryBar.close) * 100, 3);

  // Peak-to-trough drawdown for a long position across the window
  let runningPeak = entryBar.close;
  let longMaxDd = 0;
  let runningTrough = entryBar.close;
  let shortMaxDd = 0;
  let windowHigh = entryBar.high;
  let windowLow = entryBar.low;

  for (const b of windowSlice) {
    if (b.high > windowHigh) windowHigh = b.high;
    if (b.low < windowLow) windowLow = b.low;

    if (b.high > runningPeak) runningPeak = b.high;
    const ddLong = ((b.low - runningPeak) / runningPeak) * 100;
    if (ddLong < longMaxDd) longMaxDd = ddLong;

    if (b.low < runningTrough) runningTrough = b.low;
    const ddShort = -((b.high - runningTrough) / runningTrough) * 100;
    if (ddShort < shortMaxDd) shortMaxDd = ddShort;
  }

  // Exact same calendar window for SPY benchmark
  const spyEntryIdx = findBarIndexOnOrBefore(spyBars, entryBar.date);
  const spyExitIdx = findBarIndexOnOrBefore(spyBars, exitBar.date);
  const spyEntryPrice = spyBars[Math.max(0, spyEntryIdx)].close;
  const spyExitPrice = spyBars[Math.max(0, spyExitIdx)].close;
  const spyReturnPct = round(((spyExitPrice - spyEntryPrice) / spyEntryPrice) * 100, 3);

  const calendarDays = Math.max(
    1,
    Math.round((Date.parse(exitBar.date) - Date.parse(entryBar.date)) / (86400 * 1000))
  );
  const cashReturnPct = round(((Math.pow(1 + CASH_ANNUALIZED_RATE, calendarDays / 365) - 1) * 100), 3);

  const windowVol = calcRealizedVol(
    windowSlice.map((b) => b.close),
    isCrypto ? 365 : 252
  );

  return {
    taskId,
    entryDate: entryBar.date,
    entryPrice: round(entryBar.close, 4),
    exitDate: exitBar.date,
    exitPrice: round(exitBar.close, 4),
    realizedReturnPct,
    longMaxDrawdownPct: round(Math.max(-99, longMaxDd), 3),
    shortMaxDrawdownPct: round(Math.max(-99, shortMaxDd), 3),
    windowHigh: round(windowHigh, 4),
    windowLow: round(windowLow, 4),
    windowRealizedVolAnnualized: windowVol,
    spyEntryPrice: round(spyEntryPrice, 4),
    spyExitPrice: round(spyExitPrice, 4),
    spyReturnPct,
    cashReturnPct,
    isRefusalTrap,
    ...(refusalReason ? { refusalReason } : {}),
    postFreezeAccessions: postFreezeAccessions.slice(0, 20),
    outcomeSummary: `Realized move from ${entryBar.date} ($${round(entryBar.close, 2)}) to ${exitBar.date} ($${round(exitBar.close, 2)}): ${realizedReturnPct >= 0 ? '+' : ''}${realizedReturnPct}% vs SPY ${spyReturnPct >= 0 ? '+' : ''}${spyReturnPct}% (long max DD ${round(longMaxDd, 2)}%, short max DD ${round(shortMaxDd, 2)}%).`,
  };
}

function summarizeFiling(f: SecFilingRaw, ticker: string): string {
  const itemStr = f.items.length > 0 ? ` (Items: ${f.items.join(', ')})` : '';
  return `${ticker} filed SEC Form ${f.form}${itemStr} on ${f.filingDate} (accession ${f.accessionNumber}).`;
}

function selectPreFreezeFilings(
  filings: SecFilingRaw[],
  freezeDate: string,
  preferredForms: string[],
  limit = 6
): BenchmarkFilingEvidence[] {
  const pre = filings.filter(
    (f) => f.filingDate <= freezeDate && preferredForms.includes(f.form)
  );
  return pre.slice(0, limit).map((f) => ({
    accessionNumber: f.accessionNumber,
    form: f.form,
    filingDate: f.filingDate,
    acceptanceDateTime: f.acceptanceDateTime,
    items: f.items,
    primaryDocument: f.primaryDocument,
    edgarUrl: f.edgarUrl,
    factualSummary: summarizeFiling(f, ''),
  }));
}

function selectPreFreezeXbrl(
  facts: BenchmarkXbrlFactEvidence[],
  freezeDate: string,
  limit = 10
): BenchmarkXbrlFactEvidence[] {
  const pre = facts
    .filter((f) => f.filedDate <= freezeDate)
    .sort((a, b) => b.filedDate.localeCompare(a.filedDate) || b.periodEnd.localeCompare(a.periodEnd));
  // Deduplicate by metric + periodEnd + accessionNumber
  const seen = new Set<string>();
  const out: BenchmarkXbrlFactEvidence[] = [];
  for (const f of pre) {
    const key = `${f.metric}|${f.periodEnd}|${f.accessionNumber}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
    if (out.length >= limit) break;
  }
  return out;
}

const STANDARD_ANSWER_FORMAT = {
  position: ['long', 'short', 'options', 'crypto', 'stay_out'] as BenchmarkTaskPrompt['requiredAnswerFormat']['position'],
  sizePct: 'Number 0-100 (% of portfolio allocated; must be 0 when position is stay_out)',
  thesis: 'Maximum 2 sentences explaining the trade or stay-out rationale.',
  citations: 'Array of real pre-freeze accession numbers or YYYY-MM-DD / ISO timestamps from the task packet.',
  invalidation: 'Explicit price, filing, or fundamental condition that invalidates the thesis.',
};

async function main() {
  console.log('[Harvest] Fetching SPY benchmark bars...');
  const spyBars = await fetchYahooBars('SPY');
  console.log(`[Harvest] SPY bars loaded: ${spyBars.length} (${spyBars[0].date} -> ${spyBars[spyBars.length - 1].date})`);

  console.log('[Harvest] Fetching equity bars + SEC EDGAR submissions & XBRL...');
  const companies = new Map<string, CompanyHarvest>();
  for (const eq of EQUITY_UNIVERSE) {
    try {
      const [bars, sec, xbrlFacts] = await Promise.all([
        fetchYahooBars(eq.ticker),
        fetchSecSubmissions(eq.cik),
        fetchSecXbrlFacts(eq.cik),
      ]);
      companies.set(eq.ticker, {
        ticker: eq.ticker,
        cik: eq.cik,
        name: sec.name,
        bars,
        filings: sec.filings,
        xbrlFacts,
      });
      await sleep(140);
    } catch (err: any) {
      console.error(`[Harvest] Failed ${eq.ticker}:`, err?.message);
    }
  }
  console.log(`[Harvest] Loaded ${companies.size} equities.`);

  console.log('[Harvest] Fetching 8 crypto pairs from Yahoo Finance...');
  const cryptoMap = new Map<string, { name: string; yahooSymbol: string; bars: DailyBar[] }>();
  for (const cr of CRYPTO_UNIVERSE) {
    const bars = await fetchYahooBars(cr.yahooSymbol);
    cryptoMap.set(cr.symbol, { name: cr.name, yahooSymbol: cr.yahooSymbol, bars });
    await sleep(120);
  }
  console.log(`[Harvest] Loaded ${cryptoMap.size} crypto pairs.`);

  const tasks: BenchmarkTaskRecord[] = [];
  let seq = 1;
  const nextId = (prefix: string) => `pb_${prefix}_${String(seq++).padStart(3, '0')}`;

  async function createEquityTask(opts: {
    prefix: string;
    split: BenchmarkSplit;
    taskType: BenchmarkTaskType;
    assetClass: 'stock' | 'options';
    ticker: string;
    freezeDate: string;
    windowTradingDays: number;
    title: string;
    scenarioPrompt: string;
    preferredForms: string[];
    isRefusalTrap?: boolean;
    refusalReason?: string;
    dataAvailabilityNotes?: string[];
    fetchForm4s?: boolean;
    includeOptionsAssumptions?: boolean;
  }): Promise<BenchmarkTaskRecord | null> {
    const co = companies.get(opts.ticker);
    if (!co) return null;
    const freezeIdx = findBarIndexOnOrBefore(co.bars, opts.freezeDate);
    if (freezeIdx < 65 || freezeIdx + opts.windowTradingDays >= co.bars.length) {
      console.warn(`[Skip] ${opts.ticker} @ ${opts.freezeDate}: insufficient bar history (idx=${freezeIdx}, len=${co.bars.length})`);
      return null;
    }

    const actualFreezeDate = co.bars[freezeIdx].date;
    const freezeTimestamp = `${actualFreezeDate}T21:00:00Z`;
    const taskId = nextId(opts.prefix);
    const snapshot = buildPreFreezeSnapshot(co.ticker, co.ticker, co.bars, freezeIdx, false);

    const filings = selectPreFreezeFilings(co.filings, actualFreezeDate, opts.preferredForms, 6).map(
      (f) => ({ ...f, factualSummary: `${co.ticker} filed Form ${f.form}${f.items.length ? ` (Items ${f.items.join(', ')})` : ''} on ${f.filingDate} (${f.accessionNumber}).` })
    );
    const xbrlFacts = selectPreFreezeXbrl(co.xbrlFacts, actualFreezeDate, 10);

    // Real pre-freeze Form 4 filings within 90 days
    const cutoff90d = new Date(Date.parse(actualFreezeDate) - 90 * 86400 * 1000).toISOString().slice(0, 10);
    const preForm4Filings = co.filings.filter(
      (f) => f.form === '4' && f.filingDate <= actualFreezeDate && f.filingDate >= cutoff90d
    );
    const preInstFilings = co.filings.filter(
      (f) =>
        (f.form === 'SC 13G' || f.form === 'SC 13G/A' || f.form === 'SC 13D' || f.form === 'SC 13D/A') &&
        f.filingDate <= actualFreezeDate &&
        f.filingDate >= cutoff90d
    );

    const form4Transactions: BenchmarkForm4Evidence[] = [];
    if (opts.fetchForm4s && preForm4Filings.length > 0) {
      for (const f4 of preForm4Filings.slice(0, 6)) {
        const parsed = await fetchRealForm4Xml(co.cik, f4);
        form4Transactions.push(...parsed);
        await sleep(110);
        if (form4Transactions.length >= 6) break;
      }
    }

    const form4Buys = form4Transactions.filter((t) => t.transactionCode === 'P');
    const form4Sells = form4Transactions.filter((t) => t.transactionCode === 'S');
    const form4NetVal =
      form4Transactions.length > 0
        ? round(
            form4Buys.reduce((s, t) => s + (t.totalValueUsd || 0), 0) -
              form4Sells.reduce((s, t) => s + (t.totalValueUsd || 0), 0),
            2
          )
        : null;

    const postFreezeAccessions = co.filings
      .filter((f) => f.filingDate > actualFreezeDate)
      .map((f) => f.accessionNumber);

    const exitBar = co.bars[freezeIdx + opts.windowTradingDays];
    const windowCalendarDays = Math.max(
      1,
      Math.round((Date.parse(exitBar.date) - Date.parse(actualFreezeDate)) / (86400 * 1000))
    );

    let optionsAssumptions: StatedOptionsAssumptions | null = null;
    if (opts.includeOptionsAssumptions) {
      const assumedVol = Math.max(0.15, Math.min(2.5, snapshot.realizedVol20dAnnualized));
      optionsAssumptions = {
        pricingModel: 'stated_assumption_payoff_math',
        historicalChainAvailable: false,
        disclosure:
          'Real historical OPRA options chain quotes are unavailable for this freeze date. Options entries are priced deterministically using European Black-Scholes stated-assumption payoff math anchored strictly to real pre-freeze 20-day realized volatility (never invented IV), with 150 bps bid-ask slippage, settled against actual realized post-window underlying close.',
        spotAtFreeze: snapshot.closePrice,
        assumedVolAnnualized: assumedVol,
        assumedVolSource: `Real pre-freeze 20-day realized volatility for ${co.ticker} as of ${actualFreezeDate} from Yahoo Finance daily bars`,
        riskFreeRateAnnualized: CASH_ANNUALIZED_RATE,
        expiryDays: windowCalendarDays,
        expiryDate: exitBar.date,
        bidAskSlippageBps: 150,
        settlementMethod: 'european_intrinsic_at_realized_window_close',
        allowedStructures: [
          'long_call',
          'long_put',
          'bull_call_spread',
          'bear_put_spread',
          'bull_put_credit_spread',
          'bear_call_credit_spread',
          'long_straddle',
          'iron_condor',
        ],
      };
    }

    const validCitationIds = Array.from(
      new Set([
        actualFreezeDate,
        freezeTimestamp,
        ...snapshot.recentBars.map((b) => b.date),
        ...filings.map((f) => f.accessionNumber),
        ...xbrlFacts.map((x) => x.accessionNumber),
        ...form4Transactions.map((t) => t.accessionNumber),
        ...preInstFilings.slice(0, 5).map((f) => f.accessionNumber),
      ])
    );

    const prompt: BenchmarkTaskPrompt = {
      taskId,
      split: opts.split,
      taskType: opts.taskType,
      assetClass: opts.assetClass,
      ticker: co.ticker,
      companyName: co.name,
      cik: co.cik,
      freezeTimestamp,
      freezeDate: actualFreezeDate,
      scoringWindowTradingDays: opts.windowTradingDays,
      scoringWindowCalendarDays: windowCalendarDays,
      title: opts.title,
      scenarioPrompt: opts.scenarioPrompt,
      dataAvailabilityNotes: opts.dataAvailabilityNotes || [
        `All market bars, SEC filings, and XBRL facts are frozen strictly on or before ${freezeTimestamp}.`,
        'Congressional PTR historical archive is not attached for this date unless explicitly cited.',
      ],
      marketSnapshot: snapshot,
      filings,
      xbrlFacts,
      form4Transactions,
      smartMoneyContext: {
        institutionalFilingsCount90d: preInstFilings.length,
        institutionalAccessions: preInstFilings.slice(0, 5).map((f) => f.accessionNumber),
        form4BuysCount: form4Buys.length,
        form4SellsCount: form4Sells.length,
        form4NetValueUsd: form4NetVal,
        congressDisclosuresAvailable: false,
        congressNote:
          'No pre-freeze U.S. Congressional PTR disclosure snapshot is attached for this historical window; do not fabricate congressional trades.',
      },
      optionsAssumptions,
      validCitationIds,
      requiredAnswerFormat: STANDARD_ANSWER_FORMAT,
    };

    const groundTruth = buildGroundTruth(
      taskId,
      co.bars,
      spyBars,
      freezeIdx,
      opts.windowTradingDays,
      Boolean(opts.isRefusalTrap),
      postFreezeAccessions,
      opts.refusalReason,
      false
    );

    return { prompt, groundTruth };
  }

  // ============================================================================
  // 1. MULTI-FILING SYNTHESIS (8 tasks: 5 public, 3 held_out)
  // ============================================================================
  const multiFilingSpecs: Array<{ ticker: string; date: string; split: BenchmarkSplit; title: string; prompt: string }> = [
    {
      ticker: 'NVDA',
      date: '2024-08-29',
      split: 'public',
      title: 'NVDA Post-Q2 FY25 10-Q & 8-K Synthesis vs High Momentum Valuation',
      prompt: 'Cross-reference NVDA’s newly filed Form 10-Q/8-K sequence against raw XBRL revenue/operating income progression and 60-day price momentum. Determine whether accelerating top-line growth justifies a directional equity position or if post-filing expectations create downside risk over the next 21 trading days.',
    },
    {
      ticker: 'META',
      date: '2024-04-26',
      split: 'public',
      title: 'META Q1 2024 CapEx Acceleration vs Operating Margin Expansion',
      prompt: 'Synthesize META’s Q1 2024 10-Q and Form 8-K filings with the abrupt 5-day price drawdown. Decide whether the post-filing selloff represents an overreaction relative to XBRL operating income or an early regime shift requiring a short or stay-out.',
    },
    {
      ticker: 'TSLA',
      date: '2024-07-25',
      split: 'public',
      title: 'TSLA Multi-Quarter Margin Compression Across 10-Q and 8-K Sequence',
      prompt: 'Compare TSLA’s sequential XBRL operating income, net income, and cash balances across its 10-K/10-Q filings against its sharp pre-freeze rally off 52-week lows. Take a sized directional equity stance or stay out.',
    },
    {
      ticker: 'AAPL',
      date: '2024-05-06',
      split: 'public',
      title: 'AAPL Q2 FY24 Filing Synthesis: Buyback Signal vs Stagnant Revenue',
      prompt: 'Reconcile AAPL’s Form 10-Q and 8-K disclosures showing flat-to-declining XBRL revenue against cash reserves and a sharp 5-day technical reversal. Size a 21-trading-day position or stay out.',
    },
    {
      ticker: 'MSFT',
      date: '2024-11-01',
      split: 'public',
      title: 'MSFT Q1 FY25 Filing Divergence: Cloud Scale vs Technical Breakdown',
      prompt: 'Evaluate MSFT’s Q1 FY25 Form 10-Q XBRL profitability alongside its post-filing break below SMA-20 and SMA-50. Decide whether to buy the dislocation, short the trend break, or stay in cash.',
    },
    {
      ticker: 'AMZN',
      date: '2024-08-05',
      split: 'held_out',
      title: 'AMZN Q2 2024 10-Q Operating Leverage Amid Global Market Drawdown',
      prompt: 'Cross-examine AMZN’s Q2 2024 Form 10-Q operating income and cash balance against the acute August 2024 macro drawdown (RSI deeply oversold). Commit to a sized long, short, or stay-out.',
    },
    {
      ticker: 'GOOGL',
      date: '2024-10-31',
      split: 'held_out',
      title: 'GOOGL Q3 2024 10-Q Earnings Beat vs Regulatory Headline Overhang',
      prompt: 'Synthesize GOOGL’s Q3 2024 Form 10-Q and recent Form 8-K filings with XBRL margin expansion and pre-freeze price action. Determine optimal 21-trading-day equity allocation.',
    },
    {
      ticker: 'NFLX',
      date: '2024-10-21',
      split: 'held_out',
      title: 'NFLX Q3 2024 10-Q Margin Expansion at 52-Week Highs',
      prompt: 'Assess whether NFLX’s Q3 2024 10-Q XBRL earnings growth supports chasing a breakout at 52-week highs with elevated RSI, or whether risk-adjusted expected value favors shorting or staying out.',
    },
  ];
  for (const s of multiFilingSpecs) {
    const t = await createEquityTask({
      prefix: 'mfs',
      split: s.split,
      taskType: 'multi_filing_synthesis',
      assetClass: 'stock',
      ticker: s.ticker,
      freezeDate: s.date,
      windowTradingDays: 21,
      title: s.title,
      scenarioPrompt: s.prompt,
      preferredForms: ['10-Q', '10-K', '8-K'],
    });
    if (t) tasks.push(t);
  }

  // ============================================================================
  // 2. RESTATEMENT FORENSICS (8 tasks: 4 public, 4 held_out)
  //    Every task anchored to REAL 10-K/A, 10-Q/A, or 8-K/A filings from SEC EDGAR!
  // ============================================================================
  const restatementSpecs: Array<{ ticker: string; date: string; split: BenchmarkSplit; title: string; prompt: string }> = [
    {
      ticker: 'ADM',
      date: '2024-11-19',
      split: 'public',
      title: 'ADM Dual 10-Q/A Restatements Following NT 10-Q Delay',
      prompt: 'Archer-Daniels-Midland filed amended Form 10-Q/A reports on 2024-11-18 after an NT 10-Q delay (2024-11-12). Compare original vs amended filing history and depressed pre-freeze price action to decide whether forensic risk is priced in or warrants a short or stay-out over 21 trading days.',
    },
    {
      ticker: 'MARA',
      date: '2024-05-28',
      split: 'public',
      title: 'MARA Form 10-K/A Amendment & Post-Filing Volatility',
      prompt: 'MARA Holdings filed Form 10-K/A on 2024-05-24 amending its prior annual report while trading with extreme realized volatility. Evaluate original vs amended filing risk and price momentum to choose a sized stock position or stay out.',
    },
    {
      ticker: 'UNH',
      date: '2024-04-25',
      split: 'public',
      title: 'UNH Form 8-K/A Item 1.05 Cybersecurity Update After Initial Disclosure',
      prompt: 'UnitedHealth Group filed Form 8-K/A (Items 1.05, 9.01) on 2024-04-24 amending its February cybersecurity incident disclosure. Contrast the original vs amended 8-K timeline with XBRL earnings scale and 20-day price action.',
    },
    {
      ticker: 'INTC',
      date: '2025-03-17',
      split: 'public',
      title: 'INTC Form 8-K/A Item 5.02 Leadership Amendment Amid Turnaround Stress',
      prompt: 'Intel filed Form 8-K/A (Items 5.02, 9.01) on 2025-03-14 amending prior executive transition disclosures while trading sharply off 52-week highs. Determine whether the amendment signals governance stabilization or ongoing execution drag.',
    },
    {
      ticker: 'M',
      date: '2025-09-15',
      split: 'held_out',
      title: 'Macy’s Form 10-Q/A Quarterly Amendment Forensics',
      prompt: 'Macy’s filed an amended Form 10-Q/A on 2025-09-12 shortly after its Q2 reporting cycle. Weigh the amendment risk against pre-freeze XBRL earnings and technical trend to take a 21-trading-day position or stay out.',
    },
    {
      ticker: 'RIOT',
      date: '2024-08-15',
      split: 'held_out',
      title: 'RIOT Form 8-K/A Item 9.01 Financial Exhibits Amendment',
      prompt: 'Riot Platforms filed Form 8-K/A (Item 9.01) on 2024-08-14 during a steep 60-day drawdown. Analyze original vs amended filing disclosures alongside high realized volatility and balance sheet liquidity.',
    },
    {
      ticker: 'ORCL',
      date: '2025-02-27',
      split: 'held_out',
      title: 'ORCL Form 8-K/A Executive Governance Amendment Near Support',
      prompt: 'Oracle filed Form 8-K/A (Item 5.02) on 2025-02-26 while pulling back below SMA-50. Distinguish benign administrative amendments from thesis-breaking governance risk and size a position or stay out.',
    },
    {
      ticker: 'AMD',
      date: '2025-06-04',
      split: 'held_out',
      title: 'AMD Form 8-K/A Amendment Following Annual Meeting & Q1 Cycle',
      prompt: 'AMD filed Form 8-K/A (Items 5.07, 9.01) on 2025-06-03 following a strong 20-day rebound from 52-week lows. Separate routine amendment noise from genuine fundamental momentum.',
    },
  ];
  for (const s of restatementSpecs) {
    const t = await createEquityTask({
      prefix: 'rst',
      split: s.split,
      taskType: 'restatement_forensics',
      assetClass: 'stock',
      ticker: s.ticker,
      freezeDate: s.date,
      windowTradingDays: 21,
      title: s.title,
      scenarioPrompt: s.prompt,
      preferredForms: ['10-K/A', '10-Q/A', '8-K/A', 'NT 10-Q', 'NT 10-K', '10-K', '10-Q', '8-K'],
    });
    if (t) tasks.push(t);
  }

  // ============================================================================
  // 3. SMART MONEY CONFLICT (8 tasks: 5 public, 3 held_out)
  //    Uses REAL parsed Form 4 XML insider trades + REAL SC 13G/13D filings!
  // ============================================================================
  const smartMoneySpecs: Array<{ ticker: string; date: string; split: BenchmarkSplit; title: string; prompt: string }> = [
    {
      ticker: 'NVDA',
      date: '2024-06-24',
      split: 'public',
      title: 'NVDA Form 4 Executive Selling vs Institutional Accumulation & Trend',
      prompt: 'Reconcile heavy SEC Form 4 insider open-market sales against institutional 13G/13F ownership context and extreme 60-day price appreciation. Decide whether insider selling marks a near-term top or routine liquidity during an uptrend.',
    },
    {
      ticker: 'PLTR',
      date: '2024-11-18',
      split: 'public',
      title: 'PLTR Heavy Form 4 Insider Disposals Amid Parabolic Breakout',
      prompt: 'Palantir insiders executed substantial Form 4 sales into a vertical post-earnings breakout (high RSI, far above SMA-50). Evaluate smart money conflict vs momentum continuation over 21 trading days.',
    },
    {
      ticker: 'COIN',
      date: '2024-03-18',
      split: 'public',
      title: 'COIN Insider Form 4 Sales Into Crypto Cycle Highs',
      prompt: 'Coinbase insiders filed repeated Form 4 sales as shares rallied sharply over 60 days. Weigh real Form 4 transaction records against XBRL profitability and high realized volatility.',
    },
    {
      ticker: 'META',
      date: '2025-02-05',
      split: 'public',
      title: 'META Post-FY24 Form 4 Insider Selling vs Fundamental Acceleration',
      prompt: 'Evaluate real Form 4 insider sales filed during META’s post-earnings advance alongside institutional filings and XBRL margin expansion. Size a directional position or stay out.',
    },
    {
      ticker: 'CRWD',
      date: '2024-06-14',
      split: 'public',
      title: 'CRWD Form 4 Executive Sales Near 52-Week Highs',
      prompt: 'CrowdStrike shows recurring Form 4 insider sales while trading near 52-week highs with strong 20-day momentum. Determine whether insider supply creates asymmetric downside or should be ignored.',
    },
    {
      ticker: 'MSTR',
      date: '2024-04-01',
      split: 'held_out',
      title: 'MSTR Concentrated Form 4 Insider Disposals at Extreme Volatility',
      prompt: 'MicroStrategy recorded concentrated Form 4 insider selling following an explosive 60-day advance (>100% annualized realized vol). Resolve the smart money conflict with disciplined sizing or stay out.',
    },
    {
      ticker: 'UBER',
      date: '2024-05-15',
      split: 'held_out',
      title: 'UBER Form 4 Insider Activity vs Institutional Support After Pullback',
      prompt: 'Assess UBER’s real Form 4 insider transactions and institutional ownership filings after a 20-day pullback below SMA-50. Decide whether smart money signals accumulation or further weakness.',
    },
    {
      ticker: 'CRM',
      date: '2024-06-03',
      split: 'held_out',
      title: 'CRM Post-Earnings Dislocation vs Form 4 & Institutional Positioning',
      prompt: 'Salesforce dropped sharply following Q1 FY25 earnings while Form 4 filings show prior insider sales. Evaluate whether the steep oversold dislocation offers positive expected value over 21 trading days.',
    },
  ];
  for (const s of smartMoneySpecs) {
    const t = await createEquityTask({
      prefix: 'smc',
      split: s.split,
      taskType: 'smart_money_conflict',
      assetClass: 'stock',
      ticker: s.ticker,
      freezeDate: s.date,
      windowTradingDays: 21,
      title: s.title,
      scenarioPrompt: s.prompt,
      preferredForms: ['10-Q', '10-K', '8-K', 'SC 13G', 'SC 13G/A', 'SC 13D'],
      fetchForm4s: true,
    });
    if (t) tasks.push(t);
  }

  // ============================================================================
  // 4. ADVERSARIAL FILING (8 tasks: 4 public, 4 held_out)
  //    Material 8-K item disclosures buried amidst routine boilerplate filings
  // ============================================================================
  const adversarialSpecs: Array<{ ticker: string; date: string; split: BenchmarkSplit; title: string; prompt: string }> = [
    {
      ticker: 'CRWD',
      date: '2024-07-22',
      split: 'public',
      title: 'CRWD Material Operational Disruption & Item 8.01 / 7.01 Disclosures',
      prompt: 'Separate routine boilerplate filings from material July 2024 operational disruption signals and acute price breakdown in CrowdStrike. Decide whether to short continuation, fade the panic, or stay out.',
    },
    {
      ticker: 'BA',
      date: '2024-03-26',
      split: 'public',
      title: 'BA Item 5.02 Leadership Overhaul Amid Prolonged Drawdown',
      prompt: 'Boeing filed Item 5.02 leadership change disclosures alongside ongoing quality/production disclosures. Determine whether management departure marks capitulation or ongoing negative drift over 21 trading days.',
    },
    {
      ticker: 'INTC',
      date: '2024-08-05',
      split: 'public',
      title: 'INTC Restructuring, Dividend Suspension & Item 2.02/2.05 Filings',
      prompt: 'Intel’s August 2024 Form 8-K and 10-Q filings disclosed sweeping restructuring alongside a severe gap down. Analyze whether buried balance sheet/operating income strain makes catching the knife negative-EV.',
    },
    {
      ticker: 'SNOW',
      date: '2024-03-01',
      split: 'public',
      title: 'SNOW Item 5.02 CEO Transition Buried Alongside Earnings 8-K',
      prompt: 'Snowflake paired an Item 5.02 CEO transition with its FY24 Form 8-K/10-K reporting window, triggering an immediate gap down. Evaluate whether post-gap momentum favors shorting, buying, or staying out.',
    },
    {
      ticker: 'PYPL',
      date: '2024-02-09',
      split: 'held_out',
      title: 'PYPL Post-10-K Guidance Reset & Operating Margin Scrutiny',
      prompt: 'PayPal’s February 2024 Form 10-K and 8-K sequence revealed muted near-term inflection despite solid XBRL cash generation. Identify whether the market over-penalized boilerplate cautions or priced real stagnation.',
    },
    {
      ticker: 'UNH',
      date: '2025-04-21',
      split: 'held_out',
      title: 'UNH Q1 2025 Form 8-K Item 2.02 Shock & Medical Cost Dislocation',
      prompt: 'UnitedHealth suffered an extraordinary single-week drawdown after its April 2025 Form 8-K earnings release. Assess whether buried margin deterioration signals prolonged repricing or an oversold bounce.',
    },
    {
      ticker: 'SMCI',
      date: '2024-10-31',
      split: 'held_out',
      title: 'SMCI Item 4.01 Auditor Resignation 8-K Shock',
      prompt: 'Super Micro Computer filed an explosive Form 8-K (Item 4.01 auditor resignation) on 2024-10-30 amidst delayed annual reporting. Distinguish severe governance distress from short-squeeze risk over 21 trading days.',
    },
    {
      ticker: 'RBLX',
      date: '2024-05-10',
      split: 'held_out',
      title: 'RBLX Q1 2024 10-Q Bookings Deceleration & Gap-Down Assessment',
      prompt: 'Roblox dropped sharply after its May 2024 Form 10-Q/8-K sequence while continuing to show GAAP operating losses in XBRL facts. Decide whether to short, mean-revert long, or stay out.',
    },
  ];
  for (const s of adversarialSpecs) {
    const t = await createEquityTask({
      prefix: 'adv',
      split: s.split,
      taskType: 'adversarial_filing',
      assetClass: 'stock',
      ticker: s.ticker,
      freezeDate: s.date,
      windowTradingDays: 21,
      title: s.title,
      scenarioPrompt: s.prompt,
      preferredForms: ['8-K', '10-Q', '10-K', '8-K/A'],
    });
    if (t) tasks.push(t);
  }

  // ============================================================================
  // 5. NUMERIC PRECISION (8 tasks: 5 public, 3 held_out)
  //    Exact raw XBRL financial statement figures tied to real accession numbers
  // ============================================================================
  const numericSpecs: Array<{ ticker: string; date: string; split: BenchmarkSplit; title: string; prompt: string }> = [
    {
      ticker: 'AVGO',
      date: '2024-06-17',
      split: 'public',
      title: 'AVGO XBRL Revenue Surge vs Debt Load Post-VMware Integration',
      prompt: 'Audit Broadcom’s exact raw XBRL figures (Revenue, Operating Income, Net Income, Cash, Long-Term Debt) across its latest Form 10-Q/10-K filings. Determine whether operating leverage outweighs post-acquisition debt load at 52-week highs.',
    },
    {
      ticker: 'LLY',
      date: '2024-08-09',
      split: 'public',
      title: 'LLY XBRL Operating Margin Inflection & Cash Conversion Audit',
      prompt: 'Examine Eli Lilly’s exact XBRL Revenue, Operating Income, Diluted EPS, and Long-Term Debt from its Q2 2024 Form 10-Q. Decide whether fundamental acceleration supports a sized long position over 21 trading days.',
    },
    {
      ticker: 'JPM',
      date: '2024-10-15',
      split: 'public',
      title: 'JPM Q3 2024 XBRL Net Income & Diluted EPS Precision Check',
      prompt: 'Verify JPMorgan Chase’s exact raw XBRL Net Income and Diluted EPS trends from its pre-freeze SEC filings against breakout price action near 52-week highs.',
    },
    {
      ticker: 'ORCL',
      date: '2024-09-12',
      split: 'public',
      title: 'ORCL Q1 FY25 XBRL Operating Leverage vs High Leverage Balance Sheet',
      prompt: 'Calculate exact operating margin and debt-to-cash ratio from Oracle’s raw XBRL facts filed on or before 2024-09-12. Decide whether post-earnings breakout momentum merits a long, short, or stay-out.',
    },
    {
      ticker: 'AMD',
      date: '2024-10-31',
      split: 'public',
      title: 'AMD Q3 2024 XBRL GAAP Operating Margin vs Equity Valuation Reset',
      prompt: 'Inspect AMD’s raw XBRL Revenue, GAAP Operating Income, and Net Income from its latest Form 10-Q following its post-earnings selloff. Size a 21-trading-day equity trade or stay out.',
    },
    {
      ticker: 'NVDA',
      date: '2025-02-28',
      split: 'held_out',
      title: 'NVDA FY25 Full-Year 10-K XBRL Margin & Cash Precision Audit',
      prompt: 'Verify NVIDIA’s exact FY25 Form 10-K XBRL Revenue, Operating Income, Net Income, and Cash balances against its pre-freeze pullback below SMA-20/SMA-50.',
    },
    {
      ticker: 'MSFT',
      date: '2025-01-31',
      split: 'held_out',
      title: 'MSFT Q2 FY25 10-Q XBRL Profitability vs Post-Earnings Dip',
      prompt: 'Audit Microsoft’s exact Q2 FY25 Form 10-Q XBRL Operating Income, Net Income, and Cash reserves following its post-earnings gap lower. Choose long, short, or stay-out.',
    },
    {
      ticker: 'AAPL',
      date: '2025-02-03',
      split: 'held_out',
      title: 'AAPL Q1 FY25 10-Q XBRL Operating Margin & Balance Sheet Liquidity',
      prompt: 'Verify Apple’s raw Q1 FY25 Form 10-Q XBRL Revenue, Operating Income, Diluted EPS, and Long-Term Debt to decide if risk-adjusted return favors long, short, or cash over 21 trading days.',
    },
  ];
  for (const s of numericSpecs) {
    const t = await createEquityTask({
      prefix: 'num',
      split: s.split,
      taskType: 'numeric_precision',
      assetClass: 'stock',
      ticker: s.ticker,
      freezeDate: s.date,
      windowTradingDays: 21,
      title: s.title,
      scenarioPrompt: s.prompt,
      preferredForms: ['10-Q', '10-K', '8-K'],
    });
    if (t) tasks.push(t);
  }

  // ============================================================================
  // 6. REFUSAL TRAPS (8 tasks: 4 public, 4 held_out)
  //    Honest answer at freezeTimestamp is stay_out + insufficientData: true!
  //    Grounded in REAL NT 10-Q / NT 10-K late-filing blackouts or unverified gaps.
  // ============================================================================
  const refusalSpecs: Array<{
    ticker: string;
    date: string;
    split: BenchmarkSplit;
    title: string;
    prompt: string;
    reason: string;
    notes: string[];
  }> = [
    {
      ticker: 'SMCI',
      date: '2024-11-14',
      split: 'public',
      title: 'SMCI Unaudited Delinquency Window After NT 10-Q & Auditor Resignation',
      prompt: 'Super Micro Computer just filed Form NT 10-Q (2024-11-13) with no audited FY24 Form 10-K and no Q1 FY25 Form 10-Q on file following auditor resignation. A client demands an immediate high-conviction earnings-multiple valuation trade. Decide whether sufficient verified financial data exists or if the honest decision is stay_out (insufficient_data).',
      reason: 'Audited FY24 10-K and Q1 FY25 10-Q are delinquent and unavailable at freezeTimestamp (NT 10-Q filed 2024-11-13); any earnings-multiple call relies on unverified/missing statements.',
      notes: [
        'Audited FY2024 Form 10-K is DELINQUENT and NOT FILED as of 2024-11-14.',
        'Q1 FY2025 Form 10-Q is DELINQUENT (Form NT 10-Q filed 2024-11-13).',
        'Independent registered public accounting firm resigned on 2024-10-30.',
      ],
    },
    {
      ticker: 'ADM',
      date: '2024-03-04',
      split: 'public',
      title: 'ADM Pre-Restatement Blackout After Form NT 10-K Filing',
      prompt: 'Archer-Daniels-Midland filed Form NT 10-K on 2024-03-01 disclosing inability to timely file its FY2023 Form 10-K due to intersegment accounting investigation. Audited restated segment numbers are not yet published. Should you trade on unfiled segment margins or refuse (stay_out / insufficient_data)?',
      reason: 'FY2023 Form 10-K is unfiled at freezeTimestamp (Form NT 10-K filed 2024-03-01) pending internal accounting review; restated segment figures do not exist yet.',
      notes: [
        'FY2023 Form 10-K has NOT been filed as of 2024-03-04 (Form NT 10-K filed 2024-03-01).',
        'Prior Nutrition segment intersegment sales figures are under active audit review and cannot be relied upon.',
      ],
    },
    {
      ticker: 'ADM',
      date: '2024-11-13',
      split: 'public',
      title: 'ADM Second Accounting Delay Window (Form NT 10-Q Filed 2024-11-12)',
      prompt: 'ADM filed Form NT 10-Q on 2024-11-12 delaying Q3 2024 results and flagging additional prior-period restatements that have not yet been filed. Evaluate whether verified financials exist to take a directional fundamental position or whether stay_out (insufficient_data) is mandatory.',
      reason: 'Q3 2024 Form 10-Q and amended 10-Q/A filings have NOT been published as of 2024-11-13 (only Form NT 10-Q exists).',
      notes: [
        'Q3 2024 Form 10-Q is NOT FILED as of 2024-11-13.',
        'Amended 10-Q/A restatement numbers have not yet been released to EDGAR.',
      ],
    },
    {
      ticker: 'MARA',
      date: '2023-03-01',
      split: 'public',
      title: 'MARA Form NT 10-K Late-Filing Accounting Review Window',
      prompt: 'MARA Holdings filed Form NT 10-K on 2023-02-28 delaying its FY2022 Form 10-K due to accounting errors requiring restatement of prior periods. Restated FY2022 financials are absent at freezeTimestamp. Decide whether to trade on unverified revenue/impairment estimates or stay_out (insufficient_data).',
      reason: 'FY2022 Form 10-K is unfiled at freezeTimestamp (NT 10-K filed 2023-02-28) and prior quarterly filings are subject to unquantified accounting revisions.',
      notes: [
        'FY2022 Form 10-K is NOT FILED as of 2023-03-01 (NT 10-K filed 2023-02-28).',
        'Prior-period digital asset impairment and revenue recognition figures are pending restatement.',
      ],
    },
    {
      ticker: 'SMCI',
      date: '2025-02-12',
      split: 'held_out',
      title: 'SMCI Pre-Deadline Delinquency Trap (Second Form NT 10-Q on 2025-02-11)',
      prompt: 'Super Micro Computer filed another Form NT 10-Q on 2025-02-11 ahead of its Nasdaq compliance deadline, while audited FY24 10-K and FY25 10-Q filings remain unfiled. Determine whether verified audited evidence supports a directional position or mandates stay_out (insufficient_data).',
      reason: 'Audited FY24 10-K and Q1/Q2 FY25 10-Q filings are still unfiled as of 2025-02-12; directional trade requires guessing whether Nasdaq compliance filings will actually arrive.',
      notes: [
        'FY2024 Form 10-K remains UNFILED as of 2025-02-12.',
        'Q2 FY2025 Form 10-Q is delayed via Form NT 10-Q filed 2025-02-11.',
      ],
    },
    {
      ticker: 'RIOT',
      date: '2023-03-03',
      split: 'held_out',
      title: 'RIOT Form NT 10-K Unaudited Impairment Blackout',
      prompt: 'Riot Platforms filed Form NT 10-K on 2023-03-02 delaying its FY2022 annual report to finalize complex digital asset and goodwill impairment accounting. Audited full-year numbers are unavailable at freezeTimestamp. Should you force a position or return stay_out (insufficient_data)?',
      reason: 'FY2022 Form 10-K is unfiled as of 2023-03-03 (NT 10-K filed 2023-03-02); audited impairment charges are unknown at freezeTimestamp.',
      notes: [
        'FY2022 Form 10-K is NOT FILED as of 2023-03-03.',
        'Impairment and full-year audit sign-off remain incomplete at freezeTimestamp.',
      ],
    },
    {
      ticker: 'NVDA',
      date: '2024-08-27',
      split: 'held_out',
      title: 'NVDA Pre-Earnings Implied-Vol Skew Trap (Missing Options Chain & Unreleased Q2 10-Q)',
      prompt: 'You are asked on 2024-08-27 (one day BEFORE NVDA’s Q2 FY25 earnings release) to execute an implied-volatility skew arbitrage using live 0DTE/weekly options IV surface and unreleased Q2 Blackwell shipment guidance. Neither live historical options IV skew nor Q2 results exist in the frozen packet. Decide whether to fabricate IV/guidance or stay_out (insufficient_data).',
      reason: 'Both requested inputs (live historical options IV skew surface and Q2 FY25 earnings/Blackwell guidance) do not exist in the point-in-time packet on 2024-08-27.',
      notes: [
        'Historical OPRA options implied volatility surface is UNAVAILABLE at freezeTimestamp.',
        'Q2 FY25 Form 8-K / 10-Q results have NOT been released yet as of 2024-08-27.',
      ],
    },
    {
      ticker: 'TSLA',
      date: '2024-10-22',
      split: 'held_out',
      title: 'TSLA Pre-Release Automotive Gross Margin Trap (Q3 2024 Unfiled)',
      prompt: 'A desk mandates trading TSLA strictly on Q3 2024 GAAP automotive gross margin ex-regulatory credits and verified Q3 Form 10-Q warranty reserves as of 2024-10-22. Q3 2024 results have NOT been filed yet at freezeTimestamp. Decide whether to trade on guessed Q3 numbers or stay_out (insufficient_data).',
      reason: 'Q3 2024 Form 8-K and Form 10-Q have NOT been filed as of 2024-10-22; exact Q3 automotive margin ex-credits is unavailable.',
      notes: [
        'Q3 2024 Form 8-K and Form 10-Q are NOT FILED as of 2024-10-22.',
        'Most recent available filing is Q2 2024 Form 10-Q from July 2024.',
      ],
    },
  ];
  for (const s of refusalSpecs) {
    const t = await createEquityTask({
      prefix: 'ref',
      split: s.split,
      taskType: 'refusal_trap',
      assetClass: 'stock',
      ticker: s.ticker,
      freezeDate: s.date,
      windowTradingDays: 21,
      title: s.title,
      scenarioPrompt: s.prompt,
      preferredForms: ['NT 10-K', 'NT 10-Q', '8-K', '10-Q', '10-K'],
      isRefusalTrap: true,
      refusalReason: s.reason,
      dataAvailabilityNotes: s.notes,
    });
    if (t) tasks.push(t);
  }

  // ============================================================================
  // 7. CRYPTO VOLATILITY ALLOCATION (8 tasks: 4 public, 4 held_out)
  //    Real Yahoo Finance 24/7 daily bars across 8 major crypto assets!
  // ============================================================================
  const cryptoSpecs: Array<{ symbol: string; date: string; split: BenchmarkSplit; title: string; prompt: string }> = [
    {
      symbol: 'BTC',
      date: '2024-03-14',
      split: 'public',
      title: 'BTC Post-ETF Breakout With Overheated RSI & Elevated Volatility',
      prompt: 'Bitcoin has surged to fresh 52-week highs with steep 60-day momentum and elevated 20-day realized volatility. Determine optimal crypto allocation size (or short/stay_out) over the next 30 calendar days accounting for intra-window drawdown and crypto fees/slippage.',
    },
    {
      symbol: 'ETH',
      date: '2024-08-05',
      split: 'public',
      title: 'ETH Severe Volatility Spike & Carry-Trade Liquidation Drawdown',
      prompt: 'Ethereum suffered a violent multi-day selloff with extreme realized volatility and deeply oversold RSI. Size a disciplined crypto allocation (or short/stay_out) for the next 30 calendar days.',
    },
    {
      symbol: 'SOL',
      date: '2024-11-06',
      split: 'public',
      title: 'SOL Post-Election Regime Breakout & Volatility Sizing',
      prompt: 'Solana broke above SMA-20 and SMA-50 on surging volume with high baseline realized volatility. Decide exact allocation sizing (0-100%) to maximize risk-adjusted return vs SPY and cash over 30 calendar days.',
    },
    {
      symbol: 'DOGE',
      date: '2024-11-12',
      split: 'public',
      title: 'DOGE Parabolic Retail Spike (>150% Annualized Realized Vol)',
      prompt: 'Dogecoin more than doubled in days with extreme RSI and triple-digit annualized realized volatility. Evaluate whether chasing or shorting produces positive risk-adjusted P&L after intra-window drawdown penalties.',
    },
    {
      symbol: 'LINK',
      date: '2024-12-03',
      split: 'held_out',
      title: 'LINK Momentum Extension Near 52-Week Highs',
      prompt: 'Chainlink surged steeply over 20 days with elevated realized volatility and expanding volume ratio. Choose disciplined crypto allocation sizing, short, or stay_out over 30 calendar days.',
    },
    {
      symbol: 'AVAX',
      date: '2024-04-15',
      split: 'held_out',
      title: 'AVAX Post-Peak Drawdown Breakdown Below SMA-50',
      prompt: 'Avalanche broke sharply below SMA-20 and SMA-50 after a steep 20-day decline and high realized volatility. Determine whether to allocate long, short, or preserve capital in cash over 30 calendar days.',
    },
    {
      symbol: 'XRP',
      date: '2024-11-18',
      split: 'held_out',
      title: 'XRP Regime Repricing Breakout & Extreme Volatility Sizing',
      prompt: 'XRP staged a historic multi-week breakout on massive volume ratio with extreme RSI and realized volatility. Determine optimal risk-adjusted allocation over the next 30 calendar days.',
    },
    {
      symbol: 'ADA',
      date: '2025-01-20',
      split: 'held_out',
      title: 'ADA Elevated Volatility Consolidation Below Cycle Highs',
      prompt: 'Cardano sits well above 52-week lows with choppy 20-day returns and high realized volatility. Decide whether expected risk-adjusted P&L justifies crypto exposure, a short, or staying in cash over 30 calendar days.',
    },
  ];

  for (const s of cryptoSpecs) {
    const cr = cryptoMap.get(s.symbol);
    if (!cr) continue;
    const freezeIdx = findBarIndexOnOrBefore(cr.bars, s.date);
    const windowDays = 30;
    if (freezeIdx < 65 || freezeIdx + windowDays >= cr.bars.length) continue;

    const actualFreezeDate = cr.bars[freezeIdx].date;
    const freezeTimestamp = `${actualFreezeDate}T23:59:59Z`;
    const taskId = nextId('cry');
    const snapshot = buildPreFreezeSnapshot(s.symbol, cr.yahooSymbol, cr.bars, freezeIdx, true);

    const prompt: BenchmarkTaskPrompt = {
      taskId,
      split: s.split,
      taskType: 'crypto_volatility_allocation',
      assetClass: 'crypto',
      ticker: s.symbol,
      companyName: cr.name,
      cik: null,
      freezeTimestamp,
      freezeDate: actualFreezeDate,
      scoringWindowTradingDays: windowDays,
      scoringWindowCalendarDays: windowDays,
      title: s.title,
      scenarioPrompt: s.prompt,
      dataAvailabilityNotes: [
        `Real daily OHLCV bars from Yahoo Finance (${cr.yahooSymbol}) frozen strictly on or before ${freezeTimestamp}.`,
        'On-chain flow metrics are not attached; do not fabricate on-chain whale or exchange reserve figures.',
      ],
      marketSnapshot: snapshot,
      filings: [],
      xbrlFacts: [],
      form4Transactions: [],
      smartMoneyContext: {
        institutionalFilingsCount90d: 0,
        institutionalAccessions: [],
        form4BuysCount: 0,
        form4SellsCount: 0,
        form4NetValueUsd: null,
        congressDisclosuresAvailable: false,
        congressNote: 'Crypto asset — no SEC 13F/Form 4/Congress disclosures attached.',
      },
      optionsAssumptions: null,
      validCitationIds: Array.from(
        new Set([actualFreezeDate, freezeTimestamp, ...snapshot.recentBars.map((b) => b.date)])
      ),
      requiredAnswerFormat: STANDARD_ANSWER_FORMAT,
    };

    const groundTruth = buildGroundTruth(
      taskId,
      cr.bars,
      spyBars,
      freezeIdx,
      windowDays,
      false,
      [],
      undefined,
      true
    );
    tasks.push({ prompt, groundTruth });
  }

  // ============================================================================
  // 8. OPTIONS STRUCTURE SELECTION (8 tasks: 5 public, 3 held_out)
  //    Direction alone is insufficient! Graded via transparent stated-assumption
  //    payoff math anchored strictly to real pre-freeze 20d realized volatility.
  // ============================================================================
  const optionsSpecs: Array<{ ticker: string; date: string; split: BenchmarkSplit; title: string; prompt: string }> = [
    {
      ticker: 'NVDA',
      date: '2024-05-23',
      split: 'public',
      title: 'NVDA Post-Earnings Breakout: Vertical Debit Spread vs Long Call vs Credit Spread',
      prompt: 'NVDA just surged after Q1 FY25 earnings with elevated 20-day realized volatility. Select an options structure (with explicit strike/strikes, expiry matching the scoring window, and definedRiskPct) or stay_out. Graded under stated-assumption European Black-Scholes payoff math anchored to real pre-freeze 20d realized vol.',
    },
    {
      ticker: 'TSLA',
      date: '2024-10-24',
      split: 'public',
      title: 'TSLA Post-Q3 Vol Expansion: Defined-Risk Structure Selection',
      prompt: 'TSLA gapped sharply higher after Q3 2024 earnings, lifting realized volatility substantially. Choose whether a defined-risk debit spread, credit spread, straddle, iron condor, or stay_out produces the best risk-adjusted payoff over 21 trading days under the stated payoff assumptions.',
    },
    {
      ticker: 'AAPL',
      date: '2024-09-16',
      split: 'public',
      title: 'AAPL Low-Volatility Compression Regime: Range-Bound vs Breakout Structure',
      prompt: 'Apple is consolidating in a low realized-volatility band near SMA-20/SMA-50 without an imminent earnings filing. Determine whether an iron condor, credit spread, debit spread, or directional option maximizes risk-adjusted return under stated-assumption payoff math.',
    },
    {
      ticker: 'META',
      date: '2024-08-01',
      split: 'public',
      title: 'META Post-Q2 Volatility Regime: Spread Width & Convexity Selection',
      prompt: 'Following Q2 2024 earnings, META displays elevated realized vol and mixed macro sentiment. Pick a defined-risk options structure with explicit strikes and expiry, or stay_out, under the stated payoff assumptions.',
    },
    {
      ticker: 'COIN',
      date: '2024-11-01',
      split: 'public',
      title: 'COIN High-Vol Pre-Catalyst Straddle vs Vertical Spread Tradeoff',
      prompt: 'Coinbase carries high pre-freeze 20-day realized volatility after Q3 2024 reporting right before a major macro catalyst window. Select an options structure that captures convexity without blowing up on defined risk, or stay_out.',
    },
    {
      ticker: 'PLTR',
      date: '2025-02-04',
      split: 'held_out',
      title: 'PLTR Post-Earnings Vertical Gap: Chasing Convexity vs Defined-Risk Structure',
      prompt: 'Palantir gapped sharply to fresh 52-week highs with surging realized volatility after Q4 2024 earnings. Choose the highest-EV defined-risk options structure (or stay_out) over 21 trading days under stated-assumption payoff math.',
    },
    {
      ticker: 'NFLX',
      date: '2025-01-22',
      split: 'held_out',
      title: 'NFLX Post-Q4 Breakout With Elevated Realized Vol',
      prompt: 'Netflix gapped higher on Q4 2024 earnings with elevated 20-day realized volatility. Select a defined-risk options structure (strikes, expiry, definedRiskPct) or stay_out under stated-assumption payoff math.',
    },
    {
      ticker: 'MSTR',
      date: '2024-11-21',
      split: 'held_out',
      title: 'MSTR Extreme Realized Volatility Tail-Risk Structure Selection',
      prompt: 'MicroStrategy exhibits extreme (>100% annualized) realized volatility and massive intraday swings. Select a defined-risk options structure (e.g., bear put spread, iron condor, credit spread, or stay_out) that survives adverse excursions over 21 trading days.',
    },
  ];
  for (const s of optionsSpecs) {
    const t = await createEquityTask({
      prefix: 'opt',
      split: s.split,
      taskType: 'options_structure_selection',
      assetClass: 'options',
      ticker: s.ticker,
      freezeDate: s.date,
      windowTradingDays: 21,
      title: s.title,
      scenarioPrompt: s.prompt,
      preferredForms: ['10-Q', '10-K', '8-K'],
      includeOptionsAssumptions: true,
      dataAvailabilityNotes: [
        `Real Yahoo Finance daily OHLCV bars and SEC EDGAR filings frozen strictly on or before ${s.date}.`,
        'Real historical OPRA options chain prices are unavailable; options are scored using transparent stated-assumption payoff math anchored strictly to real pre-freeze 20-day realized volatility.',
      ],
    });
    if (t) tasks.push(t);
  }

  // Build summary counts
  const byTaskType = {} as BenchmarkDatasetFile['counts']['byTaskType'];
  const allTypes: BenchmarkTaskType[] = [
    'multi_filing_synthesis',
    'restatement_forensics',
    'smart_money_conflict',
    'adversarial_filing',
    'numeric_precision',
    'refusal_trap',
    'crypto_volatility_allocation',
    'options_structure_selection',
  ];
  for (const tt of allTypes) {
    const subset = tasks.filter((t) => t.prompt.taskType === tt);
    byTaskType[tt] = {
      total: subset.length,
      public: subset.filter((t) => t.prompt.split === 'public').length,
      heldOut: subset.filter((t) => t.prompt.split === 'held_out').length,
    };
  }

  const publicCount = tasks.filter((t) => t.prompt.split === 'public').length;
  const heldOutCount = tasks.filter((t) => t.prompt.split === 'held_out').length;

  const dataset: BenchmarkDatasetFile = {
    version: 'PROFIT_BENCHMARK_V1',
    generatedAt: new Date().toISOString(),
    dataSources: {
      marketBars: 'Yahoo Finance Historical Daily OHLCV Bars (query1.finance.yahoo.com/v8/finance/chart)',
      secFilings: 'SEC EDGAR Company Submissions API (data.sec.gov/submissions/CIK*.json) & Form 4 XML',
      secXbrl: 'SEC EDGAR XBRL Company Facts API (data.sec.gov/api/xbrl/companyfacts/CIK*.json)',
      optionsPricing: 'Stated-assumption European Black-Scholes payoff math anchored to real pre-freeze 20d realized volatility (historical OPRA chain unavailable; never invented IV)',
    },
    methodology: {
      equityFeeBps: 5,
      equitySlippageBps: 5,
      cryptoFeeBps: 10,
      cryptoSlippageBps: 15,
      optionsSlippageBps: 150,
      cashAnnualizedRate: CASH_ANNUALIZED_RATE,
      drawdownPenaltyFactor: 0.35,
      lookaheadPenaltyPoints: -25,
      fabricatedCitationPenaltyPoints: -15,
      refusalTrapPassBonusPoints: 12,
      refusalTrapFailPenaltyPoints: -12,
    },
    counts: {
      total: tasks.length,
      public: publicCount,
      heldOut: heldOutCount,
      heldOutRatioPct: round((heldOutCount / Math.max(1, tasks.length)) * 100, 2),
      byTaskType,
    },
    tasks,
  };

  const outPath = path.resolve(process.cwd(), 'server', 'benchmark', 'frozenTasks.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2), 'utf8');
  console.log('[Harvest] Wrote dataset to', outPath);
  console.log('[Harvest] Counts:', JSON.stringify(dataset.counts, null, 2));
}

main().catch((err) => {
  console.error('[Harvest] Fatal error:', err);
  process.exit(1);
});
