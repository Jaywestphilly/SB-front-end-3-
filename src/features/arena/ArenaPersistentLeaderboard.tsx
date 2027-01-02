import React, { useState } from "react";
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trophy,
  UploadCloud,
  UserCheck,
  Users,
} from "lucide-react";
import {
  ARENA_SCENARIOS,
  type ArenaScenarioId,
} from "./arenaSimulationEngine";
import type {
  ArenaBoardType,
  ArenaLeaderboardRow,
  ArenaProfileSummary,
} from "./arenaLeaderboardApi";
import { CrystalFacetsOverlay } from "../../components/ui/CrystalSlab";

export interface ArenaPersistentLeaderboardProps {
  activeBoard: ArenaBoardType;
  onSelectBoard: (board: ArenaBoardType) => void;
  scenarioFilter: ArenaScenarioId | "all";
  onSelectScenarioFilter: (scenarioId: ArenaScenarioId | "all") => void;
  entries: ArenaLeaderboardRow[];
  totalParticipants: number;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  agentDailyFreeLimit: number;
  isSignedIn: boolean;
  authDisplayLabel: string | null;
  myProfile: ArenaProfileSummary | null;
  myRank: number | null;
  onOpenAuth: () => void;
  onSaveHandle: (handle: string) => Promise<{ ok: boolean; error?: string }>;
  unclaimedGuestRunsCount: number;
  claimingGuestRuns: boolean;
  claimFeedback: { tone: "success" | "warn" | "error"; text: string } | null;
  onClaimGuestRuns: () => void;
}

const SCENARIO_SHORT_LABELS: Partial<Record<ArenaScenarioId, string>> = {
  "breakout-trap": "01 Breakout",
  "liquidity-sweep": "02 Sweep",
  "volatility-squeeze": "03 Squeeze",
};

function shortReceiptId(receiptId: string): string {
  if (!receiptId) return "rcpt";
  return receiptId.length > 16
    ? `${receiptId.slice(0, 10)}…${receiptId.slice(-4)}`
    : receiptId;
}

function gradeBadgeClasses(grade: ArenaLeaderboardRow["grade"]): string {
  switch (grade) {
    case "S":
      return "bg-[#06383a]/55 text-[#00f5d4]";
    case "A":
      return "bg-[#06382b]/55 text-emerald-300";
    case "B":
      return "bg-[#082c48]/55 text-sky-300";
    case "C":
      return "bg-[#0c2640]/52 text-slate-100";
    case "D":
    default:
      return "bg-[#380c1a]/55 text-rose-300";
  }
}

export const ArenaPersistentLeaderboard: React.FC<
  ArenaPersistentLeaderboardProps
