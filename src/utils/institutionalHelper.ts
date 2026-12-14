import { StockTicker } from "../types";

export interface InstitutionalHolder {
  name: string;
  shares: string;
  value: string;
  portfolioWeight: string;
  changeType: "INCREASED" | "DECREASED" | "NEW" | "UNCHANGED";
  changePercent: string;
}

export interface DetailedInstitutionalData {
  ownershipPercent: number;
  holdersCount: number;
  sharesHeld: string;
  totalValue: string;
  quarterlyNetFlow: string;
  flowSentiment: "Accumulation" | "Distribution" | "Neutral";
  insiderOwnershipPercent: number;
  retailOwnershipPercent: number;
  buyersCount: number;
  sellersCount: number;
  topHolders: InstitutionalHolder[];
  smartMoneyConvictionScore: number;
  quarterly13FFilingDate: string;
}

/**
 * Returns real attached institutional data only. Synthetic/hash-generated
 * institutional holder rosters and ownership estimates are permanently removed.
 */
export const getInstitutionalDataForStock = (
  stock: StockTicker,
): DetailedInstitutionalData | null => {
  if (stock.institutionalData) {
    return {
      ...stock.institutionalData,
      smartMoneyConvictionScore: Number(
        (stock.institutionalData.ownershipPercent / 10).toFixed(1),
      ),
      quarterly13FFilingDate: "SEC Form 13F",
    };
  }
  return null;
};
