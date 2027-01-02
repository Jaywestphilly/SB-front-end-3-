import { create } from 'zustand';
import { StockTicker, SortField, SectorCategory } from "../types";
import { INITIAL_STOCKS } from "../data/stocks";

export interface SharedSourceStatusRecord {
  updated_at?: string | null;
  last_successful_update?: string | null;
  last_successful_fetch?: string | null;
  source?: string;
  label?: string;
  data_age_seconds?: number | null;
  threshold_seconds?: number;
  status?: string;
  stale?: boolean;
  attempted?: boolean;
  last_attempt_at?: string | null;
  last_error?: string | null;
  chamberStatus?: "available" | "unavailable";
}

export interface SharedDataStatusSnapshot {
  market?: SharedSourceStatusRecord;
  sec?: SharedSourceStatusRecord;
  dyson?: SharedSourceStatusRecord;
  news?: SharedSourceStatusRecord;
  fundamentals?: SharedSourceStatusRecord;
  sources?: {
    sec_13f?: SharedSourceStatusRecord;
    form4_insider?: SharedSourceStatusRecord;
    house_disclosures?: SharedSourceStatusRecord;
    senate_disclosures?: SharedSourceStatusRecord;
  };
  server_time?: string;
}

interface MarketState {
  stocks: StockTicker[];
  setStocks: (stocks: StockTicker[]) => void;
  selectedCategory: SectorCategory | "all";
  setSelectedCategory: (cat: SectorCategory | "all") => void;
  sortField: SortField;
  setSortField: (field: SortField) => void;
  sortDirection: "desc" | "asc";
  setSortDirection: (dir: "desc" | "asc") => void;
  isSyncingLiveQuotes: boolean;
  setIsSyncingLiveQuotes: (is: boolean) => void;
  lastSyncTime: string | null;
  setLastSyncTime: (time: string | null) => void;
  marketDataUpdatedAt: string | null;
  setMarketDataUpdatedAt: (time: string | null) => void;
  marketDataIsStale: boolean;
  setMarketDataIsStale: (stale: boolean) => void;
  marketDataSource: string;
  setMarketDataSource: (src: string) => void;
  // Single source of truth for /api/v1/data-status shared across Header, WatchlistIntelligenceHeader, and DataStatusPanel
  sharedDataStatus: SharedDataStatusSnapshot | null;
  sharedDataStatusError: boolean;
  sharedDataStatusLoading: boolean;
  setSharedDataStatus: (update: {
    data?: SharedDataStatusSnapshot | null;
    error?: boolean;
    loading?: boolean;
  }) => void;
  selectedStock: StockTicker | null;
  setSelectedStock: (stock: StockTicker | null) => void;
  watchlistChartStyle: "line";
  setWatchlistChartStyle: (style: "line") => void;
  watchlistDataDensity: "detailed" | "compact";
  setWatchlistDataDensity: (density: "detailed" | "compact") => void;
}

const INITIAL_TICKER_CATALOG: StockTicker[] = INITIAL_STOCKS.map((s) => ({
  ...s,
  price: 0,
  change: 0,
  changePercent: 0,
  sparkline: [],
  high52: 0,
  low52: 0,
  marketCap: "",
  volume: "",
  peRatio: "",
  dividendYield: "",
  history: undefined,
  institutionalData: undefined,
  quotePending: true,
}));

export const useMarketStore = create<MarketState>((set) => ({
  stocks: INITIAL_TICKER_CATALOG,
  setStocks: (stocks) => set({ stocks }),
  selectedCategory: "tsunami",
  setSelectedCategory: (selectedCategory) => set({ selectedCategory }),
  sortField: "changePercent",
  setSortField: (sortField) => set({ sortField }),
  sortDirection: "desc",
  setSortDirection: (sortDirection) => set({ sortDirection }),
  isSyncingLiveQuotes: false,
  setIsSyncingLiveQuotes: (isSyncingLiveQuotes) => set({ isSyncingLiveQuotes }),
  lastSyncTime: null,
  setLastSyncTime: (lastSyncTime) => set({ lastSyncTime }),
  // Never fabricate a fresh timestamp prior to receiving verified backend data
  marketDataUpdatedAt: null,
  setMarketDataUpdatedAt: (marketDataUpdatedAt) => set({ marketDataUpdatedAt }),
  marketDataIsStale: false,
  setMarketDataIsStale: (marketDataIsStale) => set({ marketDataIsStale }),
  marketDataSource: "Third-party market data feed",
  setMarketDataSource: (marketDataSource) => set({ marketDataSource }),
  sharedDataStatus: null,
  sharedDataStatusError: false,
  sharedDataStatusLoading: true,
  setSharedDataStatus: (update) =>
    set((prev) => ({
      sharedDataStatus: update.data !== undefined ? update.data : prev.sharedDataStatus,
      sharedDataStatusError: update.error !== undefined ? update.error : prev.sharedDataStatusError,
      sharedDataStatusLoading: update.loading !== undefined ? update.loading : prev.sharedDataStatusLoading,
    })),
  selectedStock: null,
  setSelectedStock: (selectedStock) => set({ selectedStock }),
  watchlistChartStyle: "line",
  setWatchlistChartStyle: () => {
    set({ watchlistChartStyle: "line" });
  },
  watchlistDataDensity: (typeof window !== "undefined" && (localStorage.getItem("stockbloc_watchlist_density") as "detailed" | "compact")) || "detailed",
  setWatchlistDataDensity: (watchlistDataDensity) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("stockbloc_watchlist_density", watchlistDataDensity);
    }
    set({ watchlistDataDensity });
  },
}));
