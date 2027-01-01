import { create } from 'zustand';

interface UserState {
  watchlistSubTab: "tickers" | "briefs";
  setWatchlistSubTab: (tab: "tickers" | "briefs") => void;
  userPlan: "free" | "pro" | "institutional";
  setUserPlan: (plan: "free" | "pro" | "institutional") => void;
  starredTickers: string[];
  toggleStarredTicker: (symbol: string) => void;
  setStarredTickers: (tickers: string[]) => void;
  clearUserStorage: () => void;
}

// Dark Crystal Only: purge any legacy Day Mode preference stored from earlier builds
const clearLegacyThemePreferences = () => {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem("sb_theme_pref");
      localStorage.removeItem("stockbloc_day_mode");
      document.documentElement.classList.remove("day-mode");
    } catch {
      // ignore storage access error
    }
  }
};
clearLegacyThemePreferences();

const getInitialStarredTickers = () => {
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem("stock_bloc_saved");
      if (stored) return JSON.parse(stored) as string[];
    } catch (e) {
      console.error("Error parsing stock_bloc_saved from localStorage", e);
    }
  }
  return [];
};

export const useUserStore = create<UserState>((set, get) => ({
  watchlistSubTab: "tickers",
  setWatchlistSubTab: (watchlistSubTab) => set({ watchlistSubTab }),
  userPlan: "free",
  setUserPlan: (userPlan) => set({ userPlan }),
  starredTickers: getInitialStarredTickers(),
  toggleStarredTicker: (symbol) => {
    const { starredTickers } = get();
    const isStarred = starredTickers.includes(symbol);
    const updated = isStarred 
      ? starredTickers.filter(s => s !== symbol)
      : [...starredTickers, symbol];
    
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem("stock_bloc_saved", JSON.stringify(updated));
      } catch (e) {}
    }
    set({ starredTickers: updated });
  },
  setStarredTickers: (tickers) => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem("stock_bloc_saved", JSON.stringify(tickers));
      } catch (e) {}
    }
    set({ starredTickers: tickers });
  },
  clearUserStorage: () => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem("stock_bloc_saved");
      } catch (e) {}
    }
    set({ starredTickers: [] });
  }
}));
