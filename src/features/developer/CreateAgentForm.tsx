import React from "react";
import { ShieldCheck } from "lucide-react";

/**
 * Legacy agent registration form retired.
 * Stock Bloc uses zero-registration x402 pay-per-call USDC on Base Mainnet (eip155:8453).
 */
export function CreateAgentForm({
  onSuccess,
}: {
  onSuccess: () => void;
  currentAgentCount: number;
}) {
  return (
    <div className="sb-crystal-slab bg-[#041220]/85 border border-cyan-500/30 p-6 md:p-8 space-y-4 text-center">
      <ShieldCheck className="w-10 h-10 text-cyan-400 mx-auto" />
      <h2 className="text-xl font-black text-white uppercase tracking-wide">
        No Agent Registration Required
      </h2>
      <p className="text-sm text-neutral-300 max-w-lg mx-auto leading-relaxed">
        Agent account registration has been retired. Call any Stock Bloc endpoint directly with an x402 Base USDC wallet—no signup, no API key, and no subscription.
      </p>
      <button
        type="button"
        onClick={onSuccess}
        className="px-5 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs uppercase tracking-wider rounded-xl transition-colors cursor-pointer"
      >
        Back to Developer Portal
      </button>
    </div>
  );
}
