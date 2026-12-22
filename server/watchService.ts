/**
 * Stock Bloc Agent Watch Monitoring Service ($0.05 USDC via x402)
 *
 * Allows autonomous agents to register a 30-day watch on up to 5 US tickers
 * across real public filing feeds:
 *   - 8k:       SEC EDGAR Form 8-K current reports
 *   - form4:    SEC EDGAR Form 4 insider buys/sells
 *   - 13f:      SEC EDGAR Form 13F-HR tracked institutional filings
 *   - congress: U.S. House & Senate STOCK Act periodic transaction disclosures
 *
 * Delivery:
 *   - Free polling endpoint included in the $0.05 watch fee:
 *       GET /api/v1/intelligence/watch/:id/events
 *   - Optional HTTPS webhookUrl (strictly validated against SSRF; private,
 *     loopback, link-local, metadata IPs, and non-HTTPS URLs are rejected).
 *
 * Strict integrity guarantee:
 *   - Events are sourced exclusively from real filing feeds with real timestamps.
 *   - Unavailable upstream feeds are reported honestly in `sourceStatus`.
 *   - Zero synthetic or placeholder events are ever emitted.
 */

import crypto from 'crypto';
import dns from 'dns';
import net from 'net';
import { db } from './firebaseAdmin.js';
import { lookupTickerCik } from './secTickerLookup.js';
import { fetchSignals8k } from './signals8kService.js';
import { fetchInsiderTrades } from './insiderTradesService.js';
import { fetchCongressTrades } from './congressTradesService.js';
import { SecIntelService } from '../src/services/secIntelService.js';
import { recordSourceFetchSuccess, recordSourceFetchFailure } from './dataStatusService.js';

export const WATCH_DURATION_DAYS = 30;
export const WATCH_MAX_TICKERS = 5;
export const WATCH_ALLOWED_EVENTS = ['8k', 'form4', '13f', 'congress'] as const;
export type WatchEventType = (typeof WATCH_ALLOWED_EVENTS)[number];

export interface AgentWatchRecord {
  watchId: string;
  tickers: string[];
  events: WatchEventType[];
  webhookUrl: string | null;
  payer: string;
  paymentTxHash: string | null;
  createdAt: string;
  expiresAt: string;
  durationDays: number;
  pollUrl: string;
  deliveredEventIds: string[];
  lastPolledAt: string | null;
}

export interface WatchEventItem {
  eventId: string;
  type: WatchEventType;
  ticker: string;
  timestamp: string;
  title: string;
  summary: string;
  source: string;
  sourceUrl: string | null;
  details: Record<string, unknown>;
}

export interface WatchSourceStatus {
  source: WatchEventType;
  status: 'available' | 'unavailable';
  asOf: string | null;
  note?: string;
}

export interface WatchPollResult {
  status: number;
  body: any;
}

const MAX_IN_MEMORY_WATCHES = 2000;
const watchesById = new Map<string, AgentWatchRecord>();
const watchOrder: string[] = [];
let watchDbIsolatedForTest = false;

export function clearWatchesStore(): void {
  watchesById.clear();
  watchOrder.length = 0;
  watchDbIsolatedForTest = true;
}

// ============================================================================
// STRICT SSRF / WEBHOOK URL VALIDATION
// ============================================================================

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().replace(/^\[|\]$/g, '');
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
    // Node's URL parser normalizes IPv4-mapped IPv6 (e.g. [::ffff:127.0.0.1]) to hex form (::ffff:7f00:1)
    const hexPairMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexPairMatch) {
      const hi = parseInt(hexPairMatch[1], 16);
      const lo = parseInt(hexPairMatch[2], 16);
      const dotted = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateOrReservedIpv4(dotted);
    }
    return true;
  }
  // 0:0:0:0:0:ffff:... expanded form or 64:ff9b:: NAT64 or 2002:: 6to4
  if (/^(0+:){5}ffff:/i.test(ip) || ip.startsWith('64:ff9b:') || ip.startsWith('2002:')) {
    return true;
  }
  // fc00::/7 unique local, fe80::/10 link-local, ff00::/8 multicast
  if (/^(fc|fd|fe[89ab]|ff)/i.test(ip)) return true;
  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.replace(/^\[|\]$/g, '');
  const version = net.isIP(cleaned);
  if (version === 4) return isPrivateOrReservedIpv4(cleaned);
  if (version === 6) return isPrivateOrReservedIpv6(cleaned);
  return true;
}

