import React, { useState, useMemo } from "react";
import { ExternalLink, AlertCircle } from "lucide-react";

export type SmartMoneySource = "13f" | "insider" | "congress";

export interface SmartMoneyRow {
  id: string;
  source: SmartMoneySource;
  who: string;
  roleOrChamber?: string;
  action: "Buy" | "Sell" | "Held";
  sizeDisplay: string;
  dateIso: string;
  timestampMs: number;
  sourceUrl?: string;
}

export interface CongressChamberStatus {
  house: "available" | "unavailable";
  senate: "available" | "unavailable";
}

interface DossierSmartMoneyBlockProps {
  rows: SmartMoneyRow[];
  loading: boolean;
  chamberStatus: CongressChamberStatus | null;
  sourceNotices: Partial<Record<SmartMoneySource, string>>;
}

type FilterMode = "all" | SmartMoneySource;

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

const SOURCE_BADGE_LABELS: Record<SmartMoneySource, string> = {
  "13f": "13F",
  insider: "Form 4",
  congress: "PTR",
};

export const DossierSmartMoneyBlock: React.FC<DossierSmartMoneyBlockProps> = ({
  rows,
  loading,
  chamberStatus,
  sourceNotices,
}) => {
  const [filter, setFilter] = useState<FilterMode>("all");

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => b.timestampMs - a.timestampMs);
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

  const chamberNotice = formatChamberStatusNotice(chamberStatus);

  // Notices relevant to current filter selection
  const activeNotices = useMemo(() => {
    const msgs: string[] = [];
    if (filter === "all" || filter === "congress") {
      if (chamberNotice) {
        msgs.push(chamberNotice);
      } else if (sourceNotices.congress) {
        msgs.push(sourceNotices.congress);
      }
    }
    if ((filter === "all" || filter === "insider") && sourceNotices.insider) {
      msgs.push(sourceNotices.insider);
    }
    if ((filter === "all" || filter === "13f") && sourceNotices["13f"]) {
      msgs.push(sourceNotices["13f"]);
    }
    return msgs;
  }, [filter, chamberNotice, sourceNotices]);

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
      className="border border-[#00f5d4]/25 bg-[#04141d]/70 p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#00f5d4]/15 pb-3.5">
        <div className="space-y-0.5">
          <h3
            id="dossier-smart-money-heading"
            className="text-sm font-display font-bold uppercase tracking-wider text-[#e6fbff]"
          >
            Smart Money
          </h3>
          <p className="text-xs font-sans text-slate-400">
            Unified ledger of institutional, insider, and congressional activity, newest first.
          </p>
        </div>

        {/* Filter Pills */}
        <div
          role="group"
          aria-label="Filter Smart Money sources"
          className="flex items-center gap-1.5 flex-wrap"
        >
          <button
            type="button"
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
            className={`px-2.5 py-1 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
              filter === "all"
                ? "bg-[#00f5d4] text-slate-950 border-[#00f5d4]"
                : "bg-[#020810] text-slate-300 border-[#00f5d4]/25 hover:border-[#00f5d4]/60 hover:text-white"
            }`}
          >
            All ({counts.all})
          </button>
          {filterPills.map((pill) => {
            const active = filter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleTogglePill(pill.id)}
                className={`px-2.5 py-1 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#00f5d4] text-slate-950 border-[#00f5d4]"
                    : "bg-[#020810] text-slate-300 border-[#00f5d4]/25 hover:border-[#00f5d4]/60 hover:text-white"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Plain chamberStatus / feed availability notices */}
      {!loading && activeNotices.length > 0 && (
        <div
          role="status"
          className="px-3.5 py-2.5 bg-amber-950/35 border border-amber-500/35 flex items-start gap-2 text-xs font-sans text-amber-200"
        >
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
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
          className="divide-y divide-[#00f5d4]/12 animate-pulse"
        >
          {[0, 1, 2].map((i) => (
            <div key={i} className="py-3 flex items-center justify-between gap-4">
              <div className="h-4 w-48 bg-slate-700/40" />
              <div className="h-4 w-24 bg-slate-800/50" />
            </div>
          ))}
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="py-5 text-center">
          <p className="text-sm font-sans text-slate-300">No recent trades</p>
        </div>
      ) : (
        <ul className="divide-y divide-[#00f5d4]/14">
          {visibleRows.map((row) => (
            <li
              key={row.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4"
            >
              {/* Who + source tag */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs sm:text-sm font-sans font-semibold text-white truncate">
                    {row.who}
                  </span>
                  <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-[#020810] border border-[#00f5d4]/25 text-cyan-300 shrink-0">
                    {SOURCE_BADGE_LABELS[row.source]}
                  </span>
                </div>
                {row.roleOrChamber && (
                  <p className="text-[11px] font-sans text-slate-400 truncate mt-0.5">
                    {row.roleOrChamber}
                  </p>
                )}
              </div>

              {/* Action, Size / Disclosed Range, Date */}
              <div className="flex items-center gap-3 sm:gap-4 shrink-0 text-xs font-mono tabular-nums-strict flex-wrap">
                <span
                  className={`px-2 py-0.5 text-[11px] font-bold uppercase border ${
                    row.action === "Buy"
                      ? "bg-[#00ff9d]/12 text-[#00ff9d] border-[#00ff9d]/40"
                      : row.action === "Sell"
                        ? "bg-rose-500/12 text-rose-300 border-rose-500/40"
                        : "bg-slate-800/70 text-slate-300 border-slate-600/50"
                  }`}
                >
                  {row.action}
                </span>

                <span className="text-slate-100 font-semibold min-w-[110px] sm:text-right">
                  {row.sizeDisplay}
                </span>

                <span className="text-slate-400 min-w-[84px] sm:text-right">
                  {formatRowDate(row.dateIso)}
                </span>

                {row.sourceUrl && (
                  <a
                    href={row.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`View filing for ${row.who}`}
                    className="text-cyan-400 hover:text-white transition-colors"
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
