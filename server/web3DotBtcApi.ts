import { Router } from "express";

export const web3DotBtcRouter = Router();

/**
 * Web3 Vaults & Retired Polkadot/Synthetic Proof Routes
 *
 * Hard product constraints:
 *  - ZERO synthetic vaults, fabricated TVL/APY, fake block heights, or mock balances.
 *  - Polkadot settlement rails & synthetic proof anchors are retired (HTTP 410 Gone).
 *  - Agent commerce settles exclusively via x402 USDC on Base Mainnet (eip155:8453)
 *    with Ed25519 Verified Delivery Receipts (/.well-known/receipts-pubkey.json).
 */

export interface NonCustodialVault {
  id: string;
  asset: string;
  name: string;
  strategy: string;
  chain: string;
  contractAddress: string;
  totalValueLocked: string;
  apy30d: string;
  sharpeRatio: number;
  maxDrawdown: string;
  managementFeePercent: number;
  performanceFeePercent: number;
  status: "ACTIVE" | "REBALANCING";
}

// Honest empty vault registry — no fabricated BTC or Polkadot TVL/APY vaults
const LIVE_VAULTS: NonCustodialVault[] = [];

// 1. Vaults endpoint returns an honest empty array (zero synthetic vaults)
web3DotBtcRouter.get("/vaults", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, private");
  return res.status(200).json({
    status: "ok",
    vaults: LIVE_VAULTS,
    totalVaults: 0,
    synthetic: false,
    note: "No live on-chain vaults are currently active.",
  });
});

// 2. Retired Polkadot & synthetic Web3 anchor / wallet connect routes -> 410 Gone
const retiredWeb3Handler = (_req: any, res: any) => {
  res.setHeader("Cache-Control", "no-store, private");
  return res.status(410).json({
    status: "retired",
    code: "POLKADOT_WEB3_RETIRED",
    error:
      "Polkadot and synthetic Web3 proof/wallet endpoints have been retired. Stock Bloc settles agent calls via x402 USDC on Base (eip155:8453) with Ed25519 verified receipts at /.well-known/receipts-pubkey.json.",
    settlementRail: "x402_base_usdc",
  });
};

web3DotBtcRouter.get("/proof-of-alpha", retiredWeb3Handler);
web3DotBtcRouter.post("/verify-prediction", retiredWeb3Handler);
web3DotBtcRouter.post("/wallets/connect", retiredWeb3Handler);
web3DotBtcRouter.all("/polkadot*", retiredWeb3Handler);