export function validateWebhookUrl(rawUrl: unknown): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, error: 'webhookUrl must be a non-empty HTTPS URL string.' };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > 2048) {
    return { valid: false, error: 'webhookUrl exceeds maximum length of 2048 characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'webhookUrl is not a valid URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'webhookUrl must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'webhookUrl must not include embedded credentials.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host) {
    return { valid: false, error: 'webhookUrl must include a valid hostname.' };
  }

  const blockedHosts = new Set([
    'localhost',
    'metadata.google.internal',
    'metadata.goog',
    'metadata',
    'instance-data',
  ]);
  if (
    blockedHosts.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    return { valid: false, error: 'webhookUrl cannot target localhost, internal, or metadata hosts.' };
  }

  const unbracketed = host.replace(/^\[|\]$/g, '');
  if (net.isIP(unbracketed) !== 0) {
    if (isPrivateOrReservedIp(unbracketed)) {
      return { valid: false, error: 'webhookUrl cannot target private, loopback, or link-local IP addresses.' };
    }
  } else if (!host.includes('.')) {
    return { valid: false, error: 'webhookUrl must specify a public fully-qualified domain name.' };
  }

  return { valid: true, normalized: parsed.toString() };
}

async function resolveAndVerifyPublicHost(urlStr: string): Promise<boolean> {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) !== 0) {
      return !isPrivateOrReservedIp(host);
    }
    const records = await dns.promises.lookup(host, { all: true });
    if (!records || records.length === 0) return false;
    return records.every((rec) => !isPrivateOrReservedIp(rec.address));
  } catch {
    return false;
  }
}

// ============================================================================
// WATCH CREATION & STORAGE
// ============================================================================

export function normalizeWatchEvents(rawEvents: unknown): {
  valid: boolean;
  events: WatchEventType[];
  error?: string;
} {
  if (rawEvents === undefined || rawEvents === null) {
    return { valid: true, events: [...WATCH_ALLOWED_EVENTS] };
  }
  if (!Array.isArray(rawEvents) || rawEvents.length === 0) {
    return {
      valid: false,
      events: [],
      error: `Field "events" must be a non-empty array chosen from: ${WATCH_ALLOWED_EVENTS.join(', ')}.`,
    };
  }
  const allowedSet = new Set<string>(WATCH_ALLOWED_EVENTS);
  const deduped: WatchEventType[] = [];
  for (const item of rawEvents) {
    const norm = String(item || '').trim().toLowerCase();
    if (!allowedSet.has(norm)) {
      return {
        valid: false,
        events: [],
        error: `Unsupported watch event "${item}". Allowed events: ${WATCH_ALLOWED_EVENTS.join(', ')}.`,
      };
    }
    if (!deduped.includes(norm as WatchEventType)) {
      deduped.push(norm as WatchEventType);
    }
  }
  return { valid: true, events: deduped };
}

