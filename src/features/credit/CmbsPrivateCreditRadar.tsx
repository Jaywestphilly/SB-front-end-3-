import React, { useState, useMemo } from "react";
import {
  CreditCard,
  AlertTriangle,
  TrendingUp,
  Coins,
  Scale,
  Landmark,
  BarChart3,
} from "lucide-react";

export const DEFAULT_PRIVATE_CREDIT_SOFR_PCT = 4.35;
export const DEFAULT_PRIVATE_CREDIT_SPREAD_BPS = 600;
export const DEFAULT_PRIVATE_CREDIT_ALL_IN_YIELD_PCT = Number(
  (DEFAULT_PRIVATE_CREDIT_SOFR_PCT + DEFAULT_PRIVATE_CREDIT_SPREAD_BPS / 100).toFixed(2)
);

// Honest empty arrays — no hardcoded synthetic CMBS delinquency, yield spectrum, or RWA oracle data
export const CMBS_DELINQUENCY_RATES: ReadonlyArray<{
  sector: string;
  delinquencyRate: number;
  changeYoY: string;
  risk: string;
  color: string;
}> = [];

export const CREDIT_YIELD_SPECTRUM: ReadonlyArray<{
  assetClass: string;
  baseRate: number;
  spread: number;
  totalYield: number;
  seniority: string;
  color: string;
}> = [];

export const TOKENIZED_RWA_CREDIT: ReadonlyArray<{
  token: string;
  name: string;
  issuer: string;
  aumM: number;
  yieldApy: number;
  underlying: string;
  network: string;
}> = [];

