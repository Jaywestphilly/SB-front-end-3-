import React from "react";

interface Web3WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// Polkadot & synthetic Web3 wallet modal retired — Stock Bloc settles agent calls via x402 Base USDC.
export const Web3WalletModal: React.FC<Web3WalletModalProps> = () => null;

export default Web3WalletModal;