export async function createAgentWatch(input: {
  tickers: string[];
  events?: WatchEventType[];
  webhookUrl?: string | null;
  payer?: string;
  paymentTxHash?: string | null;
}): Promise<{ status: number; body: any }> {
  const dedupedTickers = Array.from(
    new Set(
      (input.tickers || [])
        .map((t) => String(t || '').trim().toUpperCase())
        .filter(Boolean)
    )
  );

  if (dedupedTickers.length === 0 || dedupedTickers.length > WATCH_MAX_TICKERS) {
    return {
      status: 400,
      body: {
        error: 'invalid_tickers',
        message: `Provide between 1 and ${WATCH_MAX_TICKERS} valid US tickers.`,
        charged: false,
      },
    };
  }

  const eventNorm = normalizeWatchEvents(input.events);
  if (!eventNorm.valid) {
    return {
      status: 400,
      body: {
        error: 'invalid_events',
        message: eventNorm.error,
        allowedEvents: [...WATCH_ALLOWED_EVENTS],
        charged: false,
      },
    };
  }

  let normalizedWebhook: string | null = null;
  if (input.webhookUrl !== undefined && input.webhookUrl !== null && String(input.webhookUrl).trim() !== '') {
    const wh = validateWebhookUrl(input.webhookUrl);
    if (!wh.valid) {
      return {
        status: 400,
        body: {
          error: 'invalid_webhook_url',
          message: wh.error,
          charged: false,
        },
      };
    }
    normalizedWebhook = wh.normalized || null;
  }

  // Confirm tickers exist in SEC EDGAR directory (when SEC directory is reachable)
  try {
    const checks = await Promise.all(dedupedTickers.map((t) => lookupTickerCik(t)));
    const secReachable = checks.some((c) => c.secReachable);
    const unknown = dedupedTickers.filter((_, idx) => !checks[idx].cik);
    if (secReachable && unknown.length > 0) {
      return {
        status: 404,
        body: {
          error: 'unknown_ticker',
          unknownTickers: unknown,
          message: `Ticker(s) not found in U.S. SEC EDGAR directory: ${unknown.join(', ')}.`,
          charged: false,
        },
      };
    }
  } catch {
    // Proceed if SEC directory check transiently fails
  }

  const now = new Date();
  const expires = new Date(now.getTime() + WATCH_DURATION_DAYS * 24 * 60 * 60 * 1000);
  const watchId = `watch_${crypto.randomBytes(12).toString('hex')}`;
  const pollPath = `/api/v1/intelligence/watch/${watchId}/events`;

  const record: AgentWatchRecord = {
    watchId,
    tickers: dedupedTickers,
    events: eventNorm.events,
    webhookUrl: normalizedWebhook,
    payer: input.payer || '0x0000000000000000000000000000000000000000',
    paymentTxHash: input.paymentTxHash || null,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    durationDays: WATCH_DURATION_DAYS,
    pollUrl: `https://stockbloc.ai.studio${pollPath}`,
    deliveredEventIds: [],
    lastPolledAt: null,
  };

  watchesById.set(watchId, record);
  watchOrder.unshift(watchId);
  if (watchOrder.length > MAX_IN_MEMORY_WATCHES) {
    const evicted = watchOrder.pop();
    if (evicted) watchesById.delete(evicted);
  }

  if (!watchDbIsolatedForTest) {
    try {
      db.collection('agent_watches')
        .doc(watchId)
        .set(record)
        .catch(() => {});
    } catch {
      // Non-fatal persistence
    }
  }

  return {
    status: 201,
    body: {
      status: 'active',
      watchId: record.watchId,
      tickers: record.tickers,
      events: record.events,
      durationDays: record.durationDays,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      pollUrl: record.pollUrl,
      pollPath,
      webhookUrl: record.webhookUrl,
      delivery: {
        pollingIncludedInPrice: true,
        webhookDispatch: record.webhookUrl ? 'enabled' : 'disabled',
        note: 'Poll GET pollUrl at any time during the 30-day window at no extra cost. Events reflect real public filing feeds only.',
      },
    },
  };
}

export async function getAgentWatch(watchId: string): Promise<AgentWatchRecord | null> {
  if (!watchId || typeof watchId !== 'string') return null;
  const cached = watchesById.get(watchId);
  if (cached) return cached;
  if (watchDbIsolatedForTest) return null;

  try {
    const snap = await db.collection('agent_watches').doc(watchId).get();
    if (snap.exists) {
      const data = snap.data() as AgentWatchRecord;
      if (data?.watchId) {
        watchesById.set(watchId, data);
        return data;
      }
    }
  } catch {
    // Ignore DB read errors
  }
  return null;
}

// ============================================================================
// REAL EVENT POLLING & OPTIONAL WEBHOOK DISPATCH
// ============================================================================

