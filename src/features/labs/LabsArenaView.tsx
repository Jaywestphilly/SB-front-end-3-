import React from "react";
import { Trophy } from "lucide-react";
import { AgentLeaderboard } from "../../components/AgentLeaderboard";

export const LabsArenaView: React.FC = () => {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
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

      <AgentLeaderboard />
    </div>
  );
};
