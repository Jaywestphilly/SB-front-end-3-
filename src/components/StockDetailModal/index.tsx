import React, { useState, useEffect, useMemo, useRef } from "react";
import { StockTicker, TimeFrame, PricePoint } from "../../types";
import { fetchWithPaywallHandling } from "../../utils/apiClient";
import { StockHeader } from "./StockHeader";
import { DossierPriceChart, DossierChartMeta } from "./DossierPriceChart";
import { DossierSbScoreBlock, SbScoreApiResponse } from "./DossierSbScoreBlock";
import {
  DossierSecRiskDiffBlock,
  RiskDiffItem,
  SecDiffStatus,
  SecRiskDiffData,
} from "./DossierSecRiskDiffBlock";
import {
  DossierSmartMoneyBlock,
  SmartMoneyRow,
  SmartMoneySource,
  SmartMoneySourceStatuses,
  CongressChamberStatus,
  resolve13fAction,
} from "./DossierSmartMoneyBlock";

interface StockDetailModalProps {
  stock: StockTicker | null;
  onClose: () => void;
  onTogglePin: (symbol: string) => void;
  onShare: (stock: StockTicker) => void;
  onOpenBloombergTerminal?: (stock: StockTicker) => void;
  onOpenBrokerages?: (stock: StockTicker) => void;
}

const CHART_FETCH_TIMEOUT_MS = 8000;
const DOSSIER_FETCH_TIMEOUT_MS = 16000;

function calculateRSI(
  priceList: number[],
  period = 14
): { rsi: number; status: "Oversold" | "Neutral" | "Overbought" } | null {
  if (!priceList || priceList.length < 2) {
    return null;
  }

  const effectivePeriod = Math.min(period, priceList.length - 1);
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= effectivePeriod; i++) {
    const diff = priceList[i] - priceList[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }

  let avgGain = gains / effectivePeriod;
  let avgLoss = losses / effectivePeriod;

  for (let i = effectivePeriod + 1; i < priceList.length; i++) {
    const diff = priceList[i] - priceList[i - 1];
    const currentGain = diff >= 0 ? diff : 0;
    const currentLoss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (effectivePeriod - 1) + currentGain) / effectivePeriod;
    avgLoss = (avgLoss * (effectivePeriod - 1) + currentLoss) / effectivePeriod;
  }

  let currentRSI = 50;
  if (avgGain === 0 && avgLoss === 0) currentRSI = 50;
  else if (avgLoss === 0) currentRSI = 100;
  else {
    const rs = avgGain / avgLoss;
    currentRSI = 100 - 100 / (1 + rs);
  }

  const finalRSI = Math.min(100, Math.max(0, Math.round(currentRSI * 10) / 10));
  const status: "Oversold" | "Neutral" | "Overbought" =
    finalRSI >= 70 ? "Overbought" : finalRSI <= 30 ? "Oversold" : "Neutral";

  return { rsi: finalRSI, status };
}