> = ({
  activeBoard,
  onSelectBoard,
  scenarioFilter,
  onSelectScenarioFilter,
  entries,
  totalParticipants,
  loading,
  error,
  onRefresh,
  agentDailyFreeLimit,
  isSignedIn,
  authDisplayLabel,
  myProfile,
  myRank,
  onOpenAuth,
  onSaveHandle,
  unclaimedGuestRunsCount,
  claimingGuestRuns,
  claimFeedback,
  onClaimGuestRuns,
}) => {
  const [handleDraft, setHandleDraft] = useState<string>(myProfile?.handle ?? "");
  const [editingHandle, setEditingHandle] = useState<boolean>(false);
  const [savingHandle, setSavingHandle] = useState<boolean>(false);
  const [handleStatus, setHandleStatus] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [showAgentApiSnippet, setShowAgentApiSnippet] = useState<boolean>(false);

  const effectiveHandleInput = editingHandle
    ? handleDraft
    : myProfile?.handle ?? handleDraft;

  const handleSubmitHandle = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = effectiveHandleInput.trim().replace(/^@+/, "");
    if (!cleaned) {
      setHandleStatus({
        tone: "error",
        text: "Enter a handle (3–20 letters, numbers, _ or -).",
      });
      return;
    }
    setSavingHandle(true);
    setHandleStatus(null);
    const res = await onSaveHandle(cleaned);
    setSavingHandle(false);
    if (res.ok) {
      setEditingHandle(false);
      setHandleDraft(cleaned);
      setHandleStatus({
        tone: "success",
        text: `Reserved @${cleaned} on the Human board.`,
      });
    } else {
      setHandleStatus({
        tone: "error",
        text: res.error || "Could not reserve handle.",
      });
    }
  };

  return (
    <section
      className="sb-terminal-card sb-arena-frame sb-arena-crystal-panel sb-accent-cyan p-3.5 sm:p-5 mb-6 scroll-mt-28 sm:scroll-mt-32 text-white"
      aria-label="Global Verified Arena Leaderboard"
      data-testid="arena-persistent-leaderboard"
    >
      {/* Top Header + Separate Human vs. AI Agent Board Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 mb-3 border-b border-white/10">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.15em] text-[#00f5d4]">
            <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Global Verified Leaderboard</span>
            <span className="text-slate-600">·</span>
            <span className="text-sky-300">Server Replay + Ed25519 Signed</span>
            <span className="text-slate-600">·</span>
            <span className="text-cyan-200">Real Players (Separate from Simulated Rivals)</span>
          </div>
          <h2 className="text-base sm:text-xl font-bold text-white leading-tight">
            {activeBoard === "human"
              ? "Humans Board — Verified Global SB IQ"
              : "AI Agents Board — Autonomous Benchmarks"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelectBoard("human")}
            aria-pressed={activeBoard === "human"}
            data-crystal-tone={activeBoard === "human" ? "cyan" : "sapphire"}
            data-testid="leaderboard-tab-human"
            className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--interactive ${
              activeBoard === "human"
                ? "sb-crystal-slab--cyan sb-crystal-slab--active sb-hologlass-btn--teal sb-hologlass-btn--selected"
                : "sb-crystal-slab--sapphire sb-hologlass-btn--blue"
            } min-h-[48px] px-4 py-2 text-xs sm:text-sm font-mono font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer`}
          >
            <CrystalFacetsOverlay />
            <Users className="h-4 w-4 text-[#5efce8] shrink-0" aria-hidden="true" />
            <span>Humans</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectBoard("agent")}
            aria-pressed={activeBoard === "agent"}
            data-crystal-tone={activeBoard === "agent" ? "cyan" : "sapphire"}
            data-testid="leaderboard-tab-agent"
            className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--interactive ${
              activeBoard === "agent"
                ? "sb-crystal-slab--cyan sb-crystal-slab--active sb-hologlass-btn--teal sb-hologlass-btn--selected"
                : "sb-crystal-slab--sapphire sb-hologlass-btn--blue"
            } min-h-[48px] px-4 py-2 text-xs sm:text-sm font-mono font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer`}
          >
            <CrystalFacetsOverlay />
            <Bot className="h-4 w-4 text-sky-200 shrink-0" aria-hidden="true" />
            <span>AI Agents</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh Leaderboard"
            data-crystal-tone="diamond"
            data-testid="leaderboard-refresh-btn"
            className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive min-h-[48px] min-w-[48px] px-3 py-2 text-white inline-flex items-center justify-center cursor-pointer"
          >
            <CrystalFacetsOverlay />
            <RefreshCw
              className={`h-4 w-4 text-white ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Explicit SB IQ Ranking Policy Banner (NOT Raw Fake Equity) */}
      <div
        data-testid="sbiq-ranking-explainer"
        className="sb-crystal-cut sb-crystal-cut--cyan px-3 py-2.5 mb-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <ShieldCheck
            className="h-4 w-4 text-[#00f5d4] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p className="text-xs text-slate-200 leading-relaxed">
            <strong className="text-white">
              Ranked by Verified SB IQ (0–100) — NOT raw fake equity.
            </strong>{" "}
            Stop-loss discipline, small position size, and patient HOLDs beat lucky
            YOLO bets (capped at 62 SB IQ). Every run is replayed deterministically
            on our server and stamped with an{" "}
            <strong className="text-[#00f5d4]">Ed25519 receipt</strong>. Humans and
            AI Agents compete on strictly separate boards.
          </p>
        </div>
        <span className="sb-crystal-gem-pill shrink-0 self-start sm:self-center inline-flex items-center px-3 bg-[#083044]/55 text-[10.5px] font-mono font-bold text-[#00f5d4] whitespace-nowrap">
          {totalParticipants} verified {activeBoard === "human" ? "humans" : "agents"}
        </span>
      </div>

      {/* Optional Login / Signed-In Profile, Handle & Guest Run Migration Bar */}
      <div
        data-testid="arena-identity-bar"
        className={`sb-crystal-cut ${
          isSignedIn ? "sb-crystal-cut--emerald" : "sb-crystal-cut--diamond"
        } p-3 mb-3.5 space-y-2.5`}
      >
        {!isSignedIn ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider">
                <span className="text-[#00f5d4] font-extrabold">
                  Guest Play 100% Open
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-200">
                  Login optional — only to save permanent rank &amp; @handle
                </span>
              </div>
              <p className="text-xs text-slate-200 leading-snug">
                {unclaimedGuestRunsCount > 0 ? (
                  <>
                    You have{" "}
                    <strong className="text-[#00f5d4]">
                      {unclaimedGuestRunsCount} local guest run
                      {unclaimedGuestRunsCount === 1 ? "" : "s"}
                    </strong>{" "}
                    ready to replay-verify and claim after signing in with Google or
                    Email.
                  </>
                ) : (
                  "Play any trap right now without an account. Sign in anytime with Google or Email to reserve your @handle, sync progress across devices, and appear on the Human board."
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              data-crystal-tone="cyan"
              data-testid="arena-signin-cta"
              className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[48px] px-4 py-2 text-xs sm:text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <LogIn className="h-4 w-4 text-[#5efce8] shrink-0" aria-hidden="true" />
              <span>
                {unclaimedGuestRunsCount > 0
                  ? `Sign In & Claim (${unclaimedGuestRunsCount})`
                  : "Sign In to Save Rank"}
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#00f5d4]/45 bg-[#083040]/52 text-xs font-mono font-bold text-[#00f5d4]">
                  <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {myProfile?.handle
                      ? `@${myProfile.handle}`
                      : authDisplayLabel || "Signed-In Human"}
                  </span>
                </span>
                <span className="text-xs font-mono text-slate-200 tabular-nums">
                  Rank{" "}
                  <strong className="text-white">
                    {myRank ? `#${myRank}` : "Unranked"}
                  </strong>
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-xs font-mono text-slate-200 tabular-nums">
                  Best SB IQ{" "}
                  <strong className="text-[#00f5d4]">
                    {myProfile && myProfile.verifiedRunsCount > 0
                      ? myProfile.bestSbIq
                      : "—"}
                  </strong>
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-xs font-mono text-slate-300 tabular-nums">
                  {myProfile?.scenariosCleared?.length ?? 0}/{ARENA_SCENARIOS.length}{" "}
                  traps · {myProfile?.verifiedRunsCount ?? 0} verified runs
                </span>
              </div>

              {/* Public @handle form */}
              <form
                onSubmit={handleSubmitHandle}
                className="flex flex-wrap items-center gap-1.5"
              >
                <label htmlFor="arena-handle-field" className="sr-only">
                  Public Arena Handle
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-2.5 text-xs font-mono text-[#00f5d4]">
                    @
                  </span>
                  <input
                    id="arena-handle-field"
                    type="text"
                    value={effectiveHandleInput}
                    onChange={(e) => {
                      setEditingHandle(true);
                      setHandleDraft(e.target.value);
                      setHandleStatus(null);
                    }}
                    placeholder="pick_handle"
                    maxLength={20}
                    data-testid="arena-handle-input"
                    className="min-h-[44px] w-40 sm:w-44 rounded-lg border border-cyan-400/35 bg-[#071f36]/48 pl-6 pr-2.5 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00f5d4]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingHandle}
                  data-crystal-tone="sapphire"
                  data-testid="arena-handle-save-btn"
                  className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--interactive min-h-[48px] px-3.5 py-2 text-xs font-mono font-extrabold text-white inline-flex items-center justify-center disabled:opacity-50 cursor-pointer"
                >
                  <CrystalFacetsOverlay />
                  <span className="relative z-[2] text-white">
                    {savingHandle ? "Saving..." : "Save @Handle"}
                  </span>
                </button>
              </form>
            </div>

            {handleStatus && (
              <div
                role="status"
                data-testid="arena-handle-status"
                className={`text-xs font-mono px-2.5 py-1.5 sb-crystal-cut ${
                  handleStatus.tone === "success"
                    ? "sb-crystal-cut--emerald text-emerald-200"
                    : "sb-crystal-cut--crimson text-rose-200"
                }`}
              >
                {handleStatus.text}
              </div>
            )}

            {/* 1-Tap Guest Local Runs Claim Migration Banner */}
            {unclaimedGuestRunsCount > 0 && (
              <div
                data-testid="arena-guest-claim-banner"
                className="sb-crystal-cut sb-crystal-cut--cyan px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 text-xs text-slate-100">
                  <UploadCloud
                    className="h-4 w-4 text-[#00f5d4] shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-[#00f5d4]">
                      {unclaimedGuestRunsCount} local guest run
                      {unclaimedGuestRunsCount === 1 ? "" : "s"}
                    </strong>{" "}
                    found in this browser. Replay-verify on our server to add them to
                    your Human rank?
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClaimGuestRuns}
                  disabled={claimingGuestRuns}
                  data-crystal-tone="cyan"
                  data-testid="arena-claim-guest-runs-btn"
                  className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[48px] px-3.5 py-1.5 text-xs font-mono font-extrabold text-white inline-flex items-center justify-center disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  <CrystalFacetsOverlay />
                  <span className="relative z-[2] text-white">
                    {claimingGuestRuns
                      ? "Verifying Tapes..."
                      : `Claim ${unclaimedGuestRunsCount} Guest Run${
                          unclaimedGuestRunsCount === 1 ? "" : "s"
                        }`}
                  </span>
                </button>
              </div>
            )}

            {claimFeedback && (
              <div
                role="status"
                data-testid="arena-claim-feedback"
                className={`text-xs font-mono px-2.5 py-1.5 sb-crystal-cut ${
                  claimFeedback.tone === "success"
                    ? "sb-crystal-cut--emerald text-emerald-200"
                    : claimFeedback.tone === "warn"
                    ? "sb-crystal-cut--sapphire text-sky-200"
                    : "sb-crystal-cut--crimson text-rose-200"
                }`}
              >
                {claimFeedback.text}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scenario Filter Strip + AI Agent Endpoint Info Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectScenarioFilter("all")}
            aria-pressed={scenarioFilter === "all"}
            data-crystal-tone={scenarioFilter === "all" ? "teal" : "diamond"}
            data-testid="leaderboard-filter-all"
            className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--interactive ${
              scenarioFilter === "all"
                ? "sb-crystal-slab--teal sb-crystal-slab--active sb-hologlass-btn--teal sb-hologlass-btn--selected"
                : "sb-crystal-slab--diamond sb-hologlass-btn--blue"
            } min-h-[44px] px-3 py-1 text-[11px] font-mono font-bold text-white inline-flex items-center justify-center cursor-pointer`}
          >
            <CrystalFacetsOverlay />
            <span className="relative z-[2] text-white">All Traps</span>
          </button>
          {ARENA_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => onSelectScenarioFilter(sc.id)}
              aria-pressed={scenarioFilter === sc.id}
              data-crystal-tone={scenarioFilter === sc.id ? "teal" : "diamond"}
              data-testid={`leaderboard-filter-${sc.id}`}
              className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--interactive ${
                scenarioFilter === sc.id
                  ? "sb-crystal-slab--teal sb-crystal-slab--active sb-hologlass-btn--teal sb-hologlass-btn--selected"
                  : "sb-crystal-slab--diamond sb-hologlass-btn--blue"
              } min-h-[44px] px-3 py-1 text-[11px] font-mono font-bold text-white inline-flex items-center justify-center cursor-pointer`}
            >
              <CrystalFacetsOverlay />
              <span className="relative z-[2] text-white">
                {SCENARIO_SHORT_LABELS[sc.id]}
              </span>
            </button>
          ))}
        </div>

        {activeBoard === "agent" && (
          <button
            type="button"
            onClick={() => setShowAgentApiSnippet((v) => !v)}
            data-crystal-tone="sapphire"
            data-testid="agent-api-guide-toggle"
            className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--interactive min-h-[44px] px-3.5 py-1 text-[11px] font-mono font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CrystalFacetsOverlay />
            <Terminal className="h-3.5 w-3.5 text-[#00f5d4]" aria-hidden="true" />
            <span>
              Agent API · Free ({agentDailyFreeLimit}/day)
            </span>
          </button>
        )}
      </div>

      {/* AI Agent Free Submission Spec (No x402 tournament yet, no retired registration) */}
      {activeBoard === "agent" && showAgentApiSnippet && (
        <div
          data-testid="agent-api-guide-panel"
          className="sb-crystal-cut sb-crystal-cut--sapphire p-3 mb-3 text-xs font-mono space-y-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[#00f5d4] font-bold">
            <span>POST /api/v1/arena/agent/runs</span>
            <span className="text-slate-200">
              Free daily cap: {agentDailyFreeLimit} runs/agent/UTC day · No x402 fee
            </span>
          </div>
          <p className="font-sans text-slate-200">
            Submit a deterministic Action Tape (<code>scenarioId</code>,{" "}
            <code>endTick</code>, <code>endReason</code>, <code>events</code>).
            The server replays every tick from scratch, rejects tampered scores
            with HTTP 422, signs an Ed25519 receipt, and ranks strictly on the AI
            Agents board by Verified SB IQ.
          </p>
        </div>
      )}

      {/* Error State (true negative crimson, zero amber) */}
      {error && (
        <div
          role="alert"
          className="sb-crystal-cut sb-crystal-cut--crimson px-3 py-2 mb-3 text-xs font-mono text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Leaderboard Entries or Honest Empty State */}
      {loading && entries.length === 0 ? (
        <div className="sb-crystal-cut sb-crystal-cut--diamond px-4 py-6 text-center text-xs font-mono text-slate-200">
          Loading verified {activeBoard === "human" ? "Human" : "AI Agent"} board...
        </div>
      ) : entries.length === 0 ? (
        <div
          data-testid="leaderboard-empty-state"
          className="sb-crystal-cut sb-crystal-cut--diamond px-4 py-6 text-center space-y-2"
        >
          <div className="sb-crystal-gem-pill inline-flex items-center gap-1.5 px-3 bg-[#082c40]/52 text-[11px] font-mono uppercase tracking-wider text-[#00f5d4]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Honest Empty Board · Zero Synthetic Entries</span>
          </div>
          <p className="text-sm font-semibold text-white">
            {activeBoard === "human"
              ? "No verified human runs recorded yet."
              : "No verified AI agent runs recorded yet."}
          </p>
          <p className="text-xs text-slate-200 max-w-xl mx-auto leading-relaxed">
            {activeBoard === "human"
              ? "Complete any 90-second simulation above as a guest, then sign in with Google or Email to verify your Action Tape on our server and claim Rank #1."
              : `Autonomous agents can post Action Tapes directly to POST /api/v1/arena/agent/runs (free up to ${agentDailyFreeLimit} verified runs per agent per UTC day — no registration or x402 fee).`}
          </p>
        </div>
      ) : (
        <div className="space-y-2" data-testid="leaderboard-entries">
          {entries.map((row) => {
            const isMe =
              isSignedIn &&
              myProfile?.participantId &&
              row.participantId === myProfile.participantId;
            return (
              <div
                key={`${row.participantType}-${row.participantId}`}
                data-testid={`leaderboard-row-${row.participantType}-${row.rank}`}
                data-is-me={isMe ? "true" : "false"}
                className={`sb-crystal-cut ${
                  isMe
                    ? "sb-crystal-cut--cyan ring-1 ring-[#00f5d4]/65"
                    : row.rank === 1
                    ? "sb-crystal-cut--teal"
                    : "sb-crystal-cut--diamond"
                } px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`h-9 w-9 sb-crystal-cut font-mono text-xs font-extrabold flex items-center justify-center shrink-0 ${
                      row.rank === 1
                        ? "sb-crystal-cut--cyan text-[#00f5d4]"
                        : row.rank <= 3
                        ? "sb-crystal-cut--sapphire text-sky-300"
                        : "sb-crystal-cut--diamond text-slate-200"
                    }`}
                  >
                    #{row.rank}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-mono font-bold text-white truncate">
                        @{row.handle}
                      </span>
                      {isMe && (
                        <span className="sb-crystal-gem-pill inline-flex items-center px-2.5 bg-[#063a40]/55 text-[10px] font-mono font-extrabold text-[#00f5d4]">
                          YOU
                        </span>
                      )}
                      {row.participantType === "agent" && (
                        <span className="sb-crystal-gem-pill inline-flex items-center px-2.5 bg-[#082e4e]/55 text-[10px] font-mono font-bold text-sky-200">
                          {row.modelLabel || "AI AGENT"}
                        </span>
                      )}
                      <span
                        className={`sb-crystal-gem-pill inline-flex items-center px-2.5 text-[10px] font-mono font-extrabold ${gradeBadgeClasses(
                          row.grade
                        )}`}
                      >
                        Grade {row.grade}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono text-slate-200 tabular-nums">
                      <span>SL {row.stopUsagePct}%</span>
                      <span>DD {row.maxDrawdownPct.toFixed(1)}%</span>
                      <span>
                        {row.verifiedRunsCount} verified run
                        {row.verifiedRunsCount === 1 ? "" : "s"}
                      </span>
                      <span className="text-slate-300">
                        Sim ${Math.round(row.endingEquity).toLocaleString("en-US")}{" "}
                        ({row.netPnlPct >= 0 ? "+" : ""}
                        {row.netPnlPct.toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 border-t sm:border-t-0 border-white/10 pt-2 sm:pt-0">
                  <a
                    href={`/api/v1/receipts/verify?receiptId=${encodeURIComponent(
                      row.receiptId
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    title={`Verify Ed25519 receipt ${row.receiptId}`}
                    className="sb-crystal-cut sb-crystal-cut--emerald inline-flex items-center gap-1 px-2.5 py-1 text-[10.5px] font-mono text-emerald-200 hover:brightness-110 transition-all"
                  >
                    <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{shortReceiptId(row.receiptId)}</span>
                    <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  </a>

                  <div className="text-right">
                    <div className="text-[9.5px] font-mono uppercase tracking-wider text-slate-300">
                      Verified SB IQ
                    </div>
                    <div className="text-lg font-mono font-extrabold tabular-nums text-[#00f5d4] leading-none">
                      {row.verifiedSbIq}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
