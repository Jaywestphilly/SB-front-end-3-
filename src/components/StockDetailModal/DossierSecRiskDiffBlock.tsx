import React from "react";
import { ExternalLink } from "lucide-react";
import { CrystalFacetsOverlay } from "../ui/CrystalSlab";

export type SecDiffStatus = "computed" | "unchanged" | "unavailable";

export interface RiskDiffItem {
  title: string;
  snippet?: string;
  text?: string;
  priorSnippet?: string;
}

export interface SecRiskDiffData {
  diffStatus: SecDiffStatus;
  filingType?: string;
  filedDate?: string;
  filingUrl?: string | null;
  priorFilingType?: string;
  priorFiledDate?: string;
  riskFactorsStatus?: string;
  riskDelta?: {
    added?: number;
    removed?: number;
    changed?: number;
    netNewRisks?: number;
    churnPct?: number;
    sectionLengthChangePct?: number;
    headline?: string;
  } | null;
  added: RiskDiffItem[];
  removed: RiskDiffItem[];
  changed: RiskDiffItem[];
  latestFilingFallback?: {
    filingType?: string;
    filingDate?: string;
    sourceUrl?: string;
  } | null;
}

interface DossierSecRiskDiffBlockProps {
  ticker: string;
  data: SecRiskDiffData | null;
  loading: boolean;
}

function isSafeHttpUrl(url?: string | null): url is string {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  return trimmed.startsWith("https://") || trimmed.startsWith("http://");
}

