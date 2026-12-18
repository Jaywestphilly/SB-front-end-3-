import { IpoTrackerItem, MaTrackerItem, RegulatoryCaptureItem } from "../types";

// Hardcoded IPO valuations, M&A spreads/antitrust risk ratings, and regulatory moat/lobbying scores have been purged.
// Only verified live-sourced feeds with explicit source and timestamp may be displayed.
export const IPO_TRACKER_DATA: IpoTrackerItem[] = [];

export const MA_TRACKER_DATA: MaTrackerItem[] = [];

export const REGULATORY_CAPTURE_DATA: RegulatoryCaptureItem[] = [];
