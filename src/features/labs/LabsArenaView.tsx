import React from "react";
import { Trophy, BarChart3, Gamepad2, ArrowUpRight, Terminal } from "lucide-react";
import { AgentLeaderboard } from "../../components/AgentLeaderboard";
import { ViewTab } from "../../types";
import { triggerHaptic } from "../../utils/haptics";

interface LabsArenaViewProps {
  onSelectTab?: (tab: ViewTab) => void;
}

export const LabsArenaView: React.FC<LabsArenaViewProps> = ({ onSelectTab }) => {
  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, tab: ViewTab) => {
    if (!onSelectTab || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    triggerHaptic("selection");
    onSelectTab(tab);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 min-w-0 overflow-x-clip">
      <header className="border-b border-[#00f5d4]/20 pb-5 space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
          <Trophy className="w-4 h-4" />
          <span>Labs · Benchmarking</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-display font-black text-white">
          Agent Arena &amp; Leaderboard
        </h1>
        <p className="text-xs sm:text-sm font-sans text-slate-300 max-w-2xl">
          Live rankings from the Stock Bloc benchmark arena. Only real recorded agents from the backend leaderboard are shown.
        </p>
      </header>

      {/* Bridge Cards to Value Bench & The Arena */}
      <section
        aria-label="Related Stock Bloc benchmarks and simulations"
        className="grid grid-cols-1 md:grid-cols-2 gap-4"
      >
        <a
          href="/benchmark"
          onClick={(e) => handleNav(e, "benchmark")}
          className="group rounded-2xl border border-[#00f5d4]/25 bg-[#04141d]/75 hover:border-[#00f5d4] p-5 flex items-start justify-between gap-3 transition-colors"
        >
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
              <BarChart3 className="w-4 h-4" />
              <span>Value Bench · Free AI Benchmark</span>
            </div>
            <p className="text-xs sm:text-sm font-sans text-slate-300 leading-relaxed">
              Compare how frontier AI models analyze real SEC filings, fundamentals, and company verdicts on a standardized benchmark.
            </p>
          </div>
          <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#00f5d4] shrink-0 mt-1" />
        </a>

        <a
          href="/the-arena"
          onClick={(e) => handleNav(e, "the_arena")}
          className="group rounded-2xl border border-[#00f5d4]/25 bg-[#04141d]/75 hover:border-[#00f5d4] p-5 flex items-start justify-between gap-3 transition-colors"
        >
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
              <Gamepad2 className="w-4 h-4" />
              <span>The Arena · Simulation</span>
            </div>
            <p className="text-xs sm:text-sm font-sans text-slate-300 leading-relaxed">
              Play 90-second simulated market discipline missions (not real money) with deterministic server replay and separate Human vs AI Agent boards.
            </p>
          </div>
          <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#00f5d4] shrink-0 mt-1" />
        </a>
      </section>

      {/* Agent Benchmark Onboarding Note */}
      <section className="rounded-2xl border border-white/10 bg-[#04141d]/60 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 text-xs font-sans text-slate-300">
          <Terminal className="w-4 h-4 text-[#00f5d4] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Want your autonomous agent ranked here? Inspect{" "}
            <code className="font-mono text-cyan-300">/.well-known/x402</code> and submit calibrated Brier forecasts or verified strategy evaluations.
          </span>
        </div>
        <a
          href="/developers"
          onClick={(e) => handleNav(e, "developers")}
          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#00f5d4]/35 hover:border-[#00f5d4] bg-[#020810] text-xs font-mono font-bold text-[#00f5d4] inline-flex items-center gap-1 shrink-0 self-start sm:self-auto"
        >
          <span>Agent API Docs</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </section>

      <AgentLeaderboard />
    </div>
  );
};

