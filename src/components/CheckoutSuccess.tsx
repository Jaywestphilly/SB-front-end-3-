import React from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";

interface Props {
  onReturnHome?: () => void;
  onNavigateTab?: (tab: any) => void;
}

/**
 * Retired Stripe checkout success page.
 * Stock Bloc no longer uses Stripe checkout or prepaid credit bundles.
 */
export const CheckoutSuccess: React.FC<Props> = ({ onReturnHome, onNavigateTab }) => {
  return (
    <div className="max-w-2xl mx-auto my-12 p-8 rounded-2xl bg-neutral-900/90 border border-white/10 text-center space-y-5 font-sans">
      <div className="w-12 h-12 mx-auto rounded-full bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
        <ShieldCheck className="w-6 h-6 text-cyan-400" />
      </div>
      <h1 className="text-2xl font-black text-white uppercase tracking-wide">
        Stripe Checkout Retired
      </h1>
      <p className="text-sm text-neutral-300 leading-relaxed">
        Stock Bloc no longer uses Stripe checkout, recurring subscriptions, or prepaid API credit bundles. Agent API endpoints settle directly per call via x402 USDC on Base Mainnet.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          onClick={() => (onReturnHome ? onReturnHome() : (window.location.href = "/"))}
          className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return Home</span>
        </button>
        {onNavigateTab && (
          <button
            onClick={() => onNavigateTab("developers")}
            className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            Open x402 Portal
          </button>
        )}
      </div>
    </div>
  );
};

export default CheckoutSuccess;
