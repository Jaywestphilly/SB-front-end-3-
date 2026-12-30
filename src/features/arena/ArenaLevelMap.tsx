import React, { useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Cloud,
  Compass,
  HardDrive,
  Lock,
  LogIn,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Zap,
} from "lucide-react";
import {
  ARENA_TIERS,
  ARENA_TOTAL_LEVELS,
  PLACEMENT_TRIAL_SCENARIO_ID,
  PLACEMENT_TRIAL_SEED,
  computeArenaProgressStats,
  getArenaLevelMetadata,
  getDailyScenarioId,
  getLevelScenarioId,
  getTierById,
  getTierForLevel,
  getTodayUtcDateString,
  getUniqueMissionTitleForLevel,
  isExplicitPatientWaitLevel,
  parseArenaScenarioId,
  type ArenaLevelProgressState,
  type ArenaTierId,
} from "./arenaLevels";
import type { ArenaScenarioId } from "./arenaSimulationEngine";
import { CrystalFacetsOverlay } from "../../components/ui/CrystalSlab";

export interface ArenaLevelMapProps {
  activeScenarioId: ArenaScenarioId;
  progress: ArenaLevelProgressState;
  isSignedIn: boolean;
  unclaimedGuestRunsCount: number;
  claimingGuestRuns: boolean;
  onSelectScenario: (scenarioId: ArenaScenarioId, autoStart?: boolean) => void;
  onOpenAuth: () => void;
  onClaimGuestRuns: () => void;
}

const LEVELS_PER_PAGE = 20;
const PAGES_PER_TIER = 5; // 5 pages x 20 = 100 levels per tier

const TIER_STYLES: Record<
  ArenaTierId,
  {
    borderActive: string;
    bgActive: string;
    textAccent: string;
    starColor: string;
    btnVariant: string;
  }
> = {
  beginner: {
    borderActive: "border-emerald-400/80",
    bgActive: "bg-[#05241e]",
    textAccent: "text-emerald-300",
    starColor: "text-[#00f5d4] fill-[#00f5d4]",
    btnVariant: "sb-hologlass-btn--teal",
  },
  easy: {
    borderActive: "border-[#00f5d4]/80",
    bgActive: "bg-[#06222c]",
    textAccent: "text-[#00f5d4]",
    starColor: "text-[#00f5d4] fill-[#00f5d4]",
    btnVariant: "sb-hologlass-btn--teal",
  },
  intermediate: {
    borderActive: "border-sky-400/80",
    bgActive: "bg-[#071b31]",
    textAccent: "text-sky-300",
    starColor: "text-[#00f5d4] fill-[#00f5d4]",
    btnVariant: "sb-hologlass-btn--blue",
  },
  hard: {
    borderActive: "border-rose-400/80",
    bgActive: "bg-[#260914]",
    textAccent: "text-rose-300",
    starColor: "text-rose-300 fill-rose-300",
    btnVariant: "sb-hologlass-btn--red",
  },
};

