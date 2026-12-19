import React from "react";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Calendar,
  FileText,
  GraduationCap,
  PlaySquare,
  Sparkles,
  Terminal,
  TrendingUp,
} from "lucide-react";
import type { ViewTab } from "../../types";
import { triggerHaptic } from "../../utils/haptics";
import {
  EDUCATION_HUB_LAST_UPDATED_LABEL,
  EDUCATION_TRACKS,
  type EducationTrackMeta,
} from "./educationCatalog";

interface EducationHubProps {
  onSelectTab: (tab: ViewTab) => void;
}

const isPlainLeftClick = (e: React.MouseEvent<HTMLAnchorElement>) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

function getTrackIcon(id: string): React.ElementType {
  switch (id) {
    case "ai_basics":
      return Sparkles;
    case "ai_glossary":
      return BookOpen;
    case "terminal_guide":
      return Terminal;
    case "investopedia":
      return TrendingUp;
    case "small_business":
      return Briefcase;
    case "playbooks":
      return FileText;
    case "youtube":
      return PlaySquare;
    case "mit_courses":
    default:
      return GraduationCap;
  }
}

const AI_BASICS_LESSON_OUTLINE: readonly string[] = [
  "1. What AI Actually Is, and What It Is Not",
  "2. The Tools That Matter",
  "3. Prompting Basics",
  "4. Agents Explained",
  "5. Safety and Money",
];

