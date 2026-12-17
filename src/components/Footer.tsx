import React from "react";
import { StockBlocLogo } from "./StockBlocLogo";
import { ShieldAlert, Globe, Radio, Youtube } from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { trackEvent } from "../utils/analytics";
import { ViewTab } from "../types";
import { LABS_NOTE } from "../features/labs/labsCatalog";

interface FooterProps {
  onSelectTab: (tab: ViewTab) => void;
  onOpenLinktree: () => void;
  onOpenDataStatus: () => void;
  onOpenAiCopilot?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  onSelectTab,
  onOpenDataStatus,
}) => {
  return (
    <footer className="w-full bg-[#020608] border-t border-cyan-500/25 text-neutral-300 font-mono text-xs py-8 px-4 mt-12 select-none">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Educational Disclaimer Banner */}
        <div className="p-4 bg-[#04141d]/70 border border-amber-500/35 text-amber-200/90 font-sans text-xs sm:text-sm leading-relaxed flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong className="text-amber-400 font-mono font-bold uppercase tracking-wider block mb-1">
              Educational Intelligence &amp; Legal Disclaimer
            </strong>
            For educational and informational purposes only. Content is not financial, investment, or legal advice. All investments carry risk of capital loss. Past performance does not indicate future results. Verify independent SEC filings before executing trades.
          </div>
        </div>

        {/* Brand, Links & Data Status Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-cyan-500/20 items-start">
          {/* Brand & Legal */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <StockBlocLogo size="sm" showText={false} />
              <span className="font-extrabold text-white text-base tracking-wider font-mono">
                STOCK BLOC<span className="text-cyan-400">.</span>
              </span>
            </div>
            <p className="text-neutral-400 font-sans text-xs leading-relaxed max-w-md">
              Plain-language tracking of SEC filings, institutional 13F moves, and market changes for everyday investors.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono">
              <a
                href="/about"
                onClick={(e) => {
                  if (
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  e.preventDefault();
                  triggerHaptic("selection");
                  onSelectTab("brand");
                }}
                className="text-cyan-400 hover:text-cyan-300 underline cursor-pointer"
              >
                About &amp; Manifesto
              </a>
              <span className="text-neutral-600">·</span>
              <a
                href="/labs"
                onClick={(e) => {
                  if (
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  e.preventDefault();
                  triggerHaptic("selection");
                  onSelectTab("labs");
                }}
                className="text-neutral-300 hover:text-cyan-300 underline transition-colors"
              >
                Labs
              </a>
              <span className="text-neutral-600">·</span>
              <a
                href="/war-gov-ufo"
                onClick={(e) => {
                  if (
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  e.preventDefault();
                  triggerHaptic("selection");
                  onSelectTab("war_gov_ufo");
                }}
                className="text-neutral-300 hover:text-cyan-300 underline transition-colors"
              >
                Defense &amp; Aerospace
              </a>
              <span className="text-neutral-600">·</span>
              <a
                href="/bloc"
                onClick={(e) => {
                  if (
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  e.preventDefault();
                  triggerHaptic("selection");
                  onSelectTab("bloc");
                }}
                className="text-neutral-300 hover:text-cyan-300 underline transition-colors"
              >
                The Bloc
              </a>
              <span className="text-neutral-600">·</span>
              <a
                href="/terms"
                onClick={(e) => {
                  if (
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  e.preventDefault();
                  onSelectTab("terms");
                }}
                className="text-neutral-300 hover:text-cyan-300 underline transition-colors"
              >
                Terms of Service
              </a>
              <span className="text-neutral-600">·</span>
              <a
                href="/privacy"
                onClick={(e) => {
                  if (
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  e.preventDefault();
                  onSelectTab("privacy");
                }}
                className="text-neutral-300 hover:text-cyan-300 underline transition-colors"
              >
                Privacy Policy
              </a>
            </div>
            <p className="text-[11px] text-neutral-500 font-sans leading-snug max-w-md">
              <span className="text-neutral-400 font-medium">Labs:</span>{" "}
              {LABS_NOTE}
            </p>
          </div>

          {/* Data Status & Social Links */}
          <div className="space-y-3 md:justify-self-end w-full md:max-w-xs">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onOpenDataStatus();
              }}
              className="w-full py-2 px-3 bg-[#04141d] border border-cyan-500/35 hover:border-cyan-400 text-cyan-200 hover:text-white text-xs font-mono font-bold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>Inspect Data Feed Status</span>
              <Radio className="w-3.5 h-3.5 text-cyan-400" />
            </button>

            <div className="flex items-center gap-2">
              <a
                href="https://x.com/thestockbloc?s=21"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  triggerHaptic("selection");
                  trackEvent("social_clicked");
                }}
                className="flex-1 py-2 bg-[#04141d]/80 border border-cyan-500/25 hover:border-cyan-400 text-cyan-300 flex items-center justify-center transition-colors cursor-pointer"
                title="Follow on X (Twitter)"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a
                href="https://youtube.com/@stockbloc"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  triggerHaptic("selection");
                  trackEvent("social_clicked");
                }}
                className="flex-1 py-2 bg-[#04141d]/80 border border-red-500/25 hover:border-red-400 text-red-400 flex items-center justify-center transition-colors cursor-pointer"
                title="Subscribe on YouTube"
              >
                <Youtube className="w-4 h-4" />
              </a>
              <a
                href="https://linktr.ee/stockbloc"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  triggerHaptic("selection");
                  trackEvent("social_clicked");
                }}
                className="flex-1 py-2 bg-[#04141d]/80 border border-emerald-500/25 hover:border-emerald-400 text-emerald-400 flex items-center justify-center transition-colors cursor-pointer"
                title="Community Linktree"
              >
                <Globe className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>

        {/* Copyright & Attribution */}
        <div className="pt-4 border-t border-cyan-500/20 flex flex-col sm:flex-row items-center justify-between text-[11px] text-neutral-400 gap-2">
          <span>
            &copy; {new Date().getFullYear()} STOCK BLOC. Founded by Jumanne Carter (Jay West Philly).
          </span>
          <span className="text-neutral-500 font-sans">
            Market &amp; SEC EDGAR filings data
          </span>
        </div>
      </div>
    </footer>
  );
};