export const CmbsPrivateCreditRadar: React.FC = () => {
  // Interactive Direct Lending Loan Underwriter (user-parameterized mathematical model)
  const [loanPrincipalM, setLoanPrincipalM] = useState<number>(50);
  const [sofrBaseRatePct, setSofrBaseRatePct] = useState<number>(DEFAULT_PRIVATE_CREDIT_SOFR_PCT);
  const [lenderSpreadBps, setLenderSpreadBps] = useState<number>(DEFAULT_PRIVATE_CREDIT_SPREAD_BPS);
  const [upfrontOidFeePct, setUpfrontOidFeePct] = useState<number>(2.0);
  const [loanTenorYears] = useState<number>(5);

  const calculatedCredit = useMemo(() => {
    const spreadPct = lenderSpreadBps / 100;
    const allInCouponRate = sofrBaseRatePct + spreadPct;
    const annualInterestIncomeM = (loanPrincipalM * allInCouponRate) / 100;
    const upfrontOidIncomeM = (loanPrincipalM * upfrontOidFeePct) / 100;
    const totalLifetimeIncomeM = annualInterestIncomeM * loanTenorYears + upfrontOidIncomeM;
    const effectiveIrrPct = allInCouponRate + upfrontOidFeePct / loanTenorYears;

    return {
      spreadPct,
      allInCouponRate,
      annualInterestIncomeM,
      upfrontOidIncomeM,
      totalLifetimeIncomeM,
      effectiveIrrPct,
    };
  }, [loanPrincipalM, sofrBaseRatePct, lenderSpreadBps, upfrontOidFeePct, loanTenorYears]);

  return (
    <div className="space-y-6 text-white animate-fadeIn overflow-x-clip min-w-0">
      {/* 1. HERO BANNER */}
      <div className="p-4 sm:p-6 sb-terminal-frame sb-accent-purple relative overflow-hidden min-w-0">
        <div className="absolute -right-10 -top-10 w-72 h-72 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-wrap items-center justify-between gap-4 relative z-10 min-w-0">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                <Landmark className="w-3 h-3 text-purple-400 shrink-0" />
                Private Credit Calculator &amp; Feed Status
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-800/90 text-slate-300 border border-slate-600/50 text-[10px] font-mono uppercase tracking-wider">
                No Synthetic Chart Data
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2 break-words">
              <CreditCard className="w-6 h-6 text-purple-400 shrink-0" />
              <span>CMBS Delinquency Radar &amp; Private Credit Spread Calculator</span>
            </h2>
            <p className="text-xs sm:text-sm text-neutral-300 max-w-3xl leading-relaxed break-words">
              Model floating-rate senior secured direct lending economics using your own SOFR and spread assumptions (illustrative default:{" "}
              <strong>{DEFAULT_PRIVATE_CREDIT_ALL_IN_YIELD_PCT.toFixed(2)}% all-in coupon</strong> = {DEFAULT_PRIVATE_CREDIT_SOFR_PCT.toFixed(2)}% SOFR + {DEFAULT_PRIVATE_CREDIT_SPREAD_BPS} bps). Live third-party CMBS, credit index, and on-chain RWA feeds are not connected, so market charts display honest empty states below.
            </p>
          </div>

          <div className="p-4 sb-terminal-card sb-accent-purple text-right w-full sm:w-auto sm:min-w-[210px]">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400">
              Modeled All-In Coupon
            </span>
            <div className="text-3xl font-black text-purple-300 mt-0.5">
              {calculatedCredit.allInCouponRate.toFixed(2)}%
            </div>
            <span className="text-[11px] text-emerald-400 font-bold flex items-center justify-end gap-1 mt-1">
              <TrendingUp className="w-3.5 h-3.5" />
              SOFR + {lenderSpreadBps} bps (User Input)
            </span>
          </div>
        </div>
      </div>

      {/* 2. HONEST EMPTY CHARTS: CMBS DELINQUENCY & CREDIT YIELD SPECTRUM */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CMBS Delinquency Empty Chart */}
        <div
          data-testid="credit-cmbs-delinquency-empty-chart"
          className="p-4 sm:p-5 sb-terminal-frame sb-accent-indigo space-y-4 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-black uppercase tracking-wider text-blue-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-blue-400 shrink-0" />
                CMBS 30+ Day Delinquency Rates by Sector (%)
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Requires a licensed live CMBS surveillance feed
              </p>
            </div>
            <span className="text-[10px] font-mono px-2.5 py-1 rounded bg-slate-900 text-slate-300 border border-slate-700 shrink-0">
              Feed Unavailable
            </span>
          </div>

          <div className="h-56 w-full rounded-xl border border-dashed border-blue-500/30 bg-black/40 flex flex-col items-center justify-center p-6 text-center space-y-2">
            <BarChart3 className="w-8 h-8 text-blue-400/60" />
            <div className="text-sm font-mono font-bold text-slate-200">
              No live CMBS delinquency data connected
            </div>
            <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
              Stock Bloc does not plot hardcoded or synthetic delinquency bars. Chart will populate only when a verified live CMBS feed is connected.
            </p>
          </div>
        </div>

        {/* Credit Yield Spectrum Empty Chart */}
        <div
          data-testid="credit-yield-spectrum-empty-chart"
          className="p-4 sm:p-5 sb-terminal-frame sb-accent-purple space-y-4 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-black uppercase tracking-wider text-purple-300 flex items-center gap-2">
                <Scale className="w-4 h-4 text-purple-400 shrink-0" />
                Fixed Income &amp; Credit Yield Spectrum (%)
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Requires live SOFR, Treasury, High Yield, and Direct Lending index feeds
              </p>
            </div>
            <span className="text-[10px] font-mono px-2.5 py-1 rounded bg-slate-900 text-slate-300 border border-slate-700 shrink-0">
              Feed Unavailable
            </span>
          </div>

          <div className="h-56 w-full rounded-xl border border-dashed border-purple-500/30 bg-black/40 flex flex-col items-center justify-center p-6 text-center space-y-2">
            <BarChart3 className="w-8 h-8 text-purple-400/60" />
            <div className="text-sm font-mono font-bold text-slate-200">
              No live credit yield spectrum data connected
            </div>
            <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
              Synthetic credit spread and yield benchmark bars have been removed. Use the interactive loan sizer below to model custom SOFR + spread scenarios.
            </p>
          </div>
        </div>
      </div>

      {/* 3. INTERACTIVE PRIVATE CREDIT DIRECT LENDING UNDERWRITER */}
      <div className="p-4 sm:p-6 sb-terminal-frame sb-accent-purple space-y-6 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase text-purple-400 font-extrabold bg-purple-950/60 px-2 py-0.5 rounded border border-purple-500/30">
                Interactive Deal Sizer (Math Model)
              </span>
              <span className="text-xs font-mono text-neutral-400">Floating-Rate Senior Secured Loan</span>
            </div>
            <h3 className="text-lg font-black text-white mt-1 break-words">
              Private Credit Senior Debt Sizer &amp; Effective IRR Calculator
            </h3>
          </div>

          <div className="p-2.5 sb-terminal-card sb-accent-purple text-right">
            <span className="text-[10px] text-neutral-400 uppercase">Effective Lender IRR</span>
            <div className="text-base font-black text-emerald-400">
              {calculatedCredit.effectiveIrrPct.toFixed(2)}% Net IRR
            </div>
          </div>
        </div>

        {/* Sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Loan Principal */}
          <div className="p-4 sb-terminal-card sb-accent-purple space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-neutral-300 font-bold">Loan Principal ($M)</span>
              <span className="font-mono font-black text-purple-300">${loanPrincipalM}M</span>
            </div>
            <input
              type="range"
              min="10"
              max="250"
              step="5"
              value={loanPrincipalM}
              onChange={(e) => setLoanPrincipalM(Number(e.target.value))}
              className="w-full accent-purple-400 cursor-pointer"
            />
            <div className="text-[10px] text-neutral-400 flex justify-between">
              <span>$10M</span>
              <span>$250M</span>
            </div>
          </div>

          {/* SOFR Base Rate */}
          <div className="p-4 sb-terminal-card sb-accent-cyan space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-neutral-300 font-bold">SOFR Floating Base</span>
              <span className="font-mono font-black text-cyan-300">{sofrBaseRatePct.toFixed(2)}%</span>
            </div>
            <input
              type="range"
              min="2.5"
              max="6.0"
              step="0.05"
              value={sofrBaseRatePct}
              onChange={(e) => setSofrBaseRatePct(Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer"
            />
            <div className="text-[10px] text-neutral-400 flex justify-between">
              <span>2.5%</span>
              <span>6.0%</span>
            </div>
          </div>

          {/* Lender Margin Spread */}
          <div className="p-4 sb-terminal-card sb-accent-emerald space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-neutral-300 font-bold">Credit Spread (bps)</span>
              <span className="font-mono font-black text-emerald-400">
                +{lenderSpreadBps} bps ({calculatedCredit.spreadPct.toFixed(2)}%)
              </span>
            </div>
            <input
              type="range"
              min="400"
              max="900"
              step="25"
              value={lenderSpreadBps}
              onChange={(e) => setLenderSpreadBps(Number(e.target.value))}
              className="w-full accent-emerald-400 cursor-pointer"
            />
            <div className="text-[10px] text-neutral-400 flex justify-between">
              <span>+400 bps</span>
              <span>+900 bps (Distressed)</span>
            </div>
          </div>

          {/* Upfront OID Fee */}
          <div className="p-4 sb-terminal-card sb-accent-amber space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-neutral-300 font-bold">Upfront OID Fee</span>
              <span className="font-mono font-black text-amber-300">
                {upfrontOidFeePct.toFixed(2)}% (${calculatedCredit.upfrontOidIncomeM.toFixed(2)}M)
              </span>
            </div>
            <input
              type="range"
              min="0.5"
              max="4.0"
              step="0.25"
              value={upfrontOidFeePct}
              onChange={(e) => setUpfrontOidFeePct(Number(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
            />
            <div className="text-[10px] text-neutral-400 flex justify-between">
              <span>0.5%</span>
              <span>4.0%</span>
            </div>
          </div>
        </div>

        {/* Scorecard */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 sb-terminal-card sb-accent-purple space-y-1.5">
            <span className="text-[10px] uppercase font-bold text-neutral-400">All-in Coupon Yield</span>
            <div className="text-2xl font-black text-purple-300">{calculatedCredit.allInCouponRate.toFixed(2)}% / yr</div>
            <p className="text-[11px] text-neutral-400">Calculated from your SOFR + spread inputs</p>
          </div>

          <div className="p-4 sb-terminal-card sb-accent-emerald space-y-1.5">
            <span className="text-[10px] uppercase font-bold text-neutral-400">Annual Interest Cash Flow</span>
            <div className="text-2xl font-black text-emerald-400">${calculatedCredit.annualInterestIncomeM.toFixed(2)}M / yr</div>
            <p className="text-[11px] text-neutral-400">Principal × modeled all-in coupon</p>
          </div>

          <div className="p-4 sb-terminal-card sb-accent-amber space-y-1.5">
            <span className="text-[10px] uppercase font-bold text-neutral-400">Upfront Closing Fee (OID)</span>
            <div className="text-2xl font-black text-amber-300">${calculatedCredit.upfrontOidIncomeM.toFixed(2)}M</div>
            <p className="text-[11px] text-neutral-400">Principal × modeled OID percentage</p>
          </div>

          <div className="p-4 sb-terminal-card sb-accent-cyan space-y-1.5">
            <span className="text-[10px] uppercase font-bold text-cyan-400">Total Modeled Revenue</span>
            <div className="text-2xl font-black text-cyan-300">${calculatedCredit.totalLifetimeIncomeM.toFixed(2)}M</div>
            <p className="text-[11px] text-neutral-400">Over {loanTenorYears}-year modeled loan tenor</p>
          </div>
        </div>
      </div>

      {/* 4. HONEST EMPTY STATE: ON-CHAIN TOKENIZED RWA CREDIT */}
      <div
        data-testid="credit-rwa-empty-state"
        className="p-4 sm:p-5 sb-terminal-frame sb-accent-purple space-y-3 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Coins className="w-4 h-4 text-cyan-400 shrink-0" />
              On-Chain Tokenized Real World Asset (RWA) Credit Matrix
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Live on-chain oracle integration not connected
            </p>
          </div>
          <span className="text-[10px] font-mono px-2.5 py-1 rounded bg-slate-900 text-slate-300 border border-slate-700 shrink-0">
            0 Live Feeds
          </span>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          No synthetic AUM or APY figures are displayed. On-chain tokenized credit products will appear here only when connected to a verified live reserve oracle.
        </p>
      </div>
    </div>
  );
};
