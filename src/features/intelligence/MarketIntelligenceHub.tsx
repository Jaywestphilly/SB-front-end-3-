import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Calendar,
  Trophy,
  Rocket,
  Scale,
  Landmark,
  Sparkles,
  Zap,
  Briefcase,
  BookOpen,
  FolderDown,
} from "lucide-react";
import { EarningsCalendar } from "./EarningsCalendar";
import { FinancialRankings } from "./FinancialRankings";
import { IpoTracker } from "./IpoTracker";
import { MaTracker } from "./MaTracker";
import { RegulatoryCaptureTracker } from "./RegulatoryCaptureTracker";
import { HedgeFund13F } from "./HedgeFund13F";
import { Intel13FDashboard } from "./Intel13FDashboard";
import { InvestopediaTab } from "../education/InvestopediaTab";
import { ReportRepository } from "./ReportRepository";
import { MacroEconomicsBriefing } from "./MacroEconomicsBriefing";
import { WhaleConsensusMatrix } from "./WhaleConsensusMatrix";
import { InterconnectionQueueRadar } from "./InterconnectionQueueRadar";
import { StockTicker } from "../../types";

export type IntelligenceSubTab =
  | "interconnection_queue"
  | "report_repository"
  | "macro_briefing"
  | "whale_consensus"
  | "intel_13f_dashboard"
  | "investopedia"
  | "hedge_funds"
  | "earnings"
  | "rankings"
  | "ipos"
  | "ma"
  | "regulatory";

interface MarketIntelligenceHubProps {
  initialSubTab?: IntelligenceSubTab;
  onSubTabChange?: (tab: IntelligenceSubTab) => void;
  stocks?: StockTicker[];
  activeTicker?: StockTicker | null;
  onSelectStock?: (stock: StockTicker) => void;
}

export const MarketIntelligenceHub: React.FC<MarketIntelligenceHubProps> = ({
  initialSubTab = "interconnection_queue",
  onSubTabChange,
  stocks,
  activeTicker,
}) => {
  const [activeSubTab, setActiveSubTab] =
    useState<IntelligenceSubTab>(initialSubTab);

  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [activeSubTab]);

  const handleSelectTab = (tab: IntelligenceSubTab) => {
    setActiveSubTab(tab);
    if (onSubTabChange) {
      onSubTabChange(tab);
    }
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  };

  const subTabs: {
    id: IntelligenceSubTab;
    label: string;
    icon: React.ElementType;
    badge: string;
  }[] = [
    {
      id: "interconnection_queue",
      label: "Power & ISO Queue Radar",
      icon: Zap,
      badge: "Unavailable",
    },
    {
      id: "report_repository",
      label: "Report Repository",
      icon: FolderDown,
      badge: "13F & Portals",
    },
    {
      id: "macro_briefing",
      label: "Macro Economics Briefing",
      icon: Landmark,
      badge: "Unavailable",
    },
    {
      id: "whale_consensus",
      label: "Whale Consensus Matrix",
      icon: Sparkles,
      badge: "Live 13F API",
    },
    {
      id: "intel_13f_dashboard",
      label: "13F Intel Dashboard",
      icon: Briefcase,
      badge: "Live 13F API",
    },
    {
      id: "investopedia",
      label: "Free Game Matrix",
      icon: BookOpen,
      badge: "Educational",
    },
    {
      id: "hedge_funds",
      label: "13F Hedge Funds",
      icon: Briefcase,
      badge: "Live 13F API",
    },
    {
      id: "earnings",
      label: "Earnings Calendar",
      icon: Calendar,
      badge: "Unavailable",
    },
    {
      id: "rankings",
      label: "Financial Leaderboards",
      icon: Trophy,
      badge: "Unavailable",
    },
    {
      id: "ipos",
      label: "IPO Pipeline",
      icon: Rocket,
      badge: "Unavailable",
    },
    {
      id: "ma",
      label: "M&A Deals",
      icon: Scale,
      badge: "Unavailable",
    },
    {
      id: "regulatory",
      label: "Regulatory Capture",
      icon: Landmark,
      badge: "Unavailable",
    },
  ];

  return (
    <div className="w-full space-y-5 select-none pb-12" data-testid="market-intelligence-hub">
      {/* Consolidated Master Header */}
      <div className="sb-terminal-card sb-accent-teal alien-block-cut p-4 sm:p-5 bg-[#020b14]/95 border border-[#00f5d4]/35 shadow-2xl relative overflow-hidden space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
          <div className="flex items-start gap-2.5">
            <span className="p-2 bg-[#00f5d4]/15 border border-[#00f5d4]/35 text-[#00f5d4] shrink-0">
              <Sparkles className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-lg sm:text-2xl font-black text-white tracking-wider uppercase">
                Market Intelligence Hub
              </h1>
              <p className="text-xs font-sans text-slate-300 tracking-wide mt-0.5">
                Live SEC Form 13F filings where connected, official primary-source portals, and dated educational modules.
              </p>
            </div>
          </div>
        </div>

        {/* Consolidated Sub-Nav Switcher */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-3 border-t border-[#00f5d4]/20">
          {subTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`px-3 py-2 alien-block-cut-sm font-bold text-xs flex items-center gap-2 shrink-0 whitespace-nowrap transition-all cursor-pointer border ${
                  isActive
                    ? "bg-[#00f5d4] text-slate-950 font-black border-[#00f5d4] shadow-lg shadow-[#00f5d4]/20"
                    : "bg-[#020608]/90 hover:bg-[#04141d] text-slate-200 border-[#00f5d4]/20 hover:border-[#00f5d4]/50"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? "text-slate-950" : "text-[#00f5d4]"}`}
                />
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 uppercase ${
                    isActive
                      ? "bg-black/20 text-slate-950 font-black"
                      : "bg-[#04141d] text-slate-400 border border-white/10"
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-Tab Content View */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeSubTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.15 }}
        >
          {activeSubTab === "interconnection_queue" && <InterconnectionQueueRadar />}
          {activeSubTab === "report_repository" && <ReportRepository />}
          {activeSubTab === "macro_briefing" && <MacroEconomicsBriefing />}
          {activeSubTab === "whale_consensus" && <WhaleConsensusMatrix />}
          {activeSubTab === "intel_13f_dashboard" && <Intel13FDashboard />}
          {activeSubTab === "investopedia" && (
            <InvestopediaTab stocks={stocks} initialTicker={activeTicker} />
          )}
          {activeSubTab === "hedge_funds" && <HedgeFund13F />}
          {activeSubTab === "earnings" && <EarningsCalendar />}
          {activeSubTab === "rankings" && <FinancialRankings />}
          {activeSubTab === "ipos" && <IpoTracker />}
          {activeSubTab === "ma" && <MaTracker />}
          {activeSubTab === "regulatory" && <RegulatoryCaptureTracker />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
