import { money, moneyShort, pct, plural, signedPct } from "./format";

describe("format", () => {
  it("formats dollars without cents", () => {
    expect(money(97380.4)).toBe("$97,380");
    expect(money(-68580)).toBe("-$68,580");
    expect(money(null)).toBe("—");
  });

  it("shortens large amounts for cards", () => {
    expect(moneyShort(189000)).toBe("$189k");
    expect(moneyShort(1_250_000)).toBe("$1.3M");
    expect(moneyShort(-450)).toBe("-$450");
    expect(moneyShort(undefined)).toBe("—");
  });

  it("formats percentages from fractions", () => {
    expect(pct(0.4153)).toBe("41.5%");
    expect(pct(0.07, 2)).toBe("7.00%");
    expect(pct(null)).toBe("—");
  });

  it("signs what-if adjustments", () => {
    expect(signedPct(0.2)).toBe("+20%");
    expect(signedPct(-0.1)).toBe("-10%");
    expect(signedPct(0)).toBe("0%");
  });

  it("pluralizes", () => {
    expect(plural(1, "listing")).toBe("1 listing");
    expect(plural(30, "listing")).toBe("30 listings");
  });
});
