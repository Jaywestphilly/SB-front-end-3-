import React, { useState, useEffect, useMemo } from "react";
import { StockTicker, TimeFrame, PricePoint } from "../../types";
import { fetchWithPaywallHandling } from "../../utils/apiClient";
import { StockHeader } from "./StockHeader";
import { DossierPriceChart } from "./DossierPriceChart";
import { DossierSbScoreBlock, SbScoreApiResponse } from "./DossierSbScoreBlock";
import {
  DossierSecRiskDiffBlock,
  RiskDiffItem,
  SecRiskDiffData,
} from "./DossierSecRiskDiffBlock";
import {
  DossierSmartMoneyBlock,
  SmartMoneyRow,
  SmartMoneySource,
  CongressChamberStatus,
} from "./DossierSmartMoneyBlock";

interface StockDetailModalProps {
  stock: StockTicker | null;
  onClose: () => void;
  onTogglePin: (symbol: string) => void;
  onShare: (stock: StockTicker) => void;
  onOpenBloombergTerminal?: (stock: StockTicker) => void;
  onOpenBrokerages?: (stock: StockTicker) => void;
}

const DOSSIER_FETCH_TIMEOUT_MS = 8000;

function calculateRSI(
  priceList: number[],
  period = 14
): { rsi: number; status: "Oversold" | "Neutral" | "Overbought" } {
  if (!priceList || priceList.length < 2) {
    return { rsi: 50, status: "Neutral" };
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
  // Handle quarter strings like "Q4 2025" or "2025 Q4"
  const qMatch = trimmed.match(/Q([1-4])\s*(\d{4})/i) || trimmed.match(/(\d{4})\s*Q([1-4])/i);
  if (qMatch) {
    const isQFirst = /^Q/i.test(trimmed);
    const quarter = Number(isQFirst ? qMatch[1] : qMatch[2]);
    const year = Number(isQFirst ? qMatch[2] : qMatch[1]);
    const month = quarter * 3;
    return Date.UTC(year, month - 1, 28);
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

function formatCompactShares(shares?: number | null): string | null {
  if (typeof shares !== "number" || !Number.isFinite(shares) || shares <= 0) return null;
  if (shares >= 1e6) return `${(shares / 1e6).toFixed(2)}M shs`;
  if (shares >= 1e3) return `${(shares / 1e3).toFixed(1)}K shs`;
  return `${Math.round(shares).toLocaleString()} shs`;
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

function map13fAction(changeType?: string | null): "Buy" | "Sell" | "Held" {
  const upper = String(changeType || "").trim().toUpperCase();
  if (
    upper.includes("BUY") ||
    upper.includes("NEW") ||
    upper.includes("ADD") ||
    upper.includes("INCREASE")
  ) {
    return "Buy";
  }
  if (
    upper.includes("SELL") ||
    upper.includes("SOLD") ||
    upper.includes("REDUCE") ||
    upper.includes("TRIM") ||
    upper.includes("EXIT") ||
    upper.includes("DECREASE")
  ) {
    return "Sell";
  }
  return "Held";
}

export const StockDetailModal: React.FC<StockDetailModalProps> = ({
  stock,
  onClose,
  onShare,
}) => {
  const [timeframe, setTimeframe] = useState<TimeFrame>("1D");
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [chartHistory, setChartHistory] = useState<PricePoint[] | null>(null);

  const [sbScoreData, setSbScoreData] = useState<SbScoreApiResponse | null>(null);
  const [edgarRevenue, setEdgarRevenue] = useState<string | null>(null);
  const [secDiffData, setSecDiffData] = useState<SecRiskDiffData | null>(null);
  const [secDiffLoading, setSecDiffLoading] = useState(false);

  const [smartMoneyRows, setSmartMoneyRows] = useState<SmartMoneyRow[]>([]);
  const [smartMoneyLoading, setSmartMoneyLoading] = useState(false);
  const [chamberStatus, setChamberStatus] = useState<CongressChamberStatus | null>(null);
  const [sourceNotices, setSourceNotices] = useState<Partial<Record<SmartMoneySource, string>>>({});

  const symbol = stock?.symbol ? stock.symbol.toUpperCase() : "";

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
  }, [symbol]);

  // Fetch chart history for selected range
  useEffect(() => {
    if (!symbol) return;
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), DOSSIER_FETCH_TIMEOUT_MS);

    (async () => {
      try {
        const res = await fetch(
          `/api/stock-chart/${encodeURIComponent(symbol)}?range=${encodeURIComponent(timeframe)}`,
          { credentials: "same-origin", signal: controller.signal }
        );
        if (!active) return;
        if (res.ok) {
          const json = await res.json();
          if (active && Array.isArray(json?.points) && json.points.length >= 2) {
            setChartHistory(json.points);
          } else if (active) {
            setChartHistory(null);
          }
        } else if (active) {
          setChartHistory(null);
        }
      } catch {
        if (active) setChartHistory(null);
      } finally {
        window.clearTimeout(timer);
      }
    })();

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [symbol, timeframe]);

  // Fetch all three Ticker Dossier blocks in parallel via same-origin server-side routes
  useEffect(() => {
    if (!symbol || !stock) return;
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), DOSSIER_FETCH_TIMEOUT_MS);

    setSbScoreData(null);
    setEdgarRevenue(null);
    setSecDiffData(null);
    setSecDiffLoading(true);
    setSmartMoneyRows([]);
    setSmartMoneyLoading(true);
    setChamberStatus(null);
    setSourceNotices({});

    const stockNameLower = (stock.name || "").toLowerCase();

    (async () => {
      const [
        sbRes,
        earningsPackRes,
        secDiffRes,
        filings13fRes,
        insiderRes,
        congressRes,
      ] = await Promise.all([
        fetchWithPaywallHandling<SbScoreApiResponse>(
          `/api/v1/intelligence/sb-score?ticker=${encodeURIComponent(symbol)}`,
          { signal: controller.signal }
        ),
        fetchWithPaywallHandling<any>(
          `/api/v1/intelligence/earnings-pack?ticker=${encodeURIComponent(symbol)}`,
          { signal: controller.signal }
        ),
        fetchWithPaywallHandling<any>("/api/v1/sec/job", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticker: symbol,
            filingType: "10-K",
            mode: "diff",
            compact: true,
          }),
          signal: controller.signal,
        }),
        fetchWithPaywallHandling<any>("/api/13f/filings", {
          signal: controller.signal,
        }),
        fetchWithPaywallHandling<any>(
          `/api/v1/data/insider?ticker=${encodeURIComponent(symbol)}`,
          { signal: controller.signal }
        ),
        fetchWithPaywallHandling<any>(
          `/api/v1/data/congress?ticker=${encodeURIComponent(symbol)}`,
          { signal: controller.signal }
        ),
      ]);

      window.clearTimeout(timer);
      if (!active) return;

      // Block 1: SB Score + SEC revenue metric
      if (sbRes.ok && sbRes.data) {
        setSbScoreData(sbRes.data);
      }

      const pack = earningsPackRes.ok ? earningsPackRes.data : null;
      const revVal = pack?.filingAudit?.keyFinancialMetrics?.revenue?.value;
      if (typeof revVal === "string" && revVal.trim()) {
        setEdgarRevenue(revVal.trim());
      }

      // Block 2: SEC Risk Diff
      const latestFilingFallback = pack?.filingAudit
        ? {
            filingType: pack.filingAudit.filingType,
            filingDate: pack.filingAudit.filingDate,
            sourceUrl: pack.filingAudit.sourceUrl,
          }
        : null;

      if (secDiffRes.ok && secDiffRes.data) {
        const d = secDiffRes.data;
        const changes = d.riskFactorChanges || {};
        setSecDiffData({
          filingType: d.currentFiling?.form || d.filingType,
          filedDate: d.currentFiling?.filedDate || d.filedDate,
          filingUrl: d.currentFiling?.url || d.filingUrl || latestFilingFallback?.sourceUrl || null,
          priorFilingType: d.priorFiling?.form,
          priorFiledDate: d.priorFiling?.filedDate,
          riskFactorsStatus: d.riskFactorsStatus,
          riskDelta: d.riskDelta || null,
          added: normalizeRiskItems(changes.added),
          removed: normalizeRiskItems(changes.removed),
          changed: normalizeRiskItems(changes.changed),
          latestFilingFallback,
        });
      } else {
        setSecDiffData({
          added: [],
          removed: [],
          changed: [],
          latestFilingFallback,
        });
      }
      setSecDiffLoading(false);

      // Block 3: Smart Money unified ledger (13F + Form 4 + Congress PTR)
      const mergedRows: SmartMoneyRow[] = [];
      const notices: Partial<Record<SmartMoneySource, string>> = {};
      const seen13fFunds = new Set<string>();

      // 3a. Institutions (13F) from /api/13f/filings
      if (filings13fRes.ok && Array.isArray(filings13fRes.data?.funds)) {
        for (const fund of filings13fRes.data.funds) {
          const holdings = Array.isArray(fund?.topHoldings) ? fund.topHoldings : [];
          const match = holdings.find((h: any) => {
            const hSym = String(h?.symbol || "").trim().toUpperCase();
            if (hSym) return hSym === symbol;
            const hName = String(h?.name || "").trim().toLowerCase();
            return Boolean(stockNameLower.length >= 5 && hName && hName.includes(stockNameLower));
          });
          if (!match) continue;

          const fundName = String(fund.fundName || fund.manager || "Institutional Manager").trim();
          seen13fFunds.add(fundName.toLowerCase());

          const dateIso = String(fund.filingDate || fund.holdingsAsOf || "");
          const valNum = typeof match.value === "number" ? match.value : Number(match.value);
          const sharesNum = typeof match.shares === "number" ? match.shares : Number(match.shares);
          const sizeParts: string[] = [];
          const formattedVal = formatCompactUsd(valNum);
          const formattedShs = formatCompactShares(sharesNum);
          if (formattedVal) sizeParts.push(formattedVal);
          else if (formattedShs) sizeParts.push(formattedShs);
          if (typeof match.changePercent === "number" && Number.isFinite(match.changePercent) && match.changePercent !== 0) {
            sizeParts.push(`${match.changePercent > 0 ? "+" : ""}${match.changePercent.toFixed(1)}%`);
          }

          mergedRows.push({
            id: `13f-${fund.cik || fundName}-${dateIso}`,
            source: "13f",
            who: fundName,
            roleOrChamber: fund.manager && fund.manager !== fundName ? fund.manager : "13F Institutional Manager",
            action: map13fAction(match.changeType),
            sizeDisplay: sizeParts.length > 0 ? sizeParts.join(" · ") : "Position reported",
            dateIso,
            timestampMs: parseDateToMs(dateIso),
            sourceUrl: typeof fund.doc_url === "string" ? fund.doc_url : undefined,
          });
        }
      }

      // 3a-ii. Supplement 13F holders from earnings-pack if not already listed
      const packHolders = pack?.thirteenF?.institutionalHolders;
      if (Array.isArray(packHolders)) {
        for (const holder of packHolders) {
          const fundName = String(holder?.fundName || holder?.manager || "").trim();
          if (!fundName || seen13fFunds.has(fundName.toLowerCase())) continue;
          seen13fFunds.add(fundName.toLowerCase());

          const dateIso = String(holder.quarter || pack.asOf || "");
          const sharesStr = formatCompactShares(Number(holder.shares));
          const pct =
            typeof holder.portfolioPercent === "number" && holder.portfolioPercent > 0
              ? `${holder.portfolioPercent.toFixed(1)}% port.`
              : null;
          const sizeDisplay =
            [sharesStr, pct].filter(Boolean).join(" · ") || "Position reported";

          mergedRows.push({
            id: `13f-pack-${holder.cik || fundName}-${dateIso}`,
            source: "13f",
            who: fundName,
            roleOrChamber:
              holder.manager && holder.manager !== fundName
                ? holder.manager
                : "13F Institutional Manager",
            action: "Held",
            sizeDisplay,
            dateIso,
            timestampMs: parseDateToMs(dateIso),
          });
        }
      }

      // 3b. Insiders (Form 4) from /api/v1/data/insider
      if (insiderRes.ok && insiderRes.data) {
        const txs = Array.isArray(insiderRes.data.transactions)
          ? insiderRes.data.transactions
          : [];
        for (let i = 0; i < txs.length; i++) {
          const tx = txs[i];
          const who = String(tx?.insiderName || "").trim();
          if (!who) continue;
          const dateIso = String(tx.transactionDate || tx.filedDate || "");
          const totalVal = formatCompactUsd(Number(tx.totalValue));
          const sharesStr = formatCompactShares(Number(tx.shares));
          const sizeDisplay = totalVal || sharesStr || "Disclosed trade";
          const action: "Buy" | "Sell" =
            String(tx.transactionType || "").toLowerCase() === "buy" ? "Buy" : "Sell";

          mergedRows.push({
            id: `insider-${who}-${dateIso}-${i}`,
            source: "insider",
            who,
            roleOrChamber: tx.insiderTitle || "Corporate Insider",
            action,
            sizeDisplay,
            dateIso,
            timestampMs: parseDateToMs(dateIso),
            sourceUrl: typeof tx.filingUrl === "string" ? tx.filingUrl : undefined,
          });
        }
      } else if (insiderRes.status !== 0 && insiderRes.status !== 404) {
        notices.insider = "Form 4 insider disclosures temporarily unavailable.";
      }

      // 3c. Congress (PTR disclosures) from /api/v1/data/congress
      if (congressRes.ok && congressRes.data) {
        const status = congressRes.data.chamberStatus;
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

        const trades = Array.isArray(congressRes.data.trades)
          ? congressRes.data.trades
          : [];
        for (let i = 0; i < trades.length; i++) {
          const tr = trades[i];
          const who = String(tr?.person || "").trim();
          if (!who) continue;
          const dateIso = String(tr.transactionDate || tr.disclosedDate || "");
          const action: "Buy" | "Sell" =
            String(tr.transactionType || "").toLowerCase() === "purchase"
              ? "Buy"
              : "Sell";
          // Preserve congressional amountRange verbatim — never convert to a fake exact number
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
            sourceUrl: typeof tr.sourceUrl === "string" ? tr.sourceUrl : undefined,
          });
        }
      } else if (congressRes.status !== 0 && congressRes.status !== 404) {
        notices.congress = "Congressional disclosures temporarily unavailable.";
      }

      setSmartMoneyRows(mergedRows);
      setSourceNotices(notices);
      setSmartMoneyLoading(false);
    })();

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [symbol, stock]);

  const points: PricePoint[] = useMemo(() => {
    if (chartHistory && chartHistory.length >= 2) return chartHistory;
    if (stock?.history?.[timeframe] && stock.history[timeframe].length >= 2) {
      return stock.history[timeframe];
    }
    return [];
  }, [chartHistory, stock, timeframe]);

  const isQuotePending = useMemo(() => {
    if (!stock) return true;
    return (
      (Boolean(stock.quotePending) || !stock.price || stock.price <= 0) &&
      points.length < 2
    );
  }, [stock, points]);

  const stockBasePrice = useMemo(() => {
    if (points.length > 0 && points[0].price > 0) return points[0].price;
    if (!stock) return 0;
    return stock.price - stock.change;
  }, [points, stock]);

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
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#010509]/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#020608] border border-[#00f5d4]/30 shadow-[0_24px_80px_rgba(0,0,0,0.85)]"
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
        />

        <div className="p-4 sm:p-6 space-y-5">
          {/* Single Price Chart (1D / 1W / 1M / 1Y / ALL only) */}
          <DossierPriceChart
            stock={stock}
            timeframe={timeframe}
            setTimeframe={setTimeframe}
            points={points}
            hoverIndex={hoverIndex}
            setHoverIndex={setHoverIndex}
            isQuotePending={isQuotePending}
          />

          {/* Block 1: SB Score (0-100 + 5-factor breakdown + real key metrics strip) */}
          <DossierSbScoreBlock
            stock={stock}
            sbScoreData={sbScoreData}
            rsiFallback={rsiFallback}
            edgarRevenue={edgarRevenue}
            isQuotePending={isQuotePending}
          />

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
          />
        </div>
      </div>
    </div>
  );
};
