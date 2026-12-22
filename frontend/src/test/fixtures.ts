import type { DealList, DealSummary } from "../api/types";

export function makeDeal(overrides: Partial<DealSummary> = {}): DealSummary {
  return {
    id: "P021",
    rank: 1,
    address: "100 Test St",
    city: "Dallas",
    state: "TX",
    zip: "75236",
    property_type: "Single Family",
    beds: 3,
    baths: 2,
    sqft: 1600,
    list_price: 189000,
    days_listed: 10,
    status: "Active",
    rating: "great",
    reasons: [
      { kind: "good", text: "Net profit $97,380 after all costs (target $30,000+)" },
      { kind: "good", text: "ROI 41.6% on $233,820 invested" },
      { kind: "good", text: "Meets the 70% rule (max offer $225,000)" },
    ],
    notes: [],
    metrics: { net_profit: 97380, roi: 0.416, meets_70_rule: true, cap_rate: 0.118, cash_on_cash: 0.185, monthly_cash_flow: 1246 },
    issue_count: 0,
    has_blocking_issue: false,
    has_overrides: false,
    shortlisted: false,
    shortlist_strategy: null,
    top_pick_eligible: true,
    ...overrides,
  };
}

export function makeDealList(): DealList {
  const deals = [
    makeDeal(),
    makeDeal({ id: "P007", rank: 2, address: "200 Second Ave", metrics: { ...makeDeal().metrics, net_profit: 73460 } }),
    makeDeal({ id: "P022", rank: 3, address: "300 Pending Rd", status: "Pending", top_pick_eligible: false }),
    makeDeal({ id: "P023", rank: 4, address: "400 Fourth Ln" }),
    makeDeal({
      id: "P010",
      rank: 5,
      address: "500 Loser Ct",
      rating: "pass",
      top_pick_eligible: false,
      metrics: { ...makeDeal().metrics, net_profit: -68580 },
      reasons: [
        { kind: "bad", text: "Net profit -$68,580 after all costs (target $30,000+)" },
        { kind: "bad", text: "ROI -21.3% on $322,000 invested" },
        { kind: "warn", text: "Misses the 70% rule (max offer $151,500)" },
      ],
      notes: [{ kind: "warn", text: "3 baths for 2 beds is unusual. Verify the listing." }],
    }),
  ];
  return {
    strategy: "flip",
    ranking_explanation: "Ranked by rating, then by net profit.",
    total: 5,
    count: 5,
    top_picks: ["P021", "P007", "P023"],
    top_deals: deals.filter((d) => ["P021", "P007", "P023"].includes(d.id)),
    cities: ["Atlanta", "Dallas"],
    limit: 12,
    deals,
    next_cursor: null,
  };
}