export const ArenaLevelMap: React.FC<ArenaLevelMapProps> = ({
  activeScenarioId,
  progress,
  isSignedIn,
  unclaimedGuestRunsCount,
  claimingGuestRuns,
  onSelectScenario,
  onOpenAuth,
  onClaimGuestRuns,
}) => {
  const highestTier = getTierForLevel(progress.highestUnlockedLevel);
  const [selectedTierId, setSelectedTierId] = useState<ArenaTierId>(highestTier.id);
  const [pageIndex, setPageIndex] = useState<number>(() => {
    const offset = progress.highestUnlockedLevel - highestTier.startLevel;
    return Math.min(PAGES_PER_TIER - 1, Math.max(0, Math.floor(offset / LEVELS_PER_PAGE)));
  });

  const stats = useMemo(() => computeArenaProgressStats(progress), [progress]);
  const selectedTier = getTierById(selectedTierId);
  const tierStyle = TIER_STYLES[selectedTierId];
  const activeParsed = parseArenaScenarioId(activeScenarioId);

  const todayUtc = getTodayUtcDateString();
  const dailyScenarioId = getDailyScenarioId(todayUtc);
  const dailyMeta = useMemo(
    () => getArenaLevelMetadata(dailyScenarioId),
    [dailyScenarioId]
  );
  const todayDailyRecord = progress.dailyCompletions[todayUtc] ?? null;

  const visibleLevels = useMemo(() => {
    const start = selectedTier.startLevel + pageIndex * LEVELS_PER_PAGE;
    const end = Math.min(selectedTier.endLevel, start + LEVELS_PER_PAGE - 1);
    const list: number[] = [];
    for (let lvl = start; lvl <= end; lvl++) {
      list.push(lvl);
    }
    return list;
  }, [selectedTier, pageIndex]);

  const handleSelectTier = (tierId: ArenaTierId) => {
    setSelectedTierId(tierId);
    const tier = getTierById(tierId);
    if (
      progress.highestUnlockedLevel >= tier.startLevel &&
      progress.highestUnlockedLevel <= tier.endLevel
    ) {
      const offset = progress.highestUnlockedLevel - tier.startLevel;
      setPageIndex(Math.floor(offset / LEVELS_PER_PAGE));
    } else {
      setPageIndex(0);
    }
  };

  const handleJumpToCurrent = () => {
    const lvl = progress.highestUnlockedLevel;
    const tier = getTierForLevel(lvl);
    setSelectedTierId(tier.id);
    setPageIndex(Math.floor((lvl - tier.startLevel) / LEVELS_PER_PAGE));
    onSelectScenario(getLevelScenarioId(lvl), true);
  };

  const isPlacementActive = activeScenarioId === PLACEMENT_TRIAL_SCENARIO_ID;
  const isDailyActive = activeScenarioId === dailyScenarioId;

  return (
    <section
      className="sb-terminal-frame sb-arena-frame sb-arena-crystal-panel sb-accent-cyan p-3 sm:p-4 mb-4 space-y-3 scroll-mt-28"
      aria-label="400-Level Arena Campaign, Placement Trial, and Daily Challenge"
      data-testid="arena-level-map"
    >
      {/* Header Row: Campaign Title + Progress Counters + Guest/Cloud Save Status */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-white/10">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#00f5d4]">
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>400-Level Arena Progression</span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-300">Deterministic Seeds · Server Replay Verified</span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
            Master 4 Tiers (Lv 1–400), Placement Trial &amp; Daily Challenge
          </h2>
        </div>

        {/* Compact Progress Readout + Save Mode */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            data-testid="level-progress-summary"
            className="sb-crystal-cut sb-crystal-cut--diamond px-2.5 py-1.5 flex items-center gap-3 font-mono text-xs tabular-nums"
          >
            <div>
              <span className="text-slate-400">Unlocked </span>
              <strong className="text-[#00f5d4]" data-testid="highest-unlocked-level">
                Lv {stats.highestUnlockedLevel}
              </strong>
              <span className="text-slate-500">/{ARENA_TOTAL_LEVELS}</span>
            </div>
            <span className="text-slate-700">|</span>
            <div className="inline-flex items-center gap-1">
              <Star
                className="h-3.5 w-3.5 text-[#00f5d4] fill-[#00f5d4] shrink-0"
                aria-hidden="true"
              />
              <strong className="text-white" data-testid="total-stars-earned">
                {stats.totalStars}
              </strong>
              <span className="text-slate-400">/{stats.maxStars}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleJumpToCurrent}
            data-crystal-tone="cyan"
            data-testid="jump-current-level-btn"
            className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[48px] px-3.5 py-1.5 text-xs font-mono font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CrystalFacetsOverlay />
            <Play className="h-3.5 w-3.5 text-[#5efce8] shrink-0" aria-hidden="true" />
            <span>Play Lv {progress.highestUnlockedLevel}</span>
          </button>
        </div>
      </div>

      {/* Placement Trial (1-Round Skip) + Daily Challenge (UTC) Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {/* 1-Round Placement Trial */}
        <div
          data-testid="placement-trial-card"
          className={`sb-crystal-cut ${
            isPlacementActive
              ? "sb-crystal-cut--cyan ring-1 ring-[#00f5d4]/50"
              : "sb-crystal-cut--teal"
          } p-3 flex flex-col justify-between gap-2.5 transition-colors`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-extrabold uppercase tracking-[0.12em] text-[#00f5d4]">
                <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>1-Round Placement Trial · Skip Tiers</span>
              </span>
              <span className="text-[10px] font-mono text-slate-300 tabular-nums">
                Seed #{PLACEMENT_TRIAL_SEED}
              </span>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">
              One 90-second skill check to skip tiers (requires ≥1 sized BUY/SELL with Stop Loss &amp; ≥30s — HOLD-only 0 entries cannot skip):{" "}
              <strong className="text-emerald-300">1★ 64+ → Easy (Lv 101)</strong>,{" "}
              <strong className="text-[#00f5d4]">2★ 76+ → Int (Lv 201)</strong>, or{" "}
              <strong className="text-sky-300">3★ 88+ → Hard (Lv 301)</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
            <div className="text-[11px] font-mono text-slate-300" data-testid="placement-status-text">
              {progress.placement.completed && progress.placement.placedTier ? (
                <span className="inline-flex items-center gap-1.5 text-[#00f5d4] font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Placed: {getTierById(progress.placement.placedTier).label} (Lv{" "}
                    {progress.placement.unlockedLevel} unlocked · {progress.placement.sbIqScore}{" "}
                    SB IQ)
                  </span>
                </span>
              ) : (
                <span>Not taken yet · Optional instant tier skip</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onSelectScenario(PLACEMENT_TRIAL_SCENARIO_ID, true)}
              data-crystal-tone={isPlacementActive ? "cyan" : "teal"}
              data-testid="start-placement-trial-btn"
              aria-pressed={isPlacementActive}
              className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--interactive ${
                isPlacementActive
                  ? "sb-crystal-slab--cyan sb-crystal-slab--active sb-hologlass-btn--teal sb-hologlass-btn--selected"
                  : "sb-crystal-slab--teal sb-hologlass-btn--teal"
              } min-h-[48px] px-3.5 py-1.5 text-xs font-mono font-extrabold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer`}
            >
              <CrystalFacetsOverlay />
              <Target className="h-3.5 w-3.5 text-[#5efce8] shrink-0" aria-hidden="true" />
              <span>
                {isPlacementActive
                  ? "Placement Armed"
                  : progress.placement.completed
                  ? "Retake Placement"
                  : "Start Placement Trial"}
              </span>
            </button>
          </div>
        </div>

        {/* Daily Challenge (UTC Deterministic Seed) */}
        <div
          data-testid="daily-challenge-card"
          className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition-colors ${
            isDailyActive
              ? "border-[#00f5d4] bg-[#06202b] ring-1 ring-[#00f5d4]/50"
              : "border-sky-400/30 bg-[#050d1b]/95"
          }`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-extrabold uppercase tracking-[0.12em] text-[#00f5d4]">
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Daily Challenge · {todayUtc} UTC</span>
              </span>
              {dailyMeta && (
                <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                  {dailyMeta.symbol} · Seed #{dailyMeta.seed}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">
              {dailyMeta ? (
                <>
                  Today&apos;s global trap:{" "}
                  <strong className="text-white">{dailyMeta.conceptName}</strong> (
                  <strong className="text-sky-300">{dailyMeta.tierLabel}</strong>). Requires ≥1 protected BUY/SELL &amp; ≥30s:{" "}
                  <strong className="text-white">1★ {dailyMeta.passSbIq}+</strong> ·{" "}
                  <strong className="text-sky-300">2★ {dailyMeta.twoStarSbIq}+</strong> ·{" "}
                  <strong className="text-[#00f5d4]">3★ {dailyMeta.threeStarSbIq}+</strong> SB IQ.
                </>
              ) : (
                "Same deterministic 90-second simulation for everyone today."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
            <div className="text-[11px] font-mono text-slate-300" data-testid="daily-status-text">
              {todayDailyRecord ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Cleared Today: {todayDailyRecord.stars}★ ({todayDailyRecord.sbIqScore} SB IQ)
                  </span>
                </span>
              ) : (
                <span>
                  Open now · {stats.dailyCompletedCount} daily run
                  {stats.dailyCompletedCount === 1 ? "" : "s"} cleared
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onSelectScenario(dailyScenarioId, true)}
              data-crystal-tone={isDailyActive ? "cyan" : "sapphire"}
              data-testid="play-daily-challenge-btn"
              aria-pressed={isDailyActive}
              className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--interactive ${
                isDailyActive
                  ? "sb-crystal-slab--cyan sb-crystal-slab--active sb-hologlass-btn--teal sb-hologlass-btn--selected"
                  : "sb-crystal-slab--sapphire sb-hologlass-btn--blue"
              } min-h-[48px] px-3.5 py-1.5 text-xs font-mono font-extrabold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer`}
            >
              <CrystalFacetsOverlay />
              <Sparkles className="h-3.5 w-3.5 text-sky-200 shrink-0" aria-hidden="true" />
              <span>{isDailyActive ? "Daily Armed" : "Play Daily Challenge"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Tier Selector Tabs (Beginner 1-100, Easy 101-200, Intermediate 201-300, Hard 301-400) */}
      <div
        className="grid grid-cols-2 lg:grid-cols-4 gap-2"
        role="tablist"
        aria-label="Arena Difficulty Tiers"
        data-testid="arena-tier-tabs"
      >
        {ARENA_TIERS.map((tier) => {
          const isSelected = tier.id === selectedTierId;
          const isTierUnlocked = progress.highestUnlockedLevel >= tier.startLevel;
          const tStats = stats.tierStars[tier.id];
          const st = TIER_STYLES[tier.id];
          const tierTone =
            tier.id === "beginner"
              ? "emerald"
              : tier.id === "easy"
              ? "cyan"
              : tier.id === "intermediate"
              ? "sapphire"
              : "crimson";
          return (
            <button
              key={tier.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => handleSelectTier(tier.id)}
              data-crystal-tone={isSelected ? tierTone : "diamond"}
              data-testid={`tier-tab-${tier.id}`}
              className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--interactive ${
                isSelected
                  ? `sb-crystal-slab--${tierTone} sb-crystal-slab--active ${st.btnVariant} sb-hologlass-btn--selected`
                  : "sb-crystal-slab--diamond sb-hologlass-btn--blue"
              } min-h-[56px] px-2.5 sm:px-3 py-2 text-left flex flex-col justify-between gap-1 text-white cursor-pointer`}
            >
              <CrystalFacetsOverlay />
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-[11px] sm:text-sm font-extrabold text-white whitespace-nowrap">
                  {tier.label}
                </span>
                {isTierUnlocked ? (
                  <span className="text-[9.5px] sm:text-[10px] font-mono font-bold text-slate-100 tabular-nums shrink-0">
                    {tier.startLevel}–{tier.endLevel}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 text-[9.5px] sm:text-[10px] font-mono text-slate-300 shrink-0">
                    <Lock className="h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0" aria-hidden="true" />
                    <span>
                      {tier.startLevel}–{tier.endLevel}
                    </span>
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[10.5px] font-mono text-slate-200 tabular-nums w-full">
                <span>{tStats.cleared}/100 cleared</span>
                <span className="inline-flex items-center gap-0.5">
                  <Star className="h-3 w-3 text-[#00f5d4] fill-[#00f5d4] shrink-0" aria-hidden="true" />
                  <span>
                    {tStats.earned}/{tStats.max}
                  </span>
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Plain-English Tier Instructions Panel */}
      <div
        data-testid={`tier-instructions-${selectedTier.id}`}
        className={`rounded-xl border ${tierStyle.borderActive} ${tierStyle.bgActive}/80 px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2`}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-extrabold uppercase tracking-[0.12em]">
            <span className={tierStyle.textAccent}>
              {selectedTier.label} Tier (Levels {selectedTier.startLevel}–{selectedTier.endLevel})
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-white">{selectedTier.plainHeadline}</span>
          </div>
          <p className="text-xs sm:text-[13px] text-slate-100 leading-relaxed">
            {selectedTier.plainInstructions}
          </p>
        </div>
        <div className="rounded-lg border border-white/15 bg-[#040a16]/90 px-2.5 py-1.5 text-[11px] font-mono text-slate-200 shrink-0 tabular-nums space-y-0.5">
          <div>
            1★ Pass: <strong className="text-white">{selectedTier.passSbIq}+</strong> · 2★:{" "}
            <strong className="text-sky-300">{selectedTier.twoStarSbIq}+</strong> · 3★:{" "}
            <strong className="text-[#00f5d4]">{selectedTier.threeStarSbIq}+</strong> SB IQ
          </div>
          <div className="text-[10px] text-slate-300">
            Vol {selectedTier.difficultyParams.volatilityScale.toFixed(2)}x ·{" "}
            {selectedTier.difficultyParams.fakeoutWaves} trap wave
            {selectedTier.difficultyParams.fakeoutWaves === 1 ? "" : "s"} · Wick{" "}
            {Math.round(selectedTier.difficultyParams.wickHuntRatio * 100)}%
          </div>
          <div className="text-[10px] text-slate-400">
            Requires ≥1 protected BUY/SELL &amp; ≥30s (or ≥45s flat on WAIT levels). HOLD-only 0 entries cannot unlock.
          </div>
        </div>
      </div>

      {/* Sub-Range Page Selector (20 levels per page within selected 100-level tier) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" data-testid="level-page-controls">
          {Array.from({ length: PAGES_PER_TIER }, (_, idx) => {
            const rangeStart = selectedTier.startLevel + idx * LEVELS_PER_PAGE;
            const rangeEnd = Math.min(selectedTier.endLevel, rangeStart + LEVELS_PER_PAGE - 1);
            const isActivePage = idx === pageIndex;
            const pageHasUnlocked = progress.highestUnlockedLevel >= rangeStart;
            return (
              <button
                key={rangeStart}
                type="button"
                onClick={() => setPageIndex(idx)}
                aria-pressed={isActivePage}
                data-testid={`level-page-btn-${rangeStart}-${rangeEnd}`}
                className={`sb-hologlass-btn ${
                  isActivePage
                    ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
                    : "sb-hologlass-btn--blue"
                } min-h-[38px] px-2.5 py-1 rounded-lg text-[11px] font-mono font-extrabold text-white inline-flex items-center gap-1 cursor-pointer`}
              >
                {!pageHasUnlocked && (
                  <Lock className="h-3 w-3 text-slate-300 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {rangeStart}–{rangeEnd}
                </span>
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-mono text-slate-400">
          Tap any unlocked level to arm its deterministic seed in Solo Ops
        </span>
      </div>

      {/* 20-Level Crystal Grid (4 cols on 390px phone, 5 cols sm, 10 cols lg desktop) */}
      <div
        className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-10 gap-1.5 sm:gap-2"
        data-testid="arena-level-grid"
      >
        {visibleLevels.map((lvl) => {
          const isUnlocked = lvl <= progress.highestUnlockedLevel;
          const record = progress.completedLevels[String(lvl)];
          const isCurrentFrontier = lvl === progress.highestUnlockedLevel;
          const isArmed = activeParsed?.mode === "level" && activeParsed.levelNumber === lvl;
          const stars = record?.stars ?? 0;
          const missionTitle = getUniqueMissionTitleForLevel(lvl);
          const isWaitLevel = isExplicitPatientWaitLevel(lvl);

          return (
            <button
              key={lvl}
              type="button"
              disabled={!isUnlocked}
              title={`Level ${lvl} · ${missionTitle}${isWaitLevel ? " (Patient-Wait Trap ≥45s)" : ""}`}
              onClick={() => onSelectScenario(getLevelScenarioId(lvl), true)}
              aria-pressed={isArmed}
              aria-label={
                isUnlocked
                  ? `Level ${lvl}, ${missionTitle}, ${selectedTier.label}, ${stars} of 3 stars${
                      record ? `, best SB IQ ${record.bestSbIq}` : ""
                    }`
                  : `Level ${lvl} locked`
              }
              data-testid={`level-tile-${lvl}`}
              data-locked={isUnlocked ? "false" : "true"}
              data-stars={String(stars)}
              className={`min-h-[58px] rounded-xl border px-1.5 py-1.5 flex flex-col items-center justify-between gap-1 transition-all ${
                !isUnlocked
                  ? "border-white/10 bg-[#040914]/75 text-slate-500 cursor-not-allowed opacity-70"
                  : isArmed
                  ? "sb-hologlass-btn sb-hologlass-btn--teal sb-hologlass-btn--selected text-white cursor-pointer"
                  : isCurrentFrontier
                  ? "border-[#00f5d4]/80 bg-[#07202d] text-white hover:border-[#00f5d4] cursor-pointer shadow-[0_0_16px_-6px_rgba(0,245,212,0.55)]"
                  : record
                  ? "border-sky-400/45 bg-[#061527] text-white hover:border-cyan-300 cursor-pointer"
                  : "border-white/20 bg-[#050e1c] text-white hover:border-sky-400/70 cursor-pointer"
              }`}
            >
              <div className="flex items-center justify-between w-full px-0.5 text-[10px] font-mono leading-none">
                <span className={isUnlocked ? "font-extrabold text-white" : "font-bold text-slate-500"}>
                  Lv {lvl}
                </span>
                {!isUnlocked ? (
                  <Lock className="h-3 w-3 text-slate-500 shrink-0" aria-hidden="true" />
                ) : isArmed ? (
                  <span className="text-[8.5px] font-extrabold text-[#00f5d4]">ON</span>
                ) : isWaitLevel ? (
                  <span className="text-[8px] font-extrabold text-sky-300">WAIT</span>
                ) : isCurrentFrontier ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#00f5d4]" />
                ) : null}
              </div>

              {/* 3-Star Mastery Row */}
              <div className="flex items-center justify-center gap-0.5" aria-hidden="true">
                {[1, 2, 3].map((sIdx) => {
                  const earned = stars >= sIdx;
                  return (
                    <Star
                      key={sIdx}
                      className={`h-3 w-3 ${
                        earned
                          ? "text-[#00f5d4] fill-[#00f5d4]"
                          : isUnlocked
                          ? "text-slate-600"
                          : "text-slate-700"
                      }`}
                    />
                  );
                })}
              </div>

              <div className="text-[9.5px] font-mono tabular-nums leading-none text-slate-300">
                {record ? `IQ ${record.bestSbIq}` : isUnlocked ? "READY" : "LOCKED"}
              </div>
            </button>
          );
        })}
      </div>

      {/* Footer Strip: Guest Local Storage vs Signed-In Cross-Device Cloud Sync */}
      <div
        data-testid="level-sync-bar"
        className="rounded-xl border border-white/12 bg-[#040b17]/95 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2 text-xs text-slate-200 min-w-0">
          {isSignedIn ? (
            <>
              <Cloud className="h-4 w-4 text-[#00f5d4] shrink-0" aria-hidden="true" />
              <span className="truncate">
                <strong className="text-white">Cloud Save Active:</strong> Level unlocks, 3-star
                mastery &amp; Daily clears sync cross-device via server replay verification.
              </span>
            </>
          ) : (
            <>
              <HardDrive className="h-4 w-4 text-sky-300 shrink-0" aria-hidden="true" />
              <span className="truncate">
                <strong className="text-white">Guest Local Progress:</strong> Saved on this
                device automatically. Sign in anytime to sync unlocks &amp; stars across devices.
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isSignedIn ? (
            <button
              type="button"
              onClick={onOpenAuth}
              data-testid="level-map-signin-btn"
              className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-mono font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5 text-white shrink-0" aria-hidden="true" />
              <span>Sign In to Sync</span>
            </button>
          ) : unclaimedGuestRunsCount > 0 ? (
            <button
              type="button"
              disabled={claimingGuestRuns}
              onClick={onClaimGuestRuns}
              data-testid="level-map-claim-btn"
              className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-mono font-extrabold text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-white shrink-0" aria-hidden="true" />
              <span>
                {claimingGuestRuns
                  ? "Verifying..."
                  : `Sync ${unclaimedGuestRunsCount} Guest Run${
                      unclaimedGuestRunsCount === 1 ? "" : "s"
                    }`}
              </span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#00f5d4]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Cross-Device Synced</span>
            </span>
          )}
        </div>
      </div>
    </section>
  );
};