export const EducationHub: React.FC<EducationHubProps> = ({ onSelectTab }) => {
  const featuredTrack = EDUCATION_TRACKS.find((t) => t.featured) ?? EDUCATION_TRACKS[0];
  const secondaryTracks = EDUCATION_TRACKS.filter((t) => t.id !== featuredTrack.id);
  const [selectedTrackId, setSelectedTrackId] = React.useState<string>(featuredTrack.id);

  const selectedTrack =
    EDUCATION_TRACKS.find((t) => t.id === selectedTrackId) ?? featuredTrack;
  const SelectedIcon = getTrackIcon(selectedTrack.id);

  const handleNavigate = (e: React.MouseEvent<HTMLAnchorElement>, track: EducationTrackMeta) => {
    if (!isPlainLeftClick(e)) return;
    e.preventDefault();
    triggerHaptic("selection");
    onSelectTab(track.tab);
  };

  return (
    <div className="sb-fold-container max-w-5xl min-[900px]:max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8 min-w-0">
      {/* Header */}
      <header className="space-y-3 border-b border-[#00f5d4]/20 pb-6 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#00f5d4]">
            <GraduationCap className="w-4 h-4 shrink-0" />
            <span>Stock Bloc Education Hub</span>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400">
            <Calendar className="w-3.5 h-3.5 text-[#00f5d4]/70 shrink-0" />
            <span>Last updated: {EDUCATION_HUB_LAST_UPDATED_LABEL}</span>
          </div>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight break-words">
          Stock Bloc Education
        </h1>
        <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed break-words">
          Plain-language learning tracks for getting started with AI, reading financial filings,
          using the Stock Bloc terminal, and exploring verified open university lectures. No signup
          or paywall required.
        </p>
      </header>

      {/* Two-Pane Layout on Wide / Unfolded / 2-Segment Screens: Track List Left, Lesson Content Right */}
      <div
        data-testid="education-two-pane"
        className="sb-fold-two-pane sb-fold-two-pane--weighted"
      >
        {/* Left Pane: Track List */}
        <div
          data-testid="education-track-list-pane"
          className="sb-fold-pane-left space-y-6"
        >
          {/* Featured First Track: Start Here: AI Basics */}
          <section aria-labelledby="featured-track-heading" className="min-w-0">
            <a
              href={featuredTrack.path}
              onMouseEnter={() => setSelectedTrackId(featuredTrack.id)}
              onFocus={() => setSelectedTrackId(featuredTrack.id)}
              onClick={(e) => handleNavigate(e, featuredTrack)}
              className={`sb-terminal-frame sb-terminal-card-interactive sb-accent-teal group block p-5 sm:p-7 min-w-0 ${
                selectedTrack.id === featuredTrack.id ? "!border-[#00f5d4]/75" : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#00f5d4]/15 border border-[#00f5d4]/40 text-[11px] font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  {featuredTrack.badge}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  Last updated: {featuredTrack.lastUpdatedLabel}
                </span>
              </div>

              <h2
                id="featured-track-heading"
                className="text-xl sm:text-2xl font-bold text-white group-hover:text-[#00f5d4] transition-colors mb-2 break-words"
              >
                {featuredTrack.title}
              </h2>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl mb-5 break-words">
                {featuredTrack.description}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-5 text-xs font-mono text-slate-300">
                <div className="bg-black/45 border border-[#00f5d4]/25 px-3 py-2">
                  5 ordered lessons &bull; plain English
                </div>
                <div className="bg-black/45 border border-[#00f5d4]/25 px-3 py-2">
                  6 tool categories &bull; 3 copyable prompts
                </div>
                <div className="bg-black/45 border border-[#00f5d4]/25 px-3 py-2">
                  One 10-minute exercise per lesson
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#00f5d4]/20">
                <span className="text-xs font-mono text-slate-400 break-all">
                  {featuredTrack.path}
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm font-mono font-semibold text-[#00f5d4] group-hover:translate-x-0.5 transition-transform">
                  <span>{featuredTrack.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </span>
              </div>
            </a>

            {/* Free Sample Payload Callout for AI Basics Readers */}
            <a
              href="/api/v1/intelligence/verdict/sample"
              target="_blank"
              rel="noopener noreferrer"
              className="sb-terminal-card sb-terminal-card-interactive sb-accent-teal group mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 min-w-0"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 bg-[#00f5d4]/15 border border-[#00f5d4]/40 text-[#00f5d4] font-bold">
                    Free Live Example
                  </span>
                  <code className="text-[11px] font-mono text-slate-400 break-all">
                    /api/v1/intelligence/verdict/sample
                  </code>
                </div>
                <h3 className="text-sm sm:text-base font-semibold text-white group-hover:text-[#00f5d4] transition-colors break-words">
                  See What an AI Agent Receives: Free Ticker Verdict Sample
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed max-w-2xl break-words">
                  Reading Lesson 4 in AI Basics? Open a real sample JSON response showing an A-F grade,
                  evidence reasons, source freshness flags, and a signed delivery receipt — free to
                  inspect with no account.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#00f5d4] shrink-0">
                <span>Inspect Sample JSON</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </a>
          </section>

          {/* All Other Education Tracks */}
          <section aria-labelledby="all-tracks-heading" className="space-y-4 min-w-0">
            <h2
              id="all-tracks-heading"
              className="text-xs font-mono uppercase tracking-[0.2em] text-slate-400"
            >
              More Learning Tracks
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {secondaryTracks.map((track) => {
                const Icon = getTrackIcon(track.id);
                const isSelected = selectedTrack.id === track.id;
                return (
                  <a
                    key={track.id}
                    href={track.path}
                    onMouseEnter={() => setSelectedTrackId(track.id)}
                    onFocus={() => setSelectedTrackId(track.id)}
                    onClick={(e) => handleNavigate(e, track)}
                    className={`sb-terminal-card sb-terminal-card-interactive sb-accent-teal group flex flex-col justify-between p-5 min-w-0 ${
                      isSelected ? "!border-[#00f5d4]/75" : ""
                    }`}
                  >
                    <div className="space-y-3 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="p-2 bg-[#00f5d4]/10 text-[#00f5d4] border border-[#00f5d4]/30 shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 bg-slate-950/90 border border-[#00f5d4]/30 text-slate-200 shrink-0">
                          {track.badge}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-white group-hover:text-[#00f5d4] transition-colors break-words">
                          {track.title}
                        </h3>
                        <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed break-words">
                          {track.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#00f5d4]/15 space-y-2 min-w-0">
                      <div className="text-[11px] font-mono text-slate-400">
                        Last updated: {track.lastUpdatedLabel}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs font-mono">
                        <span className="text-slate-500 truncate">{track.path}</span>
                        <span className="inline-flex items-center gap-1 text-[#00f5d4] shrink-0">
                          <span>{track.ctaLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </a>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Pane (wide / unfolded / 2 segments): Selected Track Lesson Content */}
        <aside
          aria-label="Selected track lesson preview"
          data-testid="education-lesson-pane"
          className="sb-fold-pane-right sb-fold-detail-pane"
        >
          <div className="sb-terminal-frame sb-accent-teal p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#00f5d4]/20">
              <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-[#00f5d4]">
                <SelectedIcon className="w-4 h-4 shrink-0" />
                <span>Lesson Preview</span>
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 bg-[#00f5d4]/12 border border-[#00f5d4]/35 text-[#00f5d4] font-bold">
                {selectedTrack.badge}
              </span>
            </div>

            <div className="space-y-2.5">
              <h2 className="text-xl font-bold text-white tracking-tight break-words">
                {selectedTrack.title}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed break-words">
                {selectedTrack.description}
              </p>
            </div>

            {selectedTrack.id === "ai_basics" && (
              <div className="space-y-2 pt-2 border-t border-[#00f5d4]/15">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Included Lessons
                </div>
                <ol className="space-y-2">
                  {AI_BASICS_LESSON_OUTLINE.map((lessonTitle) => (
                    <li
                      key={lessonTitle}
                      className="sb-terminal-card sb-accent-teal px-3.5 py-2.5 text-xs font-mono text-slate-200"
                    >
                      {lessonTitle}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="pt-3 border-t border-[#00f5d4]/20 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400">
                <span>{selectedTrack.path}</span>
                <span>Updated {selectedTrack.lastUpdatedLabel}</span>
              </div>

              <a
                href={selectedTrack.path}
                onClick={(e) => handleNavigate(e, selectedTrack)}
                className="w-full px-4 py-2.5 bg-[#00f5d4] hover:bg-[#38fff0] text-slate-950 font-mono text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2"
              >
                <span>{selectedTrack.ctaLabel}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </a>
            </div>
          </div>
        </aside>
      </div>

      {/* Advanced Track Link to AI Revolution Tools & Infrastructure */}
      <section aria-labelledby="advanced-track-heading" className="space-y-3 min-w-0 pt-2 border-t border-[#00f5d4]/15">
        <h2
          id="advanced-track-heading"
          className="text-xs font-mono uppercase tracking-[0.2em] text-slate-400"
        >
          Advanced Track
        </h2>
        <a
          href="/ai-revolution"
          onClick={(e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            triggerHaptic("selection");
            onSelectTab("ai_revolution");
          }}
          className="sb-terminal-card sb-terminal-card-interactive sb-accent-cyan group flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 min-w-0"
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 bg-cyan-950/70 border border-cyan-500/35 text-cyan-300">
                Advanced Track
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Last updated: December 15, 2026
              </span>
            </div>
            <h3 className="text-base font-semibold text-white group-hover:text-[#00f5d4] transition-colors break-words">
              AI Tools Directory, Prompt Engineering &amp; Infrastructure
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl break-words">
              Ready to go deeper after AI Basics? Explore curated AI tool categories, prompting frameworks, developer build guides, physical AI infrastructure models, and archived sector maps.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#00f5d4] shrink-0">
            <span>Open AI Tools Hub</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </a>

        <a
          href="/benchmark"
          onClick={(e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            triggerHaptic("selection");
            onSelectTab("benchmark");
          }}
          className="sb-terminal-card sb-terminal-card-interactive sb-accent-teal group flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 min-w-0"
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 bg-[#00f5d4]/15 border border-[#00f5d4]/40 text-[#00f5d4]">
                Value Bench V4
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Free to Run &bull; 64 Anonymized Real-Market Tasks &bull; Ed25519 Verified
              </span>
            </div>
            <h3 className="text-base font-semibold text-white group-hover:text-[#00f5d4] transition-colors break-words">
              The Stock Bloc Value Bench &amp; Verified Leaderboard
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl break-words">
              See how AI agents actually perform on point-in-time stocks, options, and crypto tasks
              after fees, slippage, drawdowns, and refusal traps — scored deterministically against
              buy-and-hold SPY and cash.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#00f5d4] shrink-0">
            <span>Open Value Bench</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </a>
      </section>
    </div>
  );
};

export default EducationHub;
