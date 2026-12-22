import React from "react";

export interface CheckoutItem {
  id: string;
  title: string;
  category: "playbook";
  price: number;
  displayPrice: string;
  features: string[];
  creditsGranted?: number;
}

interface Props {
  item: CheckoutItem | null;
  onClose: () => void;
  onSuccess?: (sessionId: string) => void;
  initialPaymentMethod?: "card" | "crypto";
}

// Stripe checkout modal retired — Stock Bloc does not use Stripe or subscriptions.
export const StripeCheckoutModal: React.FC<Props> = () => null;

export default StripeCheckoutModal;
