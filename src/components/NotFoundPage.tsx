import React from "react";
import { AlertTriangle, ArrowLeft, Compass, Search, Terminal } from "lucide-react";
import { ViewTab } from "../types";

interface NotFoundPageProps {
  requestedPath: string;
  onSelectTab: (tab: ViewTab) => void;
  onOpenSearch?: () => void;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({
  requestedPath,
  onSelectTab,
  onOpenSearch,
}) => {
  return (
    <section
      aria-labelledby="not-found-heading"
      data-testid="not-found-page"
      className="max-w-3xl mx-auto my-8 sm:my-14 px-4"
    >
      <div className="sb-frame sb-frame-amber p-6 sm:p-10 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 flex items-center justify-center border border-amber-400/40 bg-amber-500/10 text-amber-300">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-amber-300/90">
              HTTP 404 · Route Not Found
            </p>
            <h1
              id="not-found-heading"
              className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-white"
            >
              This route does not exist on Stock Bloc
            </h1>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">
          No active Stock Bloc module or ticker dossier matches{" "}
          <code className="px-2 py-0.5 bg-[#020810] border border-amber-400/25 text-amber-200 font-mono text-xs break-all">
            {requestedPath || "/"}
          </code>
          . Check the URL spelling, search for a ticker symbol directly, or jump to one of the active terminals below.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onSelectTab("what_changed")}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider bg-[#00f5d4] text-slate-950 hover:bg-[#3ef9df] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            What Changed Home
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("watchlist")}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider border border-[#00f5d4]/40 bg-[#04141d] text-[#00f5d4] hover:bg-[#00f5d4]/15 transition-colors cursor-pointer"
          >
            <Terminal className="w-4 h-4" />
            Markets Watchlist
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("developers")}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider border border-slate-700 bg-[#050d18] text-slate-200 hover:border-[#00f5d4]/40 hover:text-white transition-colors cursor-pointer"
          >
            <Compass className="w-4 h-4" />
            Developers & API
          </button>

          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider border border-slate-700 bg-[#050d18] text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
              Search Ticker (Cmd+K)
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