async function dispatchWebhookIfConfigured(
  watch: AgentWatchRecord,
  newEvents: WatchEventItem[]
): Promise<{ attempted: boolean; delivered: boolean; statusCode?: number; error?: string }> {
  if (!watch.webhookUrl || newEvents.length === 0) {
    return { attempted: false, delivered: false };
  }
  const urlCheck = validateWebhookUrl(watch.webhookUrl);
  if (!urlCheck.valid || !urlCheck.normalized) {
    return { attempted: false, delivered: false, error: urlCheck.error };
  }
  const isPublic = await resolveAndVerifyPublicHost(urlCheck.normalized);
  if (!isPublic) {
    return { attempted: false, delivered: false, error: 'Webhook host resolved to a private or non-public IP.' };
  }

  try {
    const payload = JSON.stringify({
      watchId: watch.watchId,
      deliveredAt: new Date().toISOString(),
      count: newEvents.length,
      events: newEvents,
    });
    const res = await fetch(urlCheck.normalized, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'StockBloc-Watch-Webhook/1.0',
        'X-StockBloc-Watch-Id': watch.watchId,
      },
      body: payload,
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
    });
    return { attempted: true, delivered: res.ok, statusCode: res.status };
  } catch (err: any) {
    return { attempted: true, delivered: false, error: err?.message || 'Webhook delivery failed' };
  }
}

