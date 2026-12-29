// @vitest-environment node
import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import {
  FRESHNESS_THRESHOLDS_SECONDS,
  evaluateFeedFreshness,
  getMarketThresholdSeconds,
  getTrackedSourcesSnapshot,
  recordSourceFetchFailure,
  recordSourceFetchSuccess,
  resetSourceFetchRegistry,
} from './dataStatusService';
import { app } from '../server.impl';

describe('Data freshness thresholds and real per-source telemetry', () => {
  beforeEach(() => {
    resetSourceFetchRegistry();
  });

  it('marks a ~5-hour-old news feed as delayed (stale: true), never fresh', () => {
    const nowMs = Date.parse('2026-12-15T15:00:00.000Z');
    const fiveHoursAgo = '2026-12-15T10:00:00.000Z';

    const entry = evaluateFeedFreshness({
      updatedAt: fiveHoursAgo,
      source: 'Financial News RSS & YouTube Intel Aggregator',
      thresholdSeconds: FRESHNESS_THRESHOLDS_SECONDS.news,
      nowMs,
    });

    expect(entry.status).toBe('delayed');
    expect(entry.stale).toBe(true);
    expect(entry.data_age_seconds).toBe(5 * 3600);
    expect(entry.updated_at).toBe(fiveHoursAgo);
  });

  it('applies minute-scale thresholds to market quotes during market hours and hour-scale thresholds to SEC filings', () => {
    const nowMs = Date.parse('2026-12-15T15:30:00.000Z');

    const marketOpenDelayed = evaluateFeedFreshness({
      updatedAt: '2026-12-15T15:00:00.000Z', // 30 min old during open market
      source: 'Yahoo Finance',
      thresholdSeconds: getMarketThresholdSeconds('open'),
      nowMs,
      marketStatus: 'open',
    });
    expect(marketOpenDelayed.status).toBe('delayed');
    expect(marketOpenDelayed.stale).toBe(true);

    const marketOpenFresh = evaluateFeedFreshness({
      updatedAt: '2026-12-15T15:25:00.000Z', // 5 min old during open market
      source: 'Yahoo Finance',
      thresholdSeconds: getMarketThresholdSeconds('open'),
      nowMs,
      marketStatus: 'open',
    });
    expect(marketOpenFresh.status).toBe('fresh');
    expect(marketOpenFresh.stale).toBe(false);

    const secFresh = evaluateFeedFreshness({
      updatedAt: '2026-12-15T13:30:00.000Z', // 2h old (< 6h SEC threshold)
      source: 'SEC EDGAR',
      thresholdSeconds: FRESHNESS_THRESHOLDS_SECONDS.sec,
      nowMs,
    });
    expect(secFresh.status).toBe('fresh');
    expect(secFresh.stale).toBe(false);

    const secDelayed = evaluateFeedFreshness({
      updatedAt: '2026-12-15T07:00:00.000Z', // 8.5h old (> 6h SEC threshold)
      source: 'SEC EDGAR',
      thresholdSeconds: FRESHNESS_THRESHOLDS_SECONDS.sec,
      nowMs,
    });
    expect(secDelayed.status).toBe('delayed');
    expect(secDelayed.stale).toBe(true);
  });

  it('never fabricates timestamps when a source has never been fetched in this process', () => {
    const snapshot = getTrackedSourcesSnapshot(Date.parse('2026-12-15T15:00:00.000Z'));

    for (const key of [
      'sec_13f',
      'form4_insider',
      'house_disclosures',
      'senate_disclosures',
    ] as const) {
      expect(snapshot[key].last_successful_fetch).toBeNull();
      expect(snapshot[key].updated_at).toBeNull();
      expect(snapshot[key].data_age_seconds).toBeNull();
      expect(snapshot[key].status).toBe('unavailable');
      expect(snapshot[key].stale).toBe(true);
    }

    expect(snapshot.house_disclosures.chamberStatus).toBe('unavailable');
    expect(snapshot.senate_disclosures.chamberStatus).toBe('unavailable');
  });

  it('tracks real fetch successes, failures, and congressional chamberStatus accurately', () => {
    const t1 = '2026-12-15T14:50:00.000Z';
    const t2 = '2026-12-15T14:55:00.000Z';
    const nowMs = Date.parse('2026-12-15T15:00:00.000Z');

    recordSourceFetchSuccess('form4_insider', t1);
    recordSourceFetchSuccess('house_disclosures', t1);
    recordSourceFetchSuccess('senate_disclosures', t1);
    recordSourceFetchFailure('senate_disclosures', 'Senate eFD timeout', t2);

    const snapshot = getTrackedSourcesSnapshot(nowMs);
    expect(snapshot.form4_insider.last_successful_fetch).toBe(t1);
    expect(snapshot.form4_insider.status).toBe('fresh');
    expect(snapshot.form4_insider.stale).toBe(false);

    expect(snapshot.house_disclosures.status).toBe('fresh');
    expect(snapshot.house_disclosures.chamberStatus).toBe('available');

    // Senate retains its real prior successful fetch timestamp while honestly reporting delayed + chamberStatus unavailable
    expect(snapshot.senate_disclosures.last_successful_fetch).toBe(t1);
    expect(snapshot.senate_disclosures.status).toBe('delayed');
    expect(snapshot.senate_disclosures.stale).toBe(true);
    expect(snapshot.senate_disclosures.attempted).toBe(true);
    expect(snapshot.senate_disclosures.last_attempt_at).toBe(t2);
    expect(snapshot.senate_disclosures.chamberStatus).toBe('unavailable');
  });

  it('GET /api/v1/data-status preserves existing feeds and adds real per-source entries', async () => {
    const res = await request(app).get('/api/v1/data-status');
    expect(res.status).toBe(200);

    const body = res.body;
    expect(body).toHaveProperty('market');
    expect(body).toHaveProperty('sec');
    expect(body).toHaveProperty('dyson');
    expect(body).toHaveProperty('news');
    expect(body).toHaveProperty('server_time');
    expect(body).toHaveProperty('sources');

    for (const feedKey of ['market', 'sec', 'dyson', 'news'] as const) {
      const feed = body[feedKey];
      expect(['fresh', 'delayed', 'unavailable']).toContain(feed.status);
      expect(typeof feed.stale).toBe('boolean');
      expect(typeof feed.threshold_seconds).toBe('number');
      if (typeof feed.data_age_seconds === 'number' && feed.data_age_seconds > feed.threshold_seconds) {
        expect(feed.status).not.toBe('fresh');
        expect(feed.stale).toBe(true);
      }
    }

    // Per-source entries for 13F, Form 4 insider, House disclosures, and Senate disclosures
    expect(body.sources).toHaveProperty('sec_13f');
    expect(body.sources).toHaveProperty('form4_insider');
    expect(body.sources).toHaveProperty('house_disclosures');
    expect(body.sources).toHaveProperty('senate_disclosures');

    // On a fresh process before any insider/congress request, those sources must be null, unavailable & attempted: false
    expect(body.sources.form4_insider.last_successful_fetch).toBeNull();
    expect(body.sources.form4_insider.status).toBe('unavailable');
    expect(body.sources.form4_insider.attempted).toBe(false);
    expect(body.sources.form4_insider.last_attempt_at).toBeNull();
    expect(body.sources.house_disclosures.last_successful_fetch).toBeNull();
    expect(body.sources.house_disclosures.status).toBe('unavailable');
    expect(body.sources.house_disclosures.chamberStatus).toBe('unavailable');
    expect(body.sources.senate_disclosures.last_successful_fetch).toBeNull();
    expect(body.sources.senate_disclosures.status).toBe('unavailable');
    expect(body.sources.senate_disclosures.attempted).toBe(false);
    expect(body.sources.senate_disclosures.last_attempt_at).toBeNull();
    expect(body.sources.senate_disclosures.chamberStatus).toBe('unavailable');
  }, 30000);

  it('lists GET /api/v1/data-status as a free public endpoint in manifest.json and llms.txt without altering featured routes or prices', () => {
    const manifestPath = path.join(process.cwd(), 'public', 'agents', 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

    expect(manifest.endpoints.dataStatus).toBeDefined();
    expect(manifest.endpoints.dataStatus.method).toBe('GET');
    expect(manifest.endpoints.dataStatus.path).toBe('/api/v1/data-status');
    expect(manifest.endpoints.dataStatus.category).toBe('free');
    expect(manifest.endpoints.dataStatus.free).toBe(true);
    expect(manifest.endpoints.dataStatus.x402).toBeUndefined();

    // Featured canonical routes order with Verdict flagship first + Agent Value Layer paid routes
    const featuredPaths = Object.values(manifest.endpoints)
      .filter((ep: any) => ep.category === 'featured')
      .map((ep: any) => ep.path);
    expect(featuredPaths).toEqual([
      '/api/v1/intelligence/verdict',
      '/api/v1/intelligence/filing-ping',
      '/api/v1/market/quote-fresh',
      '/api/v1/intelligence/watch',
      '/api/v1/receipts/attest',
      '/api/v1/market/quote',
      '/api/v1/intelligence/changes',
      '/api/v1/intelligence/sb-score',
      '/api/v1/sec/analyst',
      '/api/v1/intelligence/earnings-pack',
      '/api/v1/signals/8k',
    ]);

    // Profit Benchmark run is free (rate-limited, no x402 payment)
    expect(manifest.endpoints.benchmarkRun).toBeDefined();
    expect(manifest.endpoints.benchmarkRun.path).toBe('/api/v1/benchmark/run');
    expect(manifest.endpoints.benchmarkRun.category).toBe('free');
    expect(manifest.endpoints.benchmarkRun.free).toBe(true);
    expect(manifest.endpoints.benchmarkRun.priceUsd).toBe(0);
    expect(manifest.endpoints.benchmarkRun.x402).toBeUndefined();

    const llmsPath = path.join(process.cwd(), 'public', 'llms.txt');
    const llmsTxt = fs.readFileSync(llmsPath, 'utf-8');
    expect(llmsTxt).toContain('`GET /api/v1/data-status` | Free');
    expect(llmsTxt).toContain('`POST /api/v1/benchmark/run` | Free');
  });
});
