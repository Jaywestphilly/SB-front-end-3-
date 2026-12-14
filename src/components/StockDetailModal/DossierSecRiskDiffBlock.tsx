import React from "react";
import { ExternalLink } from "lucide-react";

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
      className="border border-[#00f5d4]/25 bg-[#04141d]/70 p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-4 flex-wrap border-b border-[#00f5d4]/15 pb-3.5">
        <div className="space-y-1">
          <h3
            id="dossier-sec-diff-heading"
            className="text-sm font-display font-bold uppercase tracking-wider text-[#e6fbff]"
          >
            SEC Risk Diff
          </h3>
          {data?.riskDelta?.headline && diffStatus !== "unavailable" && (
            <p className="text-xs font-sans text-slate-300">
              {data.riskDelta.headline}
            </p>
          )}
        </div>

        {filingUrl && (
          <a
            href={filingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-[#00f5d4] hover:text-white transition-colors shrink-0"
          >
            <span>
              {filingForm}
              {filingDateLabel ? ` · ${filingDateLabel}` : ""}
            </span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {loading ? (
        <div
          aria-label="Loading SEC risk diff"
          className="space-y-2.5 animate-pulse py-2"
        >
          <div className="h-4 w-2/3 bg-slate-700/40" />
          <div className="h-4 w-1/2 bg-slate-800/50" />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Display riskDelta whenever the data provides one */}
          {hasRiskDelta && data?.riskDelta && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums-strict">
              {typeof data.riskDelta.added === "number" && (
                <span className="px-2 py-0.5 border border-rose-500/40 bg-rose-500/12 text-rose-300 font-bold">
                  +{data.riskDelta.added} Added
                </span>
              )}
              {typeof data.riskDelta.removed === "number" && (
                <span className="px-2 py-0.5 border border-[#00ff9d]/40 bg-[#00ff9d]/12 text-[#00ff9d] font-bold">
                  -{data.riskDelta.removed} Removed
                </span>
              )}
              {typeof data.riskDelta.changed === "number" && (
                <span className="px-2 py-0.5 border border-amber-400/40 bg-amber-500/12 text-amber-300 font-bold">
                  ~{data.riskDelta.changed} Changed
                </span>
              )}
              {typeof data.riskDelta.netNewRisks === "number" && (
                <span className="text-slate-400 ml-1">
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
            <div className="py-3 space-y-1.5">
              <p className="text-sm font-sans text-slate-200">
                Risk diff unavailable for the latest filing.
              </p>
              {filingUrl && (
                <p className="text-xs font-sans text-slate-400">
                  Review the latest {filingForm}
                  {filingDateLabel ? ` (${filingDateLabel})` : ""} directly on SEC EDGAR above.
                </p>
              )}
            </div>
          ) : diffStatus === "unchanged" ? (
            <div className="py-3 space-y-1.5">
              <p className="text-sm font-sans text-slate-200">
                Risk factors unchanged vs prior filing.
              </p>
              {data?.priorFiledDate && (
                <p className="text-xs font-sans text-slate-400">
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
                        className="p-3 bg-[#020810]/85 border-l-2 border-rose-400 space-y-1"
                      >
                        <p className="text-xs font-sans font-semibold text-white">
                          {item.title}
                        </p>
                        {(item.snippet || item.text) && (
                          <p className="text-xs font-sans text-slate-300 leading-relaxed">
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
                  <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300">
                    Changed Risk Factors ({changed.length})
                  </h4>
                  <ul className="space-y-2">
                    {changed.map((item, idx) => (
                      <li
                        key={`changed-${ticker}-${idx}`}
                        className="p-3 bg-[#020810]/85 border-l-2 border-amber-400 space-y-1"
                      >
                        <p className="text-xs font-sans font-semibold text-white">
                          {item.title}
                        </p>
                        {(item.snippet || item.text) && (
                          <p className="text-xs font-sans text-slate-300 leading-relaxed">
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
                        className="p-3 bg-[#020810]/85 border-l-2 border-[#00ff9d] space-y-1"
                      >
                        <p className="text-xs font-sans font-semibold text-white">
                          {item.title}
                        </p>
                        {(item.snippet || item.text) && (
                          <p className="text-xs font-sans text-slate-300 leading-relaxed">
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