export async function pollWatchEvents(
  watchId: string,
  options: { since?: string; unreadOnly?: boolean } = {}
): Promise<WatchPollResult> {
  const watch = await getAgentWatch(watchId);
  if (!watch) {
    return {
      status: 404,
      body: {
        error: 'watch_not_found',
        watchId,
        message: `Watch "${watchId}" was not found.`,
      },
    };
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresMs = Date.parse(watch.expiresAt);
  if (!Number.isNaN(expiresMs) && nowMs > expiresMs) {
    return {
      status: 410,
      body: {
        error: 'watch_expired',
        watchId: watch.watchId,
        expiresAt: watch.expiresAt,
        message: `Watch "${watch.watchId}" expired on ${watch.expiresAt}. Create a new 30-day watch via POST /api/v1/intelligence/watch.`,
      },
    };
  }

  // Default lookback window: 7 days before creation (or explicit ?since=ISO)
  let sinceMs = Math.max(0, Date.parse(watch.createdAt) - 7 * 24 * 60 * 60 * 1000);
  if (options.since && options.since.trim()) {
    const parsed = Date.parse(options.since.trim());
    if (Number.isNaN(parsed)) {
      return {
        status: 400,
        body: {
          error: 'invalid_since',
          message: 'Query parameter "since" must be a valid ISO-8601 timestamp.',
        },
      };
    }
    sinceMs = parsed;
  }
  const sinceIso = new Date(sinceMs).toISOString();

  const allEvents: WatchEventItem[] = [];
  const sourceStatus: WatchSourceStatus[] = [];

  // 1. Form 8-K events
  if (watch.events.includes('8k')) {
    try {
      const res8k = await fetchSignals8k({
        watchlist: watch.tickers,
        since: sinceIso,
        limit: 25,
      });
      if (res8k.status === 200 && Array.isArray(res8k.body?.filings)) {
        sourceStatus.push({
          source: '8k',
          status: 'available',
          asOf: res8k.body.asOf || nowIso,
        });
        for (const f of res8k.body.filings) {
          const ts = f.acceptanceDateTime || (f.filedDate ? `${f.filedDate}T00:00:00.000Z` : nowIso);
          allEvents.push({
            eventId: `8k:${f.ticker}:${f.accessionNumber}`,
            type: '8k',
            ticker: f.ticker,
            timestamp: ts,
            title: `${f.ticker} Form 8-K filed (${(f.items || []).join(', ') || 'Current Report'})`,
            summary: f.summary || `${f.companyName} filed Form 8-K on ${f.filedDate}.`,
            source: 'SEC EDGAR Form 8-K',
            sourceUrl: f.filingUrl || null,
            details: {
              accessionNumber: f.accessionNumber,
              filedDate: f.filedDate,
              items: f.items || [],
              itemLabels: f.itemLabels || [],
            },
          });
        }
      } else {
        sourceStatus.push({
          source: '8k',
          status: 'unavailable',
          asOf: null,
          note: res8k.body?.message || 'SEC EDGAR 8-K feed temporarily unavailable.',
        });
      }
    } catch (err: any) {
      sourceStatus.push({
        source: '8k',
        status: 'unavailable',
        asOf: null,
        note: err?.message || 'SEC EDGAR 8-K request failed.',
      });
    }
  }

  // 2. Form 4 Insider trades
  if (watch.events.includes('form4')) {
    let anyAvailable = false;
    let latestAsOf: string | null = null;
    await Promise.all(
      watch.tickers.map(async (ticker) => {
        try {
          const res4 = await fetchInsiderTrades({ ticker, since: sinceIso, limit: 10 });
          if (res4.status === 200 && Array.isArray(res4.body?.transactions)) {
            anyAvailable = true;
            latestAsOf = res4.body.asOf || nowIso;
            for (const tx of res4.body.transactions) {
              const ts = tx.filedDate
                ? `${tx.filedDate}T00:00:00.000Z`
                : tx.transactionDate
                ? `${tx.transactionDate}T00:00:00.000Z`
                : nowIso;
              const eventId = `form4:${ticker}:${tx.insiderName}:${tx.transactionDate}:${tx.transactionType}:${tx.shares}`;
              allEvents.push({
                eventId,
                type: 'form4',
                ticker,
                timestamp: ts,
                title: `${ticker} Form 4 ${tx.transactionType} by ${tx.insiderName}`,
                summary: `${tx.insiderName} (${tx.insiderTitle || 'Insider'}) reported a Form 4 ${tx.transactionType} of ${tx.shares} shares on ${tx.transactionDate}.`,
                source: 'SEC EDGAR Form 4',
                sourceUrl: tx.filingUrl || null,
                details: {
                  insiderName: tx.insiderName,
                  insiderTitle: tx.insiderTitle,
                  transactionType: tx.transactionType,
                  transactionDate: tx.transactionDate,
                  filedDate: tx.filedDate,
                  shares: tx.shares,
                  pricePerShare: tx.pricePerShare,
                  totalValue: tx.totalValue,
                },
              });
            }
          }
        } catch {
          // Recorded via anyAvailable flag
        }
      })
    );
    sourceStatus.push({
      source: 'form4',
      status: anyAvailable ? 'available' : 'unavailable',
      asOf: latestAsOf,
      ...(anyAvailable ? {} : { note: 'SEC EDGAR Form 4 feed unavailable for watched tickers.' }),
    });
  }

  // 3. Form 13F Institutional holdings
  if (watch.events.includes('13f')) {
    try {
      const sec13f = await SecIntelService.fetchLiveSecData()
        .then((d) => {
          if (d?.updated_at) recordSourceFetchSuccess('sec_13f', d.updated_at);
          return d;
        })
        .catch(() => SecIntelService.loadPersistedData());

      if (sec13f && Array.isArray(sec13f.funds)) {
        const asOf13f = sec13f.updated_at || null;
        sourceStatus.push({
          source: '13f',
          status: 'available',
          asOf: asOf13f,
        });
        const watchedSet = new Set(watch.tickers);
        for (const fund of sec13f.funds) {
          const filedTs = fund.filingDate ? Date.parse(fund.filingDate) : NaN;
          if (!Number.isNaN(filedTs) && filedTs < sinceMs) continue;
          const matchingHoldings = (fund.topHoldings || []).filter(
            (h: any) => h?.symbol && watchedSet.has(String(h.symbol).toUpperCase())
          );
          for (const h of matchingHoldings) {
            const sym = String(h.symbol).toUpperCase();
            const ts = fund.filingDate ? `${fund.filingDate}T00:00:00.000Z` : asOf13f || nowIso;
            allEvents.push({
              eventId: `13f:${sym}:${fund.cik || fund.fundName}:${fund.filingDate || sec13f.quarterCycle}`,
              type: '13f',
              ticker: sym,
              timestamp: ts,
              title: `${sym} 13F position reported by ${fund.fundName}`,
              summary: `${fund.fundName} reported ${sym} in Form 13F-HR (${sec13f.quarterCycle || 'latest cycle'}) — action: ${h.changeType || 'HELD'}.`,
              source: 'SEC EDGAR Form 13F-HR',
              sourceUrl: (fund as any).secFilingUrl || (fund as any).filingUrl || null,
              details: {
                fundName: fund.fundName,
                quarterCycle: sec13f.quarterCycle || null,
                filingDate: fund.filingDate || null,
                changeType: h.changeType || null,
                changePercent: h.changePercent ?? null,
                valueMillions: h.valueMillions ?? null,
              },
            });
          }
        }
      } else {
        recordSourceFetchFailure('sec_13f');
        sourceStatus.push({
          source: '13f',
          status: 'unavailable',
          asOf: null,
          note: 'Tracked Form 13F-HR feed currently unavailable.',
        });
      }
    } catch (err: any) {
      recordSourceFetchFailure('sec_13f');
      sourceStatus.push({
        source: '13f',
        status: 'unavailable',
        asOf: null,
        note: err?.message || 'Tracked Form 13F-HR lookup failed.',
      });
    }
  }

  // 4. Congressional PTR trades
  if (watch.events.includes('congress')) {
    let anyAvailable = false;
    let latestAsOf: string | null = null;
    await Promise.all(
      watch.tickers.map(async (ticker) => {
        try {
          const resCong = await fetchCongressTrades({ ticker, since: sinceIso, limit: 10 });
          if (resCong.status === 200 && Array.isArray(resCong.body?.trades)) {
            const ch = resCong.body?.chamberStatus;
            if (ch?.house === 'available' || ch?.senate === 'available') {
              anyAvailable = true;
              latestAsOf = resCong.body.asOf || nowIso;
            }
            for (const tr of resCong.body.trades) {
              const ts = tr.disclosedDate
                ? `${tr.disclosedDate}T00:00:00.000Z`
                : tr.transactionDate
                ? `${tr.transactionDate}T00:00:00.000Z`
                : nowIso;
              allEvents.push({
                eventId: `congress:${ticker}:${tr.person}:${tr.transactionDate}:${tr.transactionType}`,
                type: 'congress',
                ticker,
                timestamp: ts,
                title: `${ticker} Congressional ${tr.transactionType} (${tr.person})`,
                summary: `${tr.person} (${tr.chamber}) disclosed a ${tr.transactionType} of ${ticker} (${tr.amountRange}) on ${tr.disclosedDate}.`,
                source: `U.S. ${tr.chamber} STOCK Act PTR`,
                sourceUrl: tr.sourceUrl || null,
                details: {
                  person: tr.person,
                  chamber: tr.chamber,
                  transactionType: tr.transactionType,
                  transactionDate: tr.transactionDate,
                  disclosedDate: tr.disclosedDate,
                  amountRange: tr.amountRange,
                },
              });
            }
          }
        } catch {
          // Recorded via anyAvailable flag
        }
      })
    );
    sourceStatus.push({
      source: 'congress',
      status: anyAvailable ? 'available' : 'unavailable',
      asOf: latestAsOf,
      ...(anyAvailable ? {} : { note: 'House and Senate PTR feeds currently unavailable.' }),
    });
  }

  // Sort newest first & deduplicate by eventId
  const dedupMap = new Map<string, WatchEventItem>();
  for (const ev of allEvents) {
    if (!dedupMap.has(ev.eventId)) {
      dedupMap.set(ev.eventId, ev);
    }
  }
  const sortedEvents = Array.from(dedupMap.values()).sort(
    (a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0)
  );

  const seenSet = new Set(watch.deliveredEventIds || []);
  const newEvents = sortedEvents.filter((ev) => !seenSet.has(ev.eventId));
  const returnedEvents = options.unreadOnly ? newEvents : sortedEvents;

  // Dispatch webhook for newly observed events if configured
  const webhookDelivery = await dispatchWebhookIfConfigured(watch, newEvents);

  // Update watch poll metadata
  watch.lastPolledAt = nowIso;
  if (newEvents.length > 0) {
    const mergedIds = Array.from(new Set([...watch.deliveredEventIds, ...newEvents.map((e) => e.eventId)]));
    watch.deliveredEventIds = mergedIds.slice(-500);
  }
  watchesById.set(watch.watchId, watch);
  if (!watchDbIsolatedForTest) {
    try {
      db.collection('agent_watches')
        .doc(watch.watchId)
        .set(watch, { merge: true })
        .catch(() => {});
    } catch {
      // Non-fatal
    }
  }

  return {
    status: 200,
    body: {
      status: 'active',
      watchId: watch.watchId,
      tickers: watch.tickers,
      subscribedEvents: watch.events,
      createdAt: watch.createdAt,
      expiresAt: watch.expiresAt,
      since: sinceIso,
      asOf: nowIso,
      count: returnedEvents.length,
      newEventsCount: newEvents.length,
      sourceStatus,
      ...(watch.webhookUrl ? { webhookDelivery } : {}),
      events: returnedEvents,
    },
  };
}
