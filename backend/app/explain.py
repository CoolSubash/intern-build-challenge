"""Step-by-step formula breakdowns, so every number on screen traces back to an input or assumption."""

from app.assumptions import Assumptions
from app.finance import DealInputs, FlipResult, RentalResult
from app.scoring import money, pct


def _step(label: str, formula: str, value: float, fmt: str = "money") -> dict:
    return {"label": label, "formula": formula, "value": value, "format": fmt}


def flip_steps(i: DealInputs, f: FlipResult, a: Assumptions) -> list[dict]:
    return [
        _step("Purchase price", "List price", i.list_price),
        _step("Buyer closing costs", f"{money(i.list_price)} × {pct(a.purchase_closing_pct)}", f.purchase_closing),
        _step(
            "Repairs + contingency",
            f"{money(i.repair_estimate)} × (1 + {pct(a.repair_contingency_pct)})",
            f.repairs_with_contingency,
        ),
        _step(
            "Holding costs",
            f"{money(i.list_price)} × {pct(a.flip_holding_monthly_pct)}/mo × {a.flip_holding_months:g} months",
            f.holding_costs,
        ),
        _step("Total investment", "Price + closing + repairs + holding", f.total_investment),
        _step("Value after repair (ARV)", "Estimate", i.arv_estimate),
        _step("Selling costs", f"{money(i.arv_estimate)} × {pct(a.flip_selling_pct)}", f.selling_costs),
        _step("Net profit", "ARV − selling costs − total investment", f.net_profit),
        _step("ROI", "Net profit ÷ total investment", f.roi, "percent"),
        _step("70% rule max offer", f"70% × {money(i.arv_estimate)} − {money(i.repair_estimate)}", f.max_offer_70),
    ]


def rental_steps(i: DealInputs, r: RentalResult, a: Assumptions) -> list[dict]:
    return [
        _step("Gross yearly rent", f"{money(i.rent_estimate_monthly)} × 12", r.gross_annual_rent),
        _step("Vacancy loss", f"Gross rent × {pct(a.rental_vacancy_pct)}", r.vacancy_loss),
        _step(
            "Operating expenses", f"Gross rent × {pct(a.rental_opex_pct)} (tax, insurance, upkeep, mgmt)", r.operating_expenses
        ),
        _step("Net operating income (NOI)", "Gross − vacancy − expenses", r.noi),
        _step("All-in cost", "Price + closing + repairs with contingency", r.all_in_cost),
        _step("Cap rate", "NOI ÷ all-in cost", r.cap_rate, "percent"),
        _step(
            "Mortgage payment",
            f"{money(r.loan_amount)} loan, {pct(a.interest_rate, 2)}, {a.loan_years} years",
            r.monthly_mortgage,
        ),
        _step("Yearly cash flow", "NOI − 12 × mortgage payment", r.annual_cash_flow),
        _step(
            "Cash invested",
            f"Down payment {pct(a.down_payment_pct, 0)} + closing + repairs",
            r.cash_invested,
        ),
        _step("Cash-on-cash return", "Yearly cash flow ÷ cash invested", r.cash_on_cash, "percent"),
    ]
