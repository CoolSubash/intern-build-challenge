// Shapes returned by the FastAPI backend (see backend/app/deals.py).

export type Strategy = "flip" | "rental";
export type Rating = "great" | "ok" | "pass" | "check_data";
export type ReasonKind = "good" | "bad" | "warn" | "info";

export interface Reason {
  kind: ReasonKind;
  text: string;
}

export interface Issue {
  code: string;
  severity: "blocking" | "warning";
  field: string;
  message: string;
}

export interface DealMetrics {
  net_profit: number | null;
  roi: number | null;
  meets_70_rule: boolean | null;
  cap_rate: number | null;
  cash_on_cash: number | null;
  monthly_cash_flow: number | null;
}

export interface DealSummary {
  id: string;
  rank: number;
  address: string;
  city: string;
  state: string;
  zip: string | null;
  property_type: string | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  list_price: number | null;
  days_listed: number | null;
  status: string | null;
  rating: Rating;
  reasons: Reason[];
  notes: Reason[];
  metrics: DealMetrics;
  issue_count: number;
  has_blocking_issue: boolean;
  has_overrides: boolean;
  shortlisted: boolean;
  /** The plan the bookmark was saved for; null if not shortlisted or saved before plans existed. */
  shortlist_strategy: Strategy | null;
  top_pick_eligible: boolean;
}

export interface DealList {
  strategy: Strategy;
  ranking_explanation: string;
  total: number;
  count: number;
  top_picks: string[];
  /** The Top 3 in full, so they show even when page 1 is not loaded yet. */
  top_deals: DealSummary[];
  cities: string[];
  limit: number;
  /** This page only. */
  deals: DealSummary[];
  /** Pass back as `cursor` for the next page; null on the last page. */
  next_cursor: string | null;
}

export interface DealFilters {
  city?: string;
  max_price?: number;
  min_beds?: number;
  rating?: Rating;
  hide_pending?: boolean;
  q?: string;
}

export interface Step {
  label: string;
  formula: string;
  value: number;
  format: "money" | "percent";
}

export interface StrategyAnalysis<R> {
  rating: Rating;
  reasons: Reason[];
  result: R;
  steps: Step[];
}

export interface FlipResult {
  purchase_closing: number;
  repairs_with_contingency: number;
  holding_costs: number;
  total_investment: number;
  selling_costs: number;
  net_profit: number;
  roi: number;
  max_offer_70: number;
  meets_70_rule: boolean;
  repair_overrun_buffer: number;
  arv_drop_buffer: number;
}

export interface RentalResult {
  gross_annual_rent: number;
  noi: number;
  all_in_cost: number;
  cap_rate: number;
  monthly_mortgage: number;
  annual_cash_flow: number;
  monthly_cash_flow: number;
  cash_invested: number;
  cash_on_cash: number;
  one_percent_ratio: number;
  meets_1_percent_rule: boolean;
  rent_drop_buffer: number;
}

export interface Scenario {
  arv_adj: number;
  repair_adj: number;
  rent_adj: number;
}

export interface SensitivityTable {
  row_label: string;
  rows: number[];
  metric: "net_profit" | "cash_on_cash";
  grid: (number | null)[][];
}

export const OVERRIDABLE_FIELDS = [
  "arv_estimate",
  "repair_estimate",
  "rent_estimate_monthly",
  "sqft",
  "beds",
  "baths",
] as const;
export type OverridableField = (typeof OVERRIDABLE_FIELDS)[number];
export type Overrides = Partial<Record<OverridableField, number | null>>;

export interface PropertyRecord {
  id: string;
  address: string;
  city: string;
  state: string;
  zip: string | null;
  property_type: string | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  year_built: number | null;
  lot_sqft: number | null;
  list_price: number | null;
  arv_estimate: number | null;
  repair_estimate: number | null;
  rent_estimate_monthly: number | null;
  days_listed: number | null;
  status: string | null;
  source: string | null;
}

export interface DealDetail {
  property: PropertyRecord;
  effective: Record<OverridableField | "list_price", number | null>;
  overrides: Overrides;
  scenario: Scenario;
  issues: Issue[];
  context: Reason[];
  flip: StrategyAnalysis<FlipResult> | null;
  rental: StrategyAnalysis<RentalResult> | null;
  flip_rating: Rating;
  rental_rating: Rating;
  sensitivity: { repair_steps: number[]; flip: SensitivityTable; rental: SensitivityTable } | null;
  shortlist: { note: string; strategy: Strategy | null; created_at: string } | null;
  assumptions: Assumptions;
}

export type PlanFilter = Strategy | "unset";

export interface ShortlistEntry {
  property_id: string;
  note: string;
  strategy: Strategy | null;
  created_at: string;
  deal: DealSummary;
  compare: {
    list_price: number | null;
    arv_estimate: number | null;
    repair_estimate: number | null;
    rent_estimate_monthly: number | null;
    flip_rating: Rating;
    rental_rating: Rating;
    total_investment: number | null;
    max_offer_70: number | null;
    repair_overrun_buffer: number | null;
    noi: number | null;
    cash_invested: number | null;
  };
}

export interface Assumptions {
  purchase_closing_pct: number;
  repair_contingency_pct: number;
  flip_holding_months: number;
  flip_holding_monthly_pct: number;
  flip_selling_pct: number;
  rental_vacancy_pct: number;
  rental_opex_pct: number;
  down_payment_pct: number;
  interest_rate: number;
  loan_years: number;
  flip_great_profit: number;
  flip_great_roi: number;
  flip_ok_profit: number;
  flip_ok_roi: number;
  rental_great_coc: number;
  rental_great_cap: number;
  rental_ok_coc: number;
}

export interface AssumptionsResponse {
  values: Assumptions;
  defaults: Assumptions;
}
