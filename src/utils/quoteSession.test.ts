import { describe, it, expect } from "vitest";
import { formatCheckedTimeEt, getQuoteSessionInfo } from "./timeUtils";

describe("quote session and ET timestamp helpers", () => {
  it("formats asOf time in plain Eastern Time", () => {
    expect(formatCheckedTimeEt("2026-12-14T14:04:00Z")).toBe("Checked 9:04 AM ET.");
  });

  it("labels a prior-day Friday close as Fri close and Fri instead of Today", () => {
    const info = getQuoteSessionInfo("2026-12-11T21:00:00Z", {
      symbol: "NVDA",
      now: new Date("2026-12-14T16:00:00Z"), // Mon Dec 14, 11:00 AM ET
    });

    expect(info.isTodayEt).toBe(false);
    expect(info.pricePrefix).toBe("Fri close");
    expect(info.changePeriodLabel).toBe("Fri");
    expect(info.statsPrefix).toBe("Fri");
    expect(info.asOfEt).toBe("Fri, Dec 11, 4:00 PM ET");
  });

  it("labels a Monday pre-open quote (9:09 AM ET) as Fri close instead of Today", () => {
    const info = getQuoteSessionInfo("2026-12-14T14:09:28Z", {
      symbol: "NVDA",
      now: new Date("2026-12-14T14:10:00Z"), // Mon Dec 14, 9:10 AM ET
    });

    expect(info.isTodayEt).toBe(false);
    expect(info.pricePrefix).toBe("Fri close");
    expect(info.changePeriodLabel).toBe("Fri");
    expect(info.asOfEt).toBe("Mon, Dec 14, 9:09 AM ET");
  });

  it("uses Today only when the quote timestamp is from today's regular trading session in America/New_York", () => {
    const info = getQuoteSessionInfo("2026-12-14T15:30:00Z", {
      symbol: "NVDA",
      now: new Date("2026-12-14T15:35:00Z"), // Mon Dec 14, 10:35 AM ET
    });

    expect(info.isTodayEt).toBe(true);
    expect(info.pricePrefix).toBeNull();
    expect(info.changePeriodLabel).toBe("Today");
    expect(info.statsPrefix).toBe("Today's");
    expect(info.asOfEt).toBe("Mon, Dec 14, 10:30 AM ET");
  });

  it("never labels a missing quote timestamp as Today", () => {
    const info = getQuoteSessionInfo(undefined, { symbol: "NVDA" });
    expect(info.isTodayEt).toBe(false);
    expect(info.changePeriodLabel).not.toBe("Today");
  });
});