function parseDateToMs(raw?: string | null): number {
  if (!raw) return 0;
  const trimmed = String(raw).trim();
  if (!trimmed) return 0;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T12:00:00Z` : trimmed;
  const parsed = Date.parse(iso);
  if (!Number.isNaN(parsed)) return parsed;
  const qMatch =
    trimmed.match(/Q([1-4])\s*(\d{4})/i) || trimmed.match(/(\d{4})\s*Q([1-4])/i);
  if (qMatch) {
    const isQFirst = /^Q/i.test(trimmed);
    const quarter = Number(isQFirst ? qMatch[1] : qMatch[2]);
    const year = Number(isQFirst ? qMatch[2] : qMatch[1]);
    return Date.UTC(year, quarter * 3 - 1, 28);
  }
  return 0;
}

function formatCompactUsd(amount?: number | null): string | null {
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) return null;
  if (amount >= 1e9) return `$${(amount / 1e9).toFixed(2)}B`;
  if (amount >= 1e6) return `$${(amount / 1e6).toFixed(2)}M`;
  if (amount >= 1e3) return `$${(amount / 1e3).toFixed(1)}K`;
  return `$${amount.toFixed(0)}`;
}

function formatCompactShares(shares?: number | string | null): string | null {
  if (typeof shares === "string") {
    const trimmed = shares.trim();
    if (!trimmed) return null;
    if (/[a-zA-Z]/.test(trimmed)) return `${trimmed} shs`;
    const parsed = Number(trimmed.replace(/,/g, ""));
    if (Number.isFinite(parsed) && parsed > 0) return formatCompactShares(parsed);
    return trimmed;
  }
  if (typeof shares !== "number" || !Number.isFinite(shares) || shares <= 0) return null;
  if (shares >= 1e6) return `${(shares / 1e6).toFixed(2)}M shs`;
  if (shares >= 1e3) return `${(shares / 1e3).toFixed(1)}K shs`;
  return `${Math.round(shares).toLocaleString()} shs`;
}

function formatExactShares(shares?: number | null): string | null {
  if (typeof shares !== "number" || !Number.isFinite(shares) || shares <= 0) return null;
  return `${Math.round(shares).toLocaleString()} shs`;
}

function formatShortPeriodDate(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T12:00:00Z` : trimmed;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return trimmed;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function normalizeRiskItems(rawList: unknown): RiskDiffItem[] {
  if (!Array.isArray(rawList)) return [];
  const items: RiskDiffItem[] = [];
  for (const entry of rawList) {
    if (typeof entry === "string" && entry.trim()) {
      items.push({ title: entry.trim() });
    } else if (entry && typeof entry === "object") {
      const obj = entry as Record<string, unknown>;
      const title =
        typeof obj.title === "string" && obj.title.trim()
          ? obj.title.trim()
          : typeof obj.heading === "string" && obj.heading.trim()
            ? obj.heading.trim()
            : typeof obj.text === "string" && obj.text.trim()
              ? obj.text.trim().slice(0, 120)
              : "";
      const snippet =
        typeof obj.snippet === "string" && obj.snippet.trim()
          ? obj.snippet.trim()
          : typeof obj.summary === "string" && obj.summary.trim()
            ? obj.summary.trim()
            : typeof obj.text === "string" && obj.text.trim() && obj.text.trim() !== title
              ? obj.text.trim()
              : undefined;
      if (title) {
        items.push({
          title,
          snippet,
          priorSnippet:
            typeof obj.priorSnippet === "string" ? obj.priorSnippet : undefined,
        });
      }
    }
  }
  return items;
}

export const StockDetailModal: React.FC<StockDetailModalProps> = ({
  stock,
  onClose,
  onShare,
}) => {
  const [timeframe, setTimeframe] = useState<TimeFrame>("1D");
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [chartHistory, setChartHistory] = useState<PricePoint[] | null>(null);
  const [chartMeta, setChartMeta] = useState<DossierChartMeta | null>(null);
  const [chartLoading, setChartLoading] = useState<boolean>(false);

  const [sbScoreData, setSbScoreData] = useState<SbScoreApiResponse | null>(null);
  const [dossierUnavailable, setDossierUnavailable] = useState<boolean>(false);
  const [computedMarketCap, setComputedMarketCap] = useState<string | null>(null);
  const [edgarRevenue, setEdgarRevenue] = useState<string | null>(null);
  const [secDiffData, setSecDiffData] = useState<SecRiskDiffData | null>(null);
  const [secDiffLoading, setSecDiffLoading] = useState(false);

  const [smartMoneyRows, setSmartMoneyRows] = useState<SmartMoneyRow[]>([]);
  const [smartMoneyLoading, setSmartMoneyLoading] = useState(false);
  const [chamberStatus, setChamberStatus] = useState<CongressChamberStatus | null>(null);
  const [sourceNotices, setSourceNotices] = useState<Partial<Record<SmartMoneySource, string>>>({});
  const [sourceStatuses, setSourceStatuses] = useState<SmartMoneySourceStatuses | null>(null);
  const [trackedFundsTotal, setTrackedFundsTotal] = useState<number>(0);
  const [institutionalHolderCount, setInstitutionalHolderCount] = useState<number>(0);

  const symbol = stock?.symbol ? stock.symbol.toUpperCase() : "";
  const stockNameRef = useRef<string>(stock?.name || "");
  stockNameRef.current = stock?.name || "";

  // Close on Escape key
  useEffect(() => {
    if (!stock) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stock, onClose]);

  // Reset timeframe & hover when ticker changes
  useEffect(() => {
    setTimeframe("1D");
    setHoverIndex(null);
    setChartHistory(null);
    setChartMeta(null);
    setDossierUnavailable(false);
  }, [symbol]);

  // Fetch chart history for selected range — never fall back to sparkline or invented timestamps
  useEffect(() => {
    if (!symbol) return;
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), CHART_FETCH_TIMEOUT_MS);

    setChartHistory(null);
    setChartMeta(null);
    setChartLoading(true);

    (async () => {
      try {
        const res = await fetch(
          `/api/stock-chart/${encodeURIComponent(symbol)}?range=${encodeURIComponent(timeframe)}`,
          { credentials: "same-origin", signal: controller.signal }
        );
        if (!active) return;
        const json = await res.json().catch(() => null);
        if (!active) return;

        if (res.ok && Array.isArray(json?.points) && json.points.length >= 2) {
          setChartHistory(json.points);
          setChartMeta({
            summary: json.summary ?? null,
            timezoneLabel: json.timezoneLabel || "ET",
            isStale: Boolean(json.isStale),
            dataAsOf: json.dataAsOf ?? null,
            unavailable: false,
            error: null,
          });
        } else {
          setChartHistory(null);
          setChartMeta({
            summary: null,
            timezoneLabel: json?.timezoneLabel || "ET",
            isStale: Boolean(json?.isStale),
            dataAsOf: json?.dataAsOf ?? null,
            unavailable: true,
            error: json?.error || `${timeframe} historical series unavailable`,
          });
        }
      } catch {
        if (active) {
          setChartHistory(null);
          setChartMeta({
            summary: null,
            timezoneLabel: "ET",
            isStale: false,
            dataAsOf: null,
            unavailable: true,
            error: `${timeframe} historical series unavailable`,
          });
        }
      } finally {
        window.clearTimeout(timer);
        if (active) setChartLoading(false);
      }
    })();

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [symbol, timeframe]);

  // Fetch all three Ticker Dossier blocks strictly from verified server-side live filing paths
  useEffect(() => {
    if (!symbol) return;
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), DOSSIER_FETCH_TIMEOUT_MS);

    setSbScoreData(null);
    setComputedMarketCap(null);
    setEdgarRevenue(null);
    setSecDiffData(null);
    setSecDiffLoading(true);
    setSmartMoneyRows([]);
    setSmartMoneyLoading(true);
    setChamberStatus(null);
    setSourceNotices({});
    setSourceStatuses(null);
    setTrackedFundsTotal(0);
    setInstitutionalHolderCount(0);

    const nameParam = stockNameRef.current ? `?name=${encodeURIComponent(stockNameRef.current)}` : "";

    (async () => {
      const [sbRes, dossierRes] = await Promise.all([
        fetchWithPaywallHandling<SbScoreApiResponse>(
          `/api/v1/intelligence/sb-score?ticker=${encodeURIComponent(symbol)}`,
          { signal: controller.signal }
        ),
        fetchWithPaywallHandling<any>(
          `/api/ui/dossier/${encodeURIComponent(symbol)}${nameParam}`,
          { signal: controller.signal }
        ),
      ]);

      window.clearTimeout(timer);
      if (!active) return;

      // Block 1: SB Score + real SEC-backed Market Cap & Revenue (never static/estimated fallbacks)
      if (sbRes.ok && sbRes.data && typeof sbRes.data.sbScore === "number") {
        setSbScoreData(sbRes.data);
      }

      const isDossierNotFound =
        dossierRes.status === 404 ||
        dossierRes.data?.status === "unavailable" ||
        dossierRes.data?.error === "ticker_not_found";
      if (isDossierNotFound) {
        setDossierUnavailable(true);
      }

      const dossier = dossierRes.ok && !isDossierNotFound ? dossierRes.data : null;

      if (
        typeof dossier?.metrics?.marketCapFormatted === "string" &&
        dossier.metrics.marketCapFormatted.trim()
      ) {
        setComputedMarketCap(dossier.metrics.marketCapFormatted.trim());
      } else {
        setComputedMarketCap(null);
      }

      if (
        typeof dossier?.metrics?.secRevenueFormatted === "string" &&
        dossier.metrics.secRevenueFormatted.trim()
      ) {
        setEdgarRevenue(dossier.metrics.secRevenueFormatted.trim());
      }

      const latestFilingFallback =
        dossier?.metrics?.latestFiling &&
        typeof dossier.metrics.latestFiling.sourceUrl === "string"
          ? {
              filingType: dossier.metrics.latestFiling.filingType,
              filingDate: dossier.metrics.latestFiling.filingDate,
              sourceUrl: dossier.metrics.latestFiling.sourceUrl,
            }
          : null;

      // Block 2: SEC Risk Diff (honest computed vs unchanged vs unavailable)
      if (dossier?.secDiff) {
        const sd = dossier.secDiff;
        const added = normalizeRiskItems(sd.added);
        const removed = normalizeRiskItems(sd.removed);
        const changed = normalizeRiskItems(sd.changed);
        const diffStatus: SecDiffStatus =
          sd.diffStatus === "computed" ||
          sd.diffStatus === "unchanged" ||
          sd.diffStatus === "unavailable"
            ? sd.diffStatus
            : "unavailable";

        setSecDiffData({
          diffStatus,
          filingType: sd.filingType,
          filedDate: sd.filedDate,
          filingUrl: sd.filingUrl || latestFilingFallback?.sourceUrl || null,
          priorFilingType: sd.priorFilingType,
          priorFiledDate: sd.priorFiledDate,
          riskFactorsStatus: sd.riskFactorsStatus,
          riskDelta: sd.riskDelta || null,
          added,
          removed,
          changed,
          latestFilingFallback,
        });
      } else {
        setSecDiffData({
          diffStatus: "unavailable",
          added: [],
          removed: [],
          changed: [],
          riskDelta: null,
          latestFilingFallback,
        });
      }
      setSecDiffLoading(false);

      // Block 3: Smart Money unified ledger (real 13F + Form 4 + Congress PTR filing records only)
      const mergedRows: SmartMoneyRow[] = [];
      const notices: Partial<Record<SmartMoneySource, string>> = {};

      if (dossier) {
        // 3a. Institutions (13F) — real reported position value, share count, period end date, source link
        const inst = dossier.institutions;
        if (inst?.status === "ok") {
          const holders = Array.isArray(inst.holders) ? inst.holders : [];
          setTrackedFundsTotal(
            typeof inst.trackedFundsTotal === "number" ? inst.trackedFundsTotal : 0
          );
          setInstitutionalHolderCount(
            typeof inst.holderCount === "number" ? inst.holderCount : holders.length
          );

          for (let i = 0; i < holders.length; i++) {
            const h = holders[i];
            if (!h || typeof h.docUrl !== "string" || !h.docUrl.startsWith("http")) continue;
            const fundName = String(h?.fundName || h?.manager || "").trim();
            if (!fundName) continue;
            const dateIso = String(h?.filingDate || h?.holdingsAsOf || "");
            const valNum =
              typeof h?.valueUsd === "number" && Number.isFinite(h.valueUsd) && h.valueUsd > 0
                ? h.valueUsd
                : null;
            const formattedVal = formatCompactUsd(valNum);
            const formattedShs = formatCompactShares(h?.shares);
            const pctStr =
              typeof h?.portfolioPercent === "number" && h.portfolioPercent > 0
                ? `${h.portfolioPercent.toFixed(1)}% port.`
                : null;
            const sizeParts = [formattedVal, formattedShs, pctStr].filter(Boolean);

            const periodEndText = formatShortPeriodDate(h?.holdingsAsOf);
            const changePct =
              typeof h?.changePercent === "number" && Number.isFinite(h.changePercent)
                ? h.changePercent
                : null;
            const detailParts: string[] = [];
            if (periodEndText) detailParts.push(`Period end ${periodEndText}`);
            if (changePct !== null) {
              detailParts.push(`Change vs prior ${changePct > 0 ? "+" : ""}${changePct.toFixed(1)}%`);
            }

            mergedRows.push({
              id: `13f-${h.cik || fundName}-${dateIso}-${i}`,
              source: "13f",
              who: fundName,
              roleOrChamber:
                h.manager && h.manager !== fundName ? h.manager : "13F Institutional Manager",
              action: resolve13fAction(h.changeType, changePct),
              sizeDisplay: sizeParts.length > 0 ? sizeParts.join(" · ") : "Position reported",
              changeLabel: detailParts.length > 0 ? detailParts.join(" · ") : undefined,
              dateIso,
              timestampMs: parseDateToMs(dateIso),
              valueUsd: valNum,
              sourceUrl: h.docUrl,
            });
          }
        } else if (inst?.status === "error") {
          notices["13f"] = inst.error || "13F institutional holdings feed unavailable.";
        }

        // 3b. Insiders (Form 4) — real transaction value, shares, price per share, date, SEC link
        const ins = dossier.insider;
        if (ins?.status === "ok") {
          const txs = Array.isArray(ins.transactions) ? ins.transactions : [];
          for (let i = 0; i < txs.length; i++) {
            const tx = txs[i];
            if (!tx || typeof tx.filingUrl !== "string" || !tx.filingUrl.startsWith("http")) {
              continue;
            }
            const who = String(tx?.insiderName || "").trim();
            if (!who) continue;
            const dateIso = String(tx.transactionDate || tx.filedDate || "");
            const totalValNum =
              typeof tx.totalValue === "number" && Number.isFinite(tx.totalValue) && tx.totalValue > 0
                ? tx.totalValue
                : null;
            const totalVal = formatCompactUsd(totalValNum);
            const exactShares = formatExactShares(tx.shares);
            const priceStr =
              typeof tx.pricePerShare === "number" &&
              Number.isFinite(tx.pricePerShare) &&
              tx.pricePerShare > 0
                ? `$${tx.pricePerShare.toFixed(2)}`
                : null;

            const sizeDisplay = totalVal || exactShares || "Disclosed trade";
            const txDetails = [
              exactShares && totalVal ? exactShares : null,
              priceStr ? `@ ${priceStr}` : null,
            ]
              .filter(Boolean)
              .join(" ");

            const action =
              String(tx.transactionType || "").toLowerCase() === "buy" ? "BUY" : "SELL";

            mergedRows.push({
              id: `insider-${who}-${dateIso}-${i}`,
              source: "insider",
              who,
              roleOrChamber: tx.insiderTitle || "Corporate Insider",
              action,
              sizeDisplay,
              changeLabel: txDetails || undefined,
              dateIso,
              timestampMs: parseDateToMs(dateIso),
              valueUsd: totalValNum,
              sourceUrl: tx.filingUrl,
            });
          }
        } else if (ins?.status === "error") {
          notices.insider = ins.error || "SEC Form 4 insider feed unavailable.";
        }

        // 3c. Congress (PTR disclosures) — verbatim amountRange, chamberStatus, official link
        const cong = dossier.congress;
        const status = cong?.chamberStatus;
        if (
          status &&
          (status.house === "available" || status.house === "unavailable") &&
          (status.senate === "available" || status.senate === "unavailable")
        ) {
          setChamberStatus({
            house: status.house,
            senate: status.senate,
          });
        }

        if (cong?.status === "ok") {
          const trades = Array.isArray(cong.trades) ? cong.trades : [];
          for (let i = 0; i < trades.length; i++) {
            const tr = trades[i];
            if (!tr || typeof tr.sourceUrl !== "string" || !tr.sourceUrl.startsWith("http")) {
              continue;
            }
            const who = String(tr?.person || "").trim();
            if (!who) continue;
            const dateIso = String(tr.transactionDate || tr.disclosedDate || "");
            const action =
              String(tr.transactionType || "").toLowerCase() === "purchase"
                ? "BUY"
                : "SELL";
            // Preserve congressional amountRange verbatim — never convert to an exact number
            const sizeDisplay =
              typeof tr.amountRange === "string" && tr.amountRange.trim()
                ? tr.amountRange.trim()
                : "Range undisclosed";

            mergedRows.push({
              id: `congress-${who}-${dateIso}-${i}`,
              source: "congress",
              who,
              roleOrChamber: tr.chamber ? `${tr.chamber} PTR` : "Congressional PTR",
              action,
              sizeDisplay,
              dateIso,
              timestampMs: parseDateToMs(dateIso),
              valueUsd: null,
              sourceUrl: tr.sourceUrl,
            });
          }
        } else if (cong?.status === "error") {
          notices.congress = cong.error || "Congressional disclosure feeds unavailable.";
        }
      } else {
        // Server dossier read failed entirely — render honest unavailable notices, never sample data
        notices["13f"] = "13F institutional holdings feed unavailable.";
        notices.insider = "SEC Form 4 insider feed unavailable.";
        notices.congress = "Congressional disclosure feeds unavailable.";
      }

      setSmartMoneyRows(mergedRows);
      setSourceNotices(notices);

      // Read live per-source statuses from /api/v1/data-status so empty states reflect real source health
      try {
        const statusRes = await fetch("/api/v1/data-status", {
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (active && statusRes.ok) {
          const statusJson = await statusRes.json();
          if (statusJson?.sources && typeof statusJson.sources === "object") {
            setSourceStatuses(statusJson.sources as SmartMoneySourceStatuses);
          }
        }
      } catch {
        // Non-blocking: dossier notices remain intact if data-status read fails
      }

      if (active) {
        setSmartMoneyLoading(false);
      }
    })();

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [symbol]);

  const points: PricePoint[] = useMemo(() => {
    if (chartHistory && chartHistory.length >= 2) return chartHistory;
    // Never fall back to a synthetic or sparkline-derived series when server reports chart unavailable
    if (chartMeta?.unavailable) return [];
    if (stock?.history?.[timeframe] && (stock.history[timeframe]?.length ?? 0) >= 2) {
      return stock.history[timeframe] || [];
    }
    return [];
  }, [chartHistory, chartMeta?.unavailable, stock, timeframe]);

  const isQuotePending = useMemo(() => {
    if (!stock || dossierUnavailable) return true;
    return (
      (Boolean(stock.quotePending) || !stock.price || stock.price <= 0) &&
      points.length < 2
    );
  }, [stock, dossierUnavailable, points]);

  const stockBasePrice = useMemo(() => {
    if (chartMeta?.summary?.previousClose && chartMeta.summary.previousClose > 0 && timeframe === "1D") {
      return chartMeta.summary.previousClose;
    }
    if (points.length > 0 && points[0].price > 0) return points[0].price;
    if (!stock) return 0;
    if (typeof stock.previousClose === "number" && stock.previousClose > 0) {
      return stock.previousClose;
    }
    return stock.price - stock.change;
  }, [chartMeta?.summary?.previousClose, timeframe, points, stock]);

  const hoveredPoint =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < points.length
      ? points[hoverIndex]
      : null;

  const rsiFallback = useMemo(() => {
    const prices = points.map((p) => p.price).filter((p) => Number.isFinite(p) && p > 0);
    return calculateRSI(prices, 14);
  }, [points]);

  if (!stock) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${stock.symbol} Ticker Dossier`}
      className="sb-fold-modal-dialog fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-[#010509]/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        data-testid="dossier-crystal-modal"
        className="sb-terminal-frame sb-arena-crystal-panel sb-x-sheet sb-accent-teal sb-fold-modal-panel sb-liquid-glass-modal w-full max-w-4xl max-h-[92dvh] overflow-y-auto custom-scrollbar shadow-[0_28px_88px_rgba(0,0,0,0.88)]"
        onClick={(e) => e.stopPropagation()}
      >
        <StockHeader
          stock={stock}
          onClose={onClose}
          onShare={onShare}
          timeframe={timeframe}
          hoverIndex={hoverIndex}
          hoveredPoint={hoveredPoint}
          points={points}
          stockBasePrice={stockBasePrice}
          sbScoreOverride={sbScoreData?.sbScore ?? null}
          chartLoading={chartLoading}
          dossierUnavailable={dossierUnavailable}
        />

        <div className="p-3.5 sm:p-6 pb-6 sm:pb-7">
          <div data-testid="dossier-two-pane" className="sb-fold-two-pane">
            {/* Left Pane (wide / unfolded / 2 segments): Price Chart + SB Score & Verdict */}
            <div data-testid="dossier-pane-left" className="sb-fold-pane-left space-y-5">
              {/* Single Price Chart (1D / 1W / 1M / 3M / 6M / YTD / 1Y / 5Y / ALL) */}
              <DossierPriceChart
                stock={stock}
                timeframe={timeframe}
                setTimeframe={setTimeframe}
                points={points}
                hoverIndex={hoverIndex}
                setHoverIndex={setHoverIndex}
                isQuotePending={isQuotePending}
                chartLoading={chartLoading}
                chartMeta={chartMeta}
              />

              {/* Block 1: SB Score (0-100 + 5-factor breakdown + real key metrics strip) */}
              <DossierSbScoreBlock
                stock={stock}
                sbScoreData={sbScoreData}
                rsiFallback={rsiFallback}
                computedMarketCap={computedMarketCap}
                edgarRevenue={edgarRevenue}
                isQuotePending={isQuotePending}
                dossierUnavailable={dossierUnavailable}
              />
            </div>

            {/* Right Pane (wide / unfolded / 2 segments): SEC Risk Diff + Unified Smart Money */}
            <div data-testid="dossier-pane-right" className="sb-fold-pane-right space-y-5">
              {/* Block 2: SEC Risk Diff */}
              <DossierSecRiskDiffBlock
                ticker={stock.symbol}
                data={secDiffData}
                loading={secDiffLoading}
              />

              {/* Block 3: Smart Money Unified Ledger (13F + Form 4 + Congress PTR) */}
              <DossierSmartMoneyBlock
                rows={smartMoneyRows}
                loading={smartMoneyLoading}
                chamberStatus={chamberStatus}
                sourceNotices={sourceNotices}
                sourceStatuses={sourceStatuses}
                trackedFundsTotal={trackedFundsTotal}
                institutionalHolderCount={institutionalHolderCount}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
