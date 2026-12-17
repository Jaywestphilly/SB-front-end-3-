import React, { useState } from "react";
import { Zap, Activity, Flame, ChevronRight, AlertTriangle, X } from "lucide-react";
import { StockTicker } from "../types";
import { triggerHaptic } from "../utils/haptics";

interface TsunamiVolatilityTickerProps {
  stocks?: StockTicker[];
  onSelectStock?: (stock: StockTicker) => void;
}

export interface VolatilitySpike {
  symbol: string;
  name: string;
  price: number;
  changePercent: number;
  relativeVolume: number; // > 3.0x
  volumeMillions: number;
  catalyst: string;
}

export const DEFAULT_VOLATILITY_SPIKES: VolatilitySpike[] = [];

export const TsunamiVolatilityTicker: React.FC<TsunamiVolatilityTickerProps> = ({
  stocks,
  onSelectStock,
}) => {
  const [dismissed, setDismissed] = useState(false);
  const [selectedSpike, setSelectedSpike] = useState<VolatilitySpike | null>(null);

  // Derive volatility spikes strictly from live shared market quotes (never hardcoded seed prices)
  const spikes: VolatilitySpike[] = React.useMemo(() => {
    if (!stocks || stocks.length === 0) return [];
    return stocks
      .filter((s) => !s.quotePending && Number.isFinite(s.price) && s.price > 0 && Math.abs(s.changePercent) >= 2.0)
      .sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent))
      .slice(0, 6)
      .map((s) => ({
        symbol: s.symbol,
        name: s.name,
        price: s.price,
        changePercent: s.changePercent,
        relativeVolume: Number((s.volumeVsAvgRatio && Number.isFinite(s.volumeVsAvgRatio) ? s.volumeVsAvgRatio : 1.0).toFixed(1)),
        volumeMillions: s.volumeNum ? Number((s.volumeNum / 1e6).toFixed(1)) : 0,
        catalyst: s.description || `${s.name} live intraday move`,
      }));
  }, [stocks]);

  if (dismissed || spikes.length === 0) return null;

  const handleTickerClick = (spike: VolatilitySpike) => {
    triggerHaptic("selection");
    setSelectedSpike(spike);

    if (onSelectStock) {
      const match = stocks?.find((s) => s.symbol === spike.symbol);
      if (match) {
        onSelectStock(match);
      }
    }
  };

  return (
    <div className="w-full bg-[#0a0000] border-b-2 border-[#ff3b3b]/70 text-white font-mono select-none relative overflow-hidden shadow-2xl z-40">
      {/* Background Pulse Glow */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#ff3b3b]/15 via-amber-500/10 to-[#ff3b3b]/15 animate-pulse pointer-events-none" />

      <div className="max-w-7xl mx-auto px-3 py-1.5 flex items-center justify-between gap-2">
        {/* ALERT BADGE */}
        <div className="flex items-center gap-2 shrink-0 z-10">
          <span className="px-2 py-0.5 bg-[#ff3b3b] text-black font-black text-[10px] uppercase tracking-widest alien-block-cut-sm flex items-center gap-1 shadow-lg shadow-[#ff3b3b]/40 animate-pulse">
            <Flame className="w-3 h-3 text-black fill-black" />
            <span>TSUNAMI VOLATILITY</span>
          </span>
          <span className="hidden sm:inline-block text-[10px] text-rose-300/80 font-extrabold uppercase tracking-wider">
            RVOL &gt; 3.0x SPIKES
          </span>
        </div>

        {/* MARQUEE RUNNER */}
        <div className="flex-1 overflow-hidden relative z-10 mx-2">
          <div className="flex items-center gap-4 animate-marquee whitespace-nowrap py-0.5">
            {spikes.concat(spikes).map((spike, idx) => (
              <button
                key={`${spike.symbol}-${idx}`}
                onClick={() => handleTickerClick(spike)}
                className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-black/80 hover:bg-[#200000] border border-[#ff3b3b]/40 text-xs transition-all active:scale-95 cursor-pointer group"
              >
                <span className="font-black text-white group-hover:text-amber-300">
                  ${spike.symbol}
                </span>

                <span className="px-1.5 py-0.2 bg-rose-500/20 text-rose-300 font-extrabold text-[10px] alien-block-cut-sm border border-rose-500/30">
                  {spike.relativeVolume.toFixed(1)}x RVOL
                </span>

                <span
                  className={`font-black text-[11px] ${
                    spike.changePercent >= 0 ? "text-[#00ff88]" : "text-[#ff3b3b]"
                  }`}
                >
                  {spike.changePercent >= 0 ? "+" : ""}
                  {spike.changePercent.toFixed(2)}%
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* CLOSE BUTTON */}
        <button
          onClick={() => {
            triggerHaptic("selection");
            setDismissed(true);
          }}
          className="p-1 rounded text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors shrink-0 z-10 cursor-pointer"
          title="Dismiss Tsunami Volatility Alert Bar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
