import React, { useState, useMemo } from "react";
import { ExternalLink, AlertCircle } from "lucide-react";
import { CrystalFacetsOverlay } from "../ui/CrystalSlab";

export type SmartMoneySource = "13f" | "insider" | "congress";

export type SmartMoneyAction =
  | "BUY"
  | "ADD"
  | "SELL"
  | "TRIM"
  | "NEW"
  | "EXITED"
  | "UNCHANGED"
  | "HELD";

export interface SmartMoneyRow {
  id: string;
  source: SmartMoneySource;
  who: string;
  roleOrChamber?: string;
  action: SmartMoneyAction;
  sizeDisplay: string;
  changeLabel?: string;
  dateIso: string;
  timestampMs: number;
  valueUsd?: number | null;
  sourceUrl?: string;
}

export interface CongressChamberStatus {
  house: "available" | "unavailable";
  senate: "available" | "unavailable";
}

export interface DossierTrackedSourceStatus {
  status: "fresh" | "delayed" | "unavailable";
  last_successful_fetch?: string | null;
  data_age_seconds?: number | null;
  chamberStatus?: "available" | "unavailable";
}

export interface SmartMoneySourceStatuses {
  sec_13f?: DossierTrackedSourceStatus;
  form4_insider?: DossierTrackedSourceStatus;
  house_disclosures?: DossierTrackedSourceStatus;
  senate_disclosures?: DossierTrackedSourceStatus;
}

interface DossierSmartMoneyBlockProps {
  rows: SmartMoneyRow[];
  loading: boolean;
  chamberStatus: CongressChamberStatus | null;
  sourceNotices: Partial<Record<SmartMoneySource, string>>;
  sourceStatuses?: SmartMoneySourceStatuses | null;
  trackedFundsTotal?: number;
  institutionalHolderCount?: number;
}

type FilterMode = "all" | SmartMoneySource;

/**
 * Determine honest 13F position badge from actual changeType and changePercent.
 * A position with changePercent === 0 ("Change vs prior +0%") must NEVER carry a BUY or ADD badge.
 */
export function resolve13fAction(
  changeType?: string | null,
  changePercent?: number | null
): SmartMoneyAction {
  const hasNumChange = typeof changePercent === "number" && Number.isFinite(changePercent);
  const upper = String(changeType || "")
    .trim()
    .toUpperCase();

  // Explicit exit always wins
  if (
    upper === "EXITED" ||
    upper === "EXIT" ||
    upper === "SOLD_OUT" ||
    upper === "SOLD OUT"
  ) {
    return "EXITED";
  }

  // Zero numeric change must NEVER be labeled BUY/ADD/SELL/TRIM
  if (hasNumChange && changePercent === 0) {
    return "UNCHANGED";
  }

  if (upper === "NEW" || upper === "NEW BUY" || upper === "NEW POSITION") {
    return "NEW";
  }

  if (upper === "UNCHANGED" || upper === "HOLD" || upper === "NO CHANGE") {
    return "UNCHANGED";
  }

  if (upper === "INCREASED" || upper === "ADDED" || upper === "ADD") {
    return hasNumChange && changePercent! < 0 ? "TRIM" : "ADD";
  }

  if (upper === "BUY") {
    return hasNumChange && changePercent! < 0 ? "SELL" : "BUY";
  }

  if (
    upper === "DECREASED" ||
    upper === "REDUCED" ||
    upper === "TRIMMED" ||
    upper === "TRIM"
  ) {
    return hasNumChange && changePercent! > 0 ? "ADD" : "TRIM";
  }

  if (upper === "SELL" || upper === "SOLD") {
    return hasNumChange && changePercent! > 0 ? "BUY" : "SELL";
  }

  // Fallback purely from numeric delta when changeType is absent
  if (hasNumChange) {
    if (changePercent! > 0) return "ADD";
    if (changePercent! < 0) return "TRIM";
    return "UNCHANGED";
  }

  // Position snapshot with no prior-quarter delta reported
  return "HELD";
}

