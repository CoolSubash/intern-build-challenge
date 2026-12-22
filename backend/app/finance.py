"""Deal math. Pure functions only: no database, no HTTP. This is the code Maya has to trust.

Formulas (all inputs in dollars, rates as fractions):

Flip
  repairs_with_contingency = repair_estimate * (1 + repair_contingency_pct)
  purchase_closing         = price * purchase_closing_pct
  holding_costs            = price * flip_holding_monthly_pct * flip_holding_months
  total_investment         = price + purchase_closing + repairs_with_contingency + holding_costs
  selling_costs            = arv * flip_selling_pct
  net_profit               = arv - selling_costs - total_investment
  roi                      = net_profit / total_investment
  max_offer_70             = 0.70 * arv - repair_estimate          (the "70% rule" screen)

Rental
  gross_annual_rent  = monthly_rent * 12
  noi                = gross_annual_rent * (1 - vacancy_pct - opex_pct)
  all_in_cost        = price + purchase_closing + repairs_with_contingency
  cap_rate           = noi / all_in_cost                            (cap rate on all-in cost)
  loan               = price * (1 - down_payment_pct)
  monthly_payment    = standard amortized mortgage payment
  annual_cash_flow   = noi - 12 * monthly_payment
  cash_invested      = price * down_payment_pct + purchase_closing + repairs_with_contingency
  cash_on_cash       = annual_cash_flow / cash_invested
  one_percent_ratio  = monthly_rent / all_in_cost                   (the "1% rule" screen)
"""

from dataclasses import asdict, dataclass

from app.assumptions import Assumptions


@dataclass(frozen=True)
class DealInputs:
    list_price: float
    arv_estimate: float
    repair_estimate: float
    rent_estimate_monthly: float


@dataclass(frozen=True)
class Scenario:
    """What-if adjustments, as fractions. repair_adj=0.2 means repairs cost 20% more."""

    arv_adj: float = 0.0
    repair_adj: float = 0.0
    rent_adj: float = 0.0

    def apply(self, inputs: DealInputs) -> DealInputs:
        return DealInputs(
            list_price=inputs.list_price,
            arv_estimate=inputs.arv_estimate * (1 + self.arv_adj),
            repair_estimate=inputs.repair_estimate * (1 + self.repair_adj),
            rent_estimate_monthly=inputs.rent_estimate_monthly * (1 + self.rent_adj),
        )

    @property
    def is_baseline(self) -> bool:
        return self.arv_adj == 0 and self.repair_adj == 0 and self.rent_adj == 0


@dataclass(frozen=True)
class FlipResult:
    purchase_closing: float
    repairs_with_contingency: float
    holding_costs: float
    total_investment: float
    selling_costs: float
    net_profit: float
    roi: float
    max_offer_70: float
    meets_70_rule: bool
    # How much worse can the estimates get before the deal stops making money?
    repair_overrun_buffer: float  # repairs can rise by this fraction before profit hits 0
    arv_drop_buffer: float  # ARV can fall by this fraction before profit hits 0

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class RentalResult:
    gross_annual_rent: float
    vacancy_loss: float
    operating_expenses: float
    noi: float
    all_in_cost: float
    cap_rate: float
    loan_amount: float
    monthly_mortgage: float
    annual_debt_service: float
    annual_cash_flow: float
    monthly_cash_flow: float
    cash_invested: float
    cash_on_cash: float
    one_percent_ratio: float
    meets_1_percent_rule: bool
    rent_drop_buffer: float  # rent can fall by this fraction before cash flow hits 0

    def to_dict(self) -> dict:
        return asdict(self)


def _safe_div(numerator: float, denominator: float) -> float:
    return numerator / denominator if denominator else 0.0


def monthly_mortgage_payment(principal: float, annual_rate: float, years: int) -> float:
    """Standard fixed-rate amortization: P * r / (1 - (1 + r)^-n), with r monthly."""
    if principal <= 0:
        return 0.0
    n = years * 12
    r = annual_rate / 12
    if r == 0:
        return principal / n
    return principal * r / (1 - (1 + r) ** -n)


def repairs_with_contingency(inputs: DealInputs, a: Assumptions) -> float:
    return inputs.repair_estimate * (1 + a.repair_contingency_pct)


def analyze_flip(inputs: DealInputs, a: Assumptions) -> FlipResult:
    price, arv = inputs.list_price, inputs.arv_estimate
    closing = price * a.purchase_closing_pct
    repairs = repairs_with_contingency(inputs, a)
    holding = price * a.flip_holding_monthly_pct * a.flip_holding_months
    total = price + closing + repairs + holding
    selling = arv * a.flip_selling_pct
    profit = arv - selling - total
    max_offer = 0.70 * arv - inputs.repair_estimate
    return FlipResult(
        purchase_closing=closing,
        repairs_with_contingency=repairs,
        holding_costs=holding,
        total_investment=total,
        selling_costs=selling,
        net_profit=profit,
        roi=_safe_div(profit, total),
        max_offer_70=max_offer,
        meets_70_rule=price <= max_offer,
        repair_overrun_buffer=_safe_div(profit, repairs),
        arv_drop_buffer=_safe_div(profit, arv * (1 - a.flip_selling_pct)),
    )


def analyze_rental(inputs: DealInputs, a: Assumptions) -> RentalResult:
    price = inputs.list_price
    gross = inputs.rent_estimate_monthly * 12
    vacancy = gross * a.rental_vacancy_pct
    opex = gross * a.rental_opex_pct
    noi = gross - vacancy - opex
    closing = price * a.purchase_closing_pct
    repairs = repairs_with_contingency(inputs, a)
    all_in = price + closing + repairs
    loan = price * (1 - a.down_payment_pct)
    payment = monthly_mortgage_payment(loan, a.interest_rate, a.loan_years)
    debt_service = payment * 12
    cash_flow = noi - debt_service
    cash_invested = price * a.down_payment_pct + closing + repairs
    one_pct = _safe_div(inputs.rent_estimate_monthly, all_in)
    return RentalResult(
        gross_annual_rent=gross,
        vacancy_loss=vacancy,
        operating_expenses=opex,
        noi=noi,
        all_in_cost=all_in,
        cap_rate=_safe_div(noi, all_in),
        loan_amount=loan,
        monthly_mortgage=payment,
        annual_debt_service=debt_service,
        annual_cash_flow=cash_flow,
        monthly_cash_flow=cash_flow / 12,
        cash_invested=cash_invested,
        cash_on_cash=_safe_div(cash_flow, cash_invested),
        one_percent_ratio=one_pct,
        meets_1_percent_rule=one_pct >= 0.01,
        rent_drop_buffer=_safe_div(cash_flow, noi),
    )
