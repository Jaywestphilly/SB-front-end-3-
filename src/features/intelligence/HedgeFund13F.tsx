import React, { useState, useEffect } from "react";
import {
  Briefcase,
  Search,
  RefreshCw,
  Database,
  AlertTriangle,
  Download,
} from "lucide-react";
import { StockTicker } from "../../types";
import { triggerHaptic } from "../../utils/haptics";
import { fetchWithPaywallHandling } from "../../utils/apiClient";
import { formatUtcTimestamp, isDataStale } from "../../utils/timeUtils";
import { LiveSecIntelSection } from "../../components/LiveSecIntelSection";
import { DataUnavailableState } from "../../components/PaywallGracefulState";

interface HedgeFund13FProps {
  stocks?: StockTicker[];
}

interface LiveHolding {
  symbol: string;
  name: string;
  shares?: string;
  valueMillions?: number;
  portfolioPercent?: number;
  changeType?: string;
  changePercent?: number;
  sector?: string;
  thesis?: string;
}

interface LiveFund {
  id: string;
  fundName: string;
  cik?: string;
  manager?: string;
  filingDate?: string;
  quarter?: string;
  aum?: string;
  mandate?: string;
  topHoldings?: LiveHolding[];
}

export const HedgeFund13F: React.FC<HedgeFund13FProps> = () => {
  const [funds, setFunds] = useState<LiveFund[]>([]);
  const [selectedFundId, setSelectedFundId] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>("");
  const [isStale, setIsStale] = useState(false);

  const loadLive13F = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWithPaywallHandling<any>("/api/13f/filings");
      if (res.ok && res.data && Array.isArray(res.data.funds) && res.data.funds.length > 0) {
        setFunds(res.data.funds);
        const rawTime = res.data.timestamp || res.data.updated_at;
        if (rawTime) {
          setUpdatedAt(formatUtcTimestamp(rawTime));
          setIsStale(isDataStale(rawTime));
        } else {
          setUpdatedAt("");
        }
      } else {
        setFunds([]);
        setUpdatedAt("");
        setError(res.error || "SEC 13F feed unavailable.");
      }
    } catch {
      setFunds([]);
      setUpdatedAt("");
      setError("SEC 13F feed unavailable.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLive13F();
  }, []);

  const visiblePositions = funds
    .filter((f) => selectedFundId === "ALL" || f.id === selectedFundId)
    .flatMap((fund) =>
      (fund.topHoldings || []).map((h) => ({
        fundId: fund.id,
        fundName: fund.fundName,
        manager: fund.manager || "Institutional Manager",
        filingDate: fund.filingDate || "",
        ...h,
      })),
    )
    .filter((row) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        String(row.symbol || "").toLowerCase().includes(q) ||
        String(row.name || "").toLowerCase().includes(q) ||
        String(row.fundName || "").toLowerCase().includes(q) ||
        String(row.manager || "").toLowerCase().includes(q)
      );
    });

  const handleExportCsv = () => {
    if (visiblePositions.length === 0) return;
    triggerHaptic("success");
    const headers = [
      "Fund Name",
      "Manager",
      "Filing Date",
      "Ticker",
      "Issuer",
      "Action",
      "Portfolio Weight %",
      "Value ($M)",
    ];
    const rows = visiblePositions.map((p) => [
      `"${p.fundName.replace(/"/g, '""')}"`,
      `"${p.manager.replace(/"/g, '""')}"`,
      `"${p.filingDate}"`,
      `"${p.symbol || ""}"`,
      `"${(p.name || "").replace(/"/g, '""')}"`,
      `"${p.changeType || ""}"`,
      p.portfolioPercent ?? "",
      p.valueMillions ?? "",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `StockBloc_13F_Holdings_${selectedFundId}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full space-y-5 font-mono select-none pb-12" data-testid="hedge-fund-13f-panel">
      {/* Header Banner */}
      <div className="sb-terminal-card sb-accent-teal alien-block-cut p-5 bg-[#020b14]/95 border border-cyan-500/40 shadow-2xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="p-2.5 alien-block-cut-sm bg-cyan-400 text-black shrink-0 font-black">
              <Briefcase className="w-5 h-5" />
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider">
                <span className="px-2 py-0.5 bg-cyan-500/15 text-cyan-300 border border-cyan-400/40 inline-flex items-center gap-1">
                  <Database className="w-3 h-3" />
                  <span>Source: SEC EDGAR 13F (preview)</span>
                </span>
                {updatedAt ? (
                  <span className={`px-2 py-0.5 border ${isStale ? "bg-amber-500/15 text-amber-300 border-amber-400/40" : "bg-emerald-500/15 text-emerald-300 border-emerald-400/40"}`}>
                    Updated: {updatedAt}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 bg-amber-500/15 text-amber-300 border border-amber-400/40 inline-flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    <span>{loading ? "Syncing..." : "Unavailable"}</span>
                  </span>
                )}
              </div>
              <h1 className="text-lg sm:text-xl font-black text-white uppercase tracking-wider">
                13F Institutional Hedge Fund Filings
              </h1>
              <p className="text-xs text-slate-300 font-sans leading-relaxed max-w-3xl">
                Live SEC Form 13F-HR institutional preview disclosures fetched directly from the filings feed. Static manager spotlight cards, hardcoded conviction scores, and fixed AUM banners have been removed.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadLive13F}
              disabled={loading}
              className="px-3 py-2 alien-block-cut-sm bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/40 text-cyan-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer uppercase disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{loading ? "Loading..." : "Refresh 13F"}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={visiblePositions.length === 0}
              className="px-3 py-2 alien-block-cut-sm bg-cyan-400 hover:bg-cyan-300 text-black font-black text-xs flex items-center gap-1.5 cursor-pointer uppercase disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Fund Switcher */}
        {funds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-cyan-500/20">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                setSelectedFundId("ALL");
              }}
              className={`px-3 py-1.5 alien-block-cut-sm text-xs font-black uppercase cursor-pointer border ${
                selectedFundId === "ALL"
                  ? "bg-cyan-400 text-black border-cyan-300"
                  : "bg-black/60 text-cyan-300 border-cyan-500/30 hover:text-white"
              }`}
            >
              All Filers ({funds.length})
            </button>
            {funds.map((fund) => (
              <button
                key={fund.id}
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setSelectedFundId(fund.id);
                }}
                className={`px-3 py-1.5 alien-block-cut-sm text-xs font-bold uppercase cursor-pointer border ${
                  selectedFundId === fund.id
                    ? "bg-cyan-400 text-black border-cyan-300 font-black"
                    : "bg-black/60 text-cyan-300 border-cyan-500/30 hover:text-white"
                }`}
              >
                {fund.fundName}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filter Search */}
      {funds.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-cyan-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter live 13F filings by ticker, issuer, or manager..."
            className="w-full pl-9 pr-3 py-2 bg-[#020b14] border border-cyan-500/35 alien-block-cut-sm text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>
      )}

      {/* Live Positions List or Unavailable */}
      {loading ? (
        <div className="sb-terminal-card alien-block-cut p-8 text-center text-xs text-cyan-300 border border-cyan-500/30 bg-[#020b14]/80">
          Loading live SEC 13F filings...
        </div>
      ) : error || funds.length === 0 ? (
        <DataUnavailableState
          title="13F Filings Unavailable"
          message={error || "Live SEC Form 13F preview data is currently unavailable."}
          onRetry={loadLive13F}
        />
      ) : visiblePositions.length === 0 ? (
        <div className="sb-terminal-card alien-block-cut p-6 text-center text-xs text-slate-400 border border-cyan-500/20 bg-[#020b14]/80">
          No live 13F holdings match your current filter.
        </div>
      ) : (
        <div className="sb-terminal-card alien-block-cut border border-cyan-500/30 bg-[#020b14]/90 overflow-x-auto">
          <table className="hidden sm:table w-full text-left text-xs">
            <thead className="bg-cyan-950/50 text-cyan-300 font-black text-[10px] uppercase border-b border-cyan-500/30">
              <tr>
                <th className="p-3">Ticker</th>
                <th className="p-3">Issuer</th>
                <th className="p-3">Institutional Filer</th>
                <th className="p-3">Action</th>
                <th className="p-3 text-right">Weight</th>
                <th className="p-3 text-right">Filing Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-500/10 font-mono tabular-nums">
              {visiblePositions.map((row, idx) => (
                <tr key={`${row.fundId}-${row.symbol}-${idx}`} className="hover:bg-cyan-950/20">
                  <td className="p-3 font-black text-cyan-300">${row.symbol}</td>
                  <td className="p-3 text-white font-sans font-semibold">{row.name}</td>
                  <td className="p-3 text-slate-300 font-sans">{row.fundName}</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold uppercase">
                      {row.changeType || "DISCLOSED"}
                    </span>
                  </td>
                  <td className="p-3 text-right text-emerald-400 font-bold">
                    {typeof row.portfolioPercent === "number" ? `${row.portfolioPercent}%` : "—"}
                  </td>
                  <td className="p-3 text-right text-slate-400">{row.filingDate || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="sm:hidden divide-y divide-cyan-500/10">
            {visiblePositions.map((row, idx) => (
              <div key={`${row.fundId}-${row.symbol}-${idx}-m`} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-cyan-300">${row.symbol}</div>
                    <div className="text-xs font-bold text-white font-sans">{row.name}</div>
                    <div className="text-[11px] text-slate-400 font-sans">{row.fundName}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-xs font-black text-emerald-400">
                      {typeof row.portfolioPercent === "number" ? `${row.portfolioPercent}%` : "—"}
                    </div>
                    <div className="text-[10px] text-slate-400">{row.filingDate || "—"}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live SEC Intel Feed */}
      <div className="pt-4 border-t border-cyan-500/20">
        <LiveSecIntelSection />
      </div>
    </div>
  );
};