function isSafeHttpUrl(url?: string | null): url is string {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  return trimmed.startsWith("https://") || trimmed.startsWith("http://");
}

function formatRowDate(raw?: string): string {
  if (!raw) return "—";
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00Z` : raw;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatChamberStatusNotice(status: CongressChamberStatus | null): string | null {
  if (!status) return null;
  const houseDown = status.house === "unavailable";
  const senateDown = status.senate === "unavailable";
  if (houseDown && senateDown) return "House and Senate disclosures delayed.";
  if (senateDown) return "Senate disclosures delayed.";
  if (houseDown) return "House disclosures delayed.";
  return null;
}

function formatAgeSuffix(ageSec?: number | null): string {
  if (typeof ageSec !== "number" || !Number.isFinite(ageSec) || ageSec < 0) return "";
  if (ageSec < 60) return " (updated <1 min ago)";
  if (ageSec < 3600) return ` (last updated ${Math.floor(ageSec / 60)} min ago)`;
  return ` (last updated ${Math.floor(ageSec / 3600)}h ago)`;
}

function formatTrackedSourceStatusNotice(
  name: string,
  entry?: DossierTrackedSourceStatus
): string | null {
  if (!entry || entry.status === "fresh") return null;
  if (entry.status === "delayed") {
    return `${name} delayed${formatAgeSuffix(entry.data_age_seconds)}.`;
  }
  if (!entry.last_successful_fetch) {
    return `${name} unavailable (not yet fetched).`;
  }
  return `${name} unavailable.`;
}

const SOURCE_BADGE_LABELS: Record<SmartMoneySource, string> = {
  "13f": "13F",
  insider: "Form 4",
  congress: "PTR",
};

function getActionBadgeClasses(action: SmartMoneyAction): string {
  switch (action) {
    case "BUY":
    case "ADD":
    case "NEW":
      return "bg-[#00ff9d]/15 text-[#00ff9d] border-[#00ff9d]/50";
    case "SELL":
    case "TRIM":
    case "EXITED":
      return "bg-rose-500/15 text-rose-200 border-rose-400/50";
    case "UNCHANGED":
    case "HELD":
    default:
      return "bg-[#08263e]/48 text-cyan-100/90 border-[#88eeff]/35";
  }
}

export const DossierSmartMoneyBlock: React.FC<DossierSmartMoneyBlockProps> = ({
  rows,
  loading,
  chamberStatus,
  sourceNotices,
  sourceStatuses,
  trackedFundsTotal,
  institutionalHolderCount,
}) => {
  const [filter, setFilter] = useState<FilterMode>("all");

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    // Newest filing/trade date first, tie-break by position dollar value descending
    copy.sort((a, b) => {
      const dateDiff = b.timestampMs - a.timestampMs;
      if (dateDiff !== 0) return dateDiff;
      return (b.valueUsd ?? 0) - (a.valueUsd ?? 0);
    });
    return copy;
  }, [rows]);

  const counts = useMemo(() => {
    let f13 = 0;
    let insider = 0;
    let congress = 0;
    for (const r of sortedRows) {
      if (r.source === "13f") f13++;
      else if (r.source === "insider") insider++;
      else if (r.source === "congress") congress++;
    }
    return { all: sortedRows.length, "13f": f13, insider, congress };
  }, [sortedRows]);

  const visibleRows = useMemo(() => {
    if (filter === "all") return sortedRows;
    return sortedRows.filter((r) => r.source === filter);
  }, [sortedRows, filter]);

  const effectiveChamberStatus: CongressChamberStatus | null = useMemo(() => {
    if (chamberStatus) return chamberStatus;
    const houseStatus = sourceStatuses?.house_disclosures?.chamberStatus;
    const senateStatus = sourceStatuses?.senate_disclosures?.chamberStatus;
    if (houseStatus && senateStatus) {
      return { house: houseStatus, senate: senateStatus };
    }
    return null;
  }, [chamberStatus, sourceStatuses]);

  const chamberNotice = formatChamberStatusNotice(effectiveChamberStatus);

  // Notices relevant to current filter selection — shown when a source failed, is delayed, or is unavailable
  const activeNotices = useMemo(() => {
    const msgs: string[] = [];
    if (filter === "all" || filter === "congress") {
      if (chamberNotice) {
        msgs.push(chamberNotice);
      } else if (sourceNotices.congress) {
        msgs.push(sourceNotices.congress);
      } else {
        const houseMsg = formatTrackedSourceStatusNotice(
          "House disclosures",
          sourceStatuses?.house_disclosures
        );
        const senateMsg = formatTrackedSourceStatusNotice(
          "Senate disclosures",
          sourceStatuses?.senate_disclosures
        );
        if (houseMsg) msgs.push(houseMsg);
        if (senateMsg) msgs.push(senateMsg);
      }
    }
    if (filter === "all" || filter === "insider") {
      if (sourceNotices.insider) {
        msgs.push(sourceNotices.insider);
      } else {
        const insiderMsg = formatTrackedSourceStatusNotice(
          "Form 4 insider trades",
          sourceStatuses?.form4_insider
        );
        if (insiderMsg) msgs.push(insiderMsg);
      }
    }
    if (filter === "all" || filter === "13f") {
      if (sourceNotices["13f"]) {
        msgs.push(sourceNotices["13f"]);
      } else {
        const f13Msg = formatTrackedSourceStatusNotice(
          "13F institutional holdings",
          sourceStatuses?.sec_13f
        );
        if (f13Msg) msgs.push(f13Msg);
      }
    }
    return msgs;
  }, [filter, chamberNotice, sourceNotices, sourceStatuses]);

  const effective13fCount =
    typeof institutionalHolderCount === "number" ? institutionalHolderCount : counts["13f"];

  const trackedHolderSummary = useMemo(() => {
    if (loading || sourceNotices["13f"]) return null;
    if (filter !== "all" && filter !== "13f") return null;
    if (effective13fCount <= 0 && !trackedFundsTotal) return null;
    const holderWord = effective13fCount === 1 ? "tracked holder" : "tracked holders";
    if (trackedFundsTotal && trackedFundsTotal > 0) {
      return `${effective13fCount} ${holderWord} (of ${trackedFundsTotal} tracked 13F funds)`;
    }
    return `${effective13fCount} ${holderWord}`;
  }, [loading, sourceNotices, filter, effective13fCount, trackedFundsTotal]);

  const filterPills: Array<{ id: SmartMoneySource; label: string }> = [
    { id: "13f", label: "Institutions (13F)" },
    { id: "insider", label: "Insiders (Form 4)" },
    { id: "congress", label: "Congress (PTR disclosures)" },
  ];

  const handleTogglePill = (sourceId: SmartMoneySource) => {
    setFilter((prev) => (prev === sourceId ? "all" : sourceId));
  };

  return (
    <section
      aria-labelledby="dossier-smart-money-heading"
      className="sb-arena-crystal-panel sb-accent-teal relative p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#88eeff]/18 pb-3.5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3
              id="dossier-smart-money-heading"
              className="text-sm font-display font-bold uppercase tracking-wider text-[#ecfdff]"
            >
              Smart Money
            </h3>
            {trackedHolderSummary && (
              <span className="inline-flex items-center px-2.5 py-0.5 text-[10px] font-mono leading-snug text-cyan-100 border border-[#88eeff]/35 bg-[#08263e]/48">
                {trackedHolderSummary}
              </span>
            )}
          </div>
          <p className="text-xs font-sans text-cyan-100/75">
            Unified ledger of institutional, insider, and congressional activity, newest first.
          </p>
        </div>

        {/* Filter Crystal Controls */}
        <div
          role="group"
          aria-label="Filter Smart Money sources"
          className="flex items-center gap-1.5 flex-wrap"
        >
          <button
            type="button"
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
            className={`sb-crystal-slab sb-crystal-slab--interactive relative min-h-[40px] px-3.5 py-1 text-[11px] font-mono font-bold transition-all cursor-pointer ${
              filter === "all"
                ? "sb-crystal-slab--cyan text-white"
                : "sb-crystal-slab--diamond text-cyan-100/80 hover:text-white"
            }`}
          >
            <CrystalFacetsOverlay />
            <span className="relative z-10">All ({counts.all})</span>
          </button>
          {filterPills.map((pill) => {
            const active = filter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleTogglePill(pill.id)}
                className={`sb-crystal-slab sb-crystal-slab--interactive relative min-h-[40px] px-3.5 py-1 text-[11px] font-mono font-bold transition-all cursor-pointer ${
                  active
                    ? "sb-crystal-slab--cyan text-white"
                    : "sb-crystal-slab--diamond text-cyan-100/80 hover:text-white"
                }`}
              >
                <CrystalFacetsOverlay />
                <span className="relative z-10">{pill.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Plain chamberStatus / real source-failure notices (strict sapphire crystal, zero amber) */}
      {!loading && activeNotices.length > 0 && (
        <div
          role="status"
          className="sb-crystal-cut sb-crystal-cut--sapphire px-3.5 py-2.5 flex items-start gap-2 text-xs font-sans text-sky-100"
        >
          <AlertCircle className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {activeNotices.map((msg, i) => (
              <p key={i}>{msg}</p>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div
          aria-label="Loading Smart Money ledger"
          className="space-y-2 animate-pulse"
        >
          {[0, 1, 2].map((i) => (
            <div key={i} className="sb-crystal-cut sb-crystal-cut--diamond p-3 flex items-center justify-between gap-4">
              <div className="h-4 w-48 bg-cyan-950/70" />
              <div className="h-4 w-24 bg-cyan-950/50" />
            </div>
          ))}
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="sb-crystal-cut sb-crystal-cut--diamond py-5 px-4 text-center space-y-1.5">
          <p className="text-sm font-sans text-white">No recent trades</p>
          {activeNotices.length > 0 && (
            <p className="text-xs font-mono text-sky-200">
              Source status: {activeNotices.join(" ")}
            </p>
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {visibleRows.map((row) => (
            <li
              key={row.id}
              className="sb-crystal-cut sb-crystal-cut--diamond px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4"
            >
              {/* Who + source tag */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs sm:text-sm font-sans font-semibold text-white truncate">
                    {row.who}
                  </span>
                  <span className="sb-crystal-gem-pill px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-[#08263e]/48 border border-[#88eeff]/35 text-cyan-200 shrink-0">
                    {SOURCE_BADGE_LABELS[row.source]}
                  </span>
                </div>
                {(row.roleOrChamber || row.changeLabel) && (
                  <p className="text-[11px] font-sans text-cyan-100/70 truncate mt-0.5">
                    {[row.roleOrChamber, row.changeLabel].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>

              {/* Action, Size / Disclosed Range, Date */}
              <div className="flex items-center gap-3 sm:gap-3.5 shrink-0 text-xs font-mono tabular-nums-strict flex-wrap">
                <span
                  className={`sb-crystal-gem-pill px-2.5 py-0.5 text-[10px] font-bold uppercase border ${getActionBadgeClasses(row.action)}`}
                >
                  {row.action}
                </span>

                <span className="text-white font-semibold min-w-[110px] sm:text-right">
                  {row.sizeDisplay}
                </span>

                <span className="text-cyan-100/70 min-w-[84px] sm:text-right">
                  {formatRowDate(row.dateIso)}
                </span>

                {isSafeHttpUrl(row.sourceUrl) && (
                  <a
                    href={row.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`View filing for ${row.who}`}
                    className="inline-flex items-center justify-center w-8 h-8 border border-[#88eeff]/35 bg-[#08263e]/48 text-cyan-200 hover:text-white hover:border-[#00f5d4]/70 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
