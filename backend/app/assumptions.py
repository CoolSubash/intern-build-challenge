"""Investor assumptions: every number the deal math depends on that is not in the listing.

All rates are fractions (0.08 means 8%). Defaults are documented in docs/DESIGN.md and are
deliberately conservative rules of thumb, not market data. Maya can change every one in the UI.
"""

from pydantic import BaseModel, ConfigDict, Field


class Assumptions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # --- Shared ---
    purchase_closing_pct: float = Field(0.02, ge=0, le=0.10, description="Buyer closing costs, share of price")
    repair_contingency_pct: float = Field(0.10, ge=0, le=1.0, description="Buffer added on top of the repair estimate")

    # --- Flip (renovate and resell) ---
    flip_holding_months: float = Field(6, ge=0, le=36, description="Months from purchase to sale")
    flip_holding_monthly_pct: float = Field(
        0.01, ge=0, le=0.05, description="Monthly holding cost (loan interest, taxes, insurance, utilities), share of price"
    )
    flip_selling_pct: float = Field(0.08, ge=0, le=0.20, description="Agent commission + seller closing costs, share of ARV")

    # --- Rental (buy and hold) ---
    rental_vacancy_pct: float = Field(0.08, ge=0, le=0.5, description="Share of gross rent lost to vacancy")
    rental_opex_pct: float = Field(
        0.35, ge=0, le=0.9, description="Operating expenses (tax, insurance, repairs, management), share of gross rent"
    )
    down_payment_pct: float = Field(0.25, gt=0, le=1.0, description="Down payment, share of price")
    interest_rate: float = Field(0.07, ge=0, le=0.25, description="Annual mortgage interest rate")
    loan_years: int = Field(30, ge=1, le=40)

    # --- Maya's buy box: thresholds for the rating ---
    flip_great_profit: float = Field(30_000, ge=0)
    flip_great_roi: float = Field(0.15, ge=0)
    flip_ok_profit: float = Field(15_000, ge=0)
    flip_ok_roi: float = Field(0.08, ge=0)
    rental_great_coc: float = Field(0.10, ge=0)
    rental_great_cap: float = Field(0.08, ge=0)
    rental_ok_coc: float = Field(0.05, ge=0)


DEFAULT_ASSUMPTIONS = Assumptions()
