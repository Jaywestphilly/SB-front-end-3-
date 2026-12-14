import { describe, it, expect } from 'vitest';
import {
  TAB_TITLES,
  TAB_DESCRIPTIONS,
  TAB_IMAGES,
  TAB_TO_ROUTE,
  pushAppRoute,
  resolveToolRedirect,
  resolveLabsLegacyRedirect,
} from './router';

describe('router metadata and social previews', () => {
  it('defines distinct titles, descriptions, and images for /watchlist, /news, and /labs/dyson-swarm', () => {
    expect(TAB_TITLES.watchlist).toContain('Watchlist');
    expect(TAB_TITLES.news).toContain('Intelligence');
    expect(TAB_TITLES.dyson_swarm).toContain('Dyson Swarm');

    expect(TAB_DESCRIPTIONS.watchlist).toBeDefined();
    expect(TAB_DESCRIPTIONS.news).toBeDefined();
    expect(TAB_DESCRIPTIONS.dyson_swarm).toBeDefined();

    expect(TAB_IMAGES.watchlist).toBeDefined();
    expect(TAB_IMAGES.news).toBeDefined();
    expect(TAB_IMAGES.dyson_swarm).toBeDefined();
  });

  it('pushAppRoute updates document title correctly', () => {
    pushAppRoute('news');
    expect(document.title).toBe(TAB_TITLES.news);

    pushAppRoute('dyson_swarm');
    expect(document.title).toBe(TAB_TITLES.dyson_swarm);
  });

  it('pushAppRoute supports stockSymbol for dynamic analysis card title and url', () => {
    pushAppRoute('watchlist', false, 'AAOI');
    expect(document.title).toContain('AAOI');
    expect(document.title).toContain('Stock Analysis');
  });

  describe('Labs clean routes and legacy redirects', () => {
    it('maps every Labs module to a clean /labs/* route', () => {
      expect(TAB_TO_ROUTE.labs).toBe('/labs');
      expect(TAB_TO_ROUTE.dyson_swarm).toBe('/labs/dyson-swarm');
      expect(TAB_TO_ROUTE.satellite_map).toBe('/labs/satellite-map');
      expect(TAB_TO_ROUTE.labs_forecasts).toBe('/labs/forecasts');
      expect(TAB_TO_ROUTE.labs_backtest).toBe('/labs/backtest');
      expect(TAB_TO_ROUTE.labs_research).toBe('/labs/research');
      expect(TAB_TO_ROUTE.labs_arena).toBe('/labs/arena');
    });

    it('redirects legacy experimental URLs cleanly to /labs/* preserving sub-paths and queries', () => {
      expect(resolveLabsLegacyRedirect('/dyson-swarm')).toBe('/labs/dyson-swarm');
      expect(resolveLabsLegacyRedirect('/research/dyson-swarm')).toBe('/labs/dyson-swarm');
      expect(
        resolveLabsLegacyRedirect('/research/dyson-swarm/orbital_economics', '?view=1')
      ).toBe('/labs/dyson-swarm/orbital_economics?view=1');
      expect(resolveLabsLegacyRedirect('/satellite-map')).toBe('/labs/satellite-map');
      expect(resolveLabsLegacyRedirect('/forecasts')).toBe('/labs/forecasts');
      expect(resolveLabsLegacyRedirect('/backtest')).toBe('/labs/backtest');
      expect(resolveLabsLegacyRedirect('/research')).toBe('/labs/research');
      expect(resolveLabsLegacyRedirect('/arena')).toBe('/labs/arena');
      expect(resolveLabsLegacyRedirect('/leaderboard')).toBe('/labs/arena');
      expect(resolveLabsLegacyRedirect('/labs/dyson-swarm')).toBeNull();
      expect(resolveLabsLegacyRedirect('/watchlist')).toBeNull();
    });
  });

  describe('legacy tool URL redirects', () => {
    it('redirects old tool URLs preserving path, query, and hash', () => {
      expect(resolveToolRedirect('/tools/sec-analyst')).toBe('/tools/sec');
      expect(resolveToolRedirect('/tools/sec-13f')).toBe('/tools/13f');
      expect(resolveToolRedirect('/tools/research-memo')).toBe('/tools/research');

      // Preserves sub-path, query, and hash
      expect(resolveToolRedirect('/tools/sec-analyst/filing', '?ticker=AAPL', '#details')).toBe('/tools/sec/filing?ticker=AAPL#details');
      expect(resolveToolRedirect('/tools/sec-13f/whale', '?fund=buffett')).toBe('/tools/13f/whale?fund=buffett');
      expect(resolveToolRedirect('/tools/research-memo/model', '?format=json')).toBe('/tools/research/model?format=json');

      // Non-legacy paths return null
      expect(resolveToolRedirect('/tools/sec')).toBeNull();
      expect(resolveToolRedirect('/tools/13f')).toBeNull();
      expect(resolveToolRedirect('/tools/research')).toBeNull();
      expect(resolveToolRedirect('/tools/market-data')).toBeNull();
      expect(resolveToolRedirect('/watchlist')).toBeNull();
    });
  });
});
