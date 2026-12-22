import React from "react";
import { ShieldCheck, ArrowRight, Terminal } from "lucide-react";

interface DotBtcWeb3HubProps {
  onNavigateTab?: (tab: any) => void;
}

/**
 * Retired Polkadot / synthetic Web3 vaults hub.
 * No synthetic BTC/DOT vaults, fabricated APY/TVL, or Polkadot wallet connections.
 * Agent commerce settles strictly via x402 USDC on Base Mainnet (eip155:8453).
 */
export const DotBtcWeb3Hub: React.FC<DotBtcWeb3HubProps> = ({ onNavigateTab }) => {
  return (
    <div className="max-w-3xl mx-auto my-10 p-6 sm:p-8 rounded-2xl bg-neutral-900/90 border border-cyan-500/30 space-y-6 font-sans text-white">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
          <ShieldCheck className="w-5 h-5 text-cyan-400" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-black uppercase tracking-wide">
            Base Mainnet x402 Settlement (USDC)
          </h1>
          <p className="text-xs font-mono text-neutral-400">
            Polkadot rails &amp; synthetic vaults have been retired
          </p>
        </div>
      </div>

      <p className="text-sm text-neutral-300 leading-relaxed">
        Stock Bloc has retired Polkadot (DOT) settlement rails and synthetic Web3 vaults. There are currently <strong className="text-white">0 active on-chain vaults</strong>. All autonomous agent API calls settle pay-per-call in USDC on Base Mainnet (<code className="text-cyan-300">eip155:8453</code>) via x402 v2 with Ed25519 verified delivery receipts.
      </p>

      <div className="flex flex-wrap gap-3">
        {onNavigateTab && (
          <button
            onClick={() => onNavigateTab("developers")}
            className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
          >
            <Terminal className="w-4 h-4" />
            <span>Open x402 Developer Portal</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
        <a
          href="/.well-known/receipts-pubkey.json"
          target="_blank"
          rel="noopener noreferrer"
          className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2"
        >
          <span>Receipts Public Key</span>
        </a>
      </div>
    </div>
  );
};

export default DotBtcWeb3Hub;