function formatFilingDate(raw?: string): string {
  if (!raw) return "";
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

export const DossierSecRiskDiffBlock: React.FC<DossierSecRiskDiffBlockProps> = ({
  ticker,
  data,
  loading,
}) => {
  const added = data?.added || [];
  const removed = data?.removed || [];
  const changed = data?.changed || [];
  const diffStatus: SecDiffStatus = data?.diffStatus ?? "unavailable";

  const rawFilingUrl = data?.filingUrl || data?.latestFilingFallback?.sourceUrl || null;
  const filingUrl = isSafeHttpUrl(rawFilingUrl) ? rawFilingUrl : null;
  const filingForm =
    data?.filingType || data?.latestFilingFallback?.filingType || "SEC Filing";
  const filingDateRaw =
    data?.filedDate || data?.latestFilingFallback?.filingDate || "";
  const filingDateLabel = formatFilingDate(filingDateRaw);

  const hasRiskDelta = Boolean(
    data?.riskDelta &&
      (typeof data.riskDelta.added === "number" ||
        typeof data.riskDelta.removed === "number" ||
        typeof data.riskDelta.changed === "number" ||
        typeof data.riskDelta.netNewRisks === "number")
  );

  return (
    <section
      aria-labelledby="dossier-sec-diff-heading"
      className="sb-arena-crystal-panel sb-accent-teal relative p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-3 flex-wrap border-b border-[#88eeff]/18 pb-3.5">
        <div className="space-y-1 min-w-0">
          <h3
            id="dossier-sec-diff-heading"
            className="text-sm font-display font-bold uppercase tracking-wider text-[#ecfdff]"
          >
            SEC Risk Diff
          </h3>
          {data?.riskDelta?.headline && diffStatus !== "unavailable" && (
            <p className="text-xs font-sans text-cyan-100/80">
              {data.riskDelta.headline}
            </p>
          )}
        </div>

        {filingUrl && (
          <a
            href={filingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive relative inline-flex items-center gap-1.5 min-h-[42px] px-4 py-1.5 text-xs font-mono font-bold text-[#c7ffff] hover:text-white shrink-0"
          >
            <CrystalFacetsOverlay />
            <span className="relative z-10">
              {filingForm}
              {filingDateLabel ? ` · ${filingDateLabel}` : ""}
            </span>
            <ExternalLink className="relative z-10 w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {loading ? (
        <div
          aria-label="Loading SEC risk diff"
          className="space-y-2.5 animate-pulse py-2"
        >
          <div className="h-4 w-2/3 bg-cyan-950/70" />
          <div className="h-4 w-1/2 bg-cyan-950/50" />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Display riskDelta whenever the data provides one */}
          {hasRiskDelta && data?.riskDelta && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums-strict">
              {typeof data.riskDelta.added === "number" && (
                <span className="sb-crystal-gem-pill px-2.5 py-0.5 border border-rose-400/50 bg-rose-500/15 text-rose-200 font-bold">
                  +{data.riskDelta.added} Added
                </span>
              )}
              {typeof data.riskDelta.removed === "number" && (
                <span className="sb-crystal-gem-pill px-2.5 py-0.5 border border-[#00ff9d]/50 bg-[#00ff9d]/15 text-[#00ff9d] font-bold">
                  -{data.riskDelta.removed} Removed
                </span>
              )}
              {typeof data.riskDelta.changed === "number" && (
                <span className="sb-crystal-gem-pill px-2.5 py-0.5 border border-cyan-300/50 bg-cyan-500/15 text-cyan-100 font-bold">
                  ~{data.riskDelta.changed} Changed
                </span>
              )}
              {typeof data.riskDelta.netNewRisks === "number" && (
                <span className="text-cyan-100/70 ml-1">
                  Net{" "}
                  {data.riskDelta.netNewRisks > 0
                    ? `+${data.riskDelta.netNewRisks}`
                    : data.riskDelta.netNewRisks}{" "}
                  risks vs prior {data.priorFilingType || filingForm}
                  {data.priorFiledDate
                    ? ` (${formatFilingDate(data.priorFiledDate)})`
                    : ""}
                </span>
              )}
            </div>
          )}

          {diffStatus === "unavailable" ? (
            <div className="sb-crystal-cut sb-crystal-cut--diamond px-3.5 py-3 space-y-1.5">
              <p className="text-sm font-sans text-white">
                Risk diff unavailable for the latest filing.
              </p>
              {filingUrl && (
                <p className="text-xs font-sans text-cyan-100/75">
                  Review the latest {filingForm}
                  {filingDateLabel ? ` (${filingDateLabel})` : ""} directly on SEC EDGAR above.
                </p>
              )}
            </div>
          ) : diffStatus === "unchanged" ? (
            <div className="sb-crystal-cut sb-crystal-cut--diamond px-3.5 py-3 space-y-1.5">
              <p className="text-sm font-sans text-white">
                Risk factors unchanged vs prior filing.
              </p>
              {data?.priorFiledDate && (
                <p className="text-xs font-sans text-cyan-100/75">
                  Compared latest {filingForm}
                  {filingDateLabel ? ` (${filingDateLabel})` : ""} against prior{" "}
                  {data.priorFilingType || filingForm} ({formatFilingDate(data.priorFiledDate)}).
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Added Risk Factors */}
              {added.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-rose-300">
                    Added Risk Factors ({added.length})
                  </h4>
                  <ul className="space-y-2">
                    {added.map((item, idx) => (
                      <li
                        key={`added-${ticker}-${idx}`}
                        className="sb-crystal-cut sb-crystal-cut--crimson p-3 space-y-1"
                      >
                        <p className="text-xs font-sans font-semibold text-white">
                          {item.title}
                        </p>
                        {(item.snippet || item.text) && (
                          <p className="text-xs font-sans text-slate-200/90 leading-relaxed">
                            {item.snippet || item.text}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Changed Risk Factors */}
              {changed.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-cyan-200">
                    Changed Risk Factors ({changed.length})
                  </h4>
                  <ul className="space-y-2">
                    {changed.map((item, idx) => (
                      <li
                        key={`changed-${ticker}-${idx}`}
                        className="sb-crystal-cut sb-crystal-cut--cyan p-3 space-y-1"
                      >
                        <p className="text-xs font-sans font-semibold text-white">
                          {item.title}
                        </p>
                        {(item.snippet || item.text) && (
                          <p className="text-xs font-sans text-slate-200/90 leading-relaxed">
                            {item.snippet || item.text}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Removed Risk Factors */}
              {removed.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#00ff9d]">
                    Removed Risk Factors ({removed.length})
                  </h4>
                  <ul className="space-y-2">
                    {removed.map((item, idx) => (
                      <li
                        key={`removed-${ticker}-${idx}`}
                        className="sb-crystal-cut sb-crystal-cut--emerald p-3 space-y-1"
                      >
                        <p className="text-xs font-sans font-semibold text-white">
                          {item.title}
                        </p>
                        {(item.snippet || item.text) && (
                          <p className="text-xs font-sans text-slate-200/90 leading-relaxed">
                            {item.snippet || item.text}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
