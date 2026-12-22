"""Checks that decide whether a listing's numbers can be trusted.

Two severities:
  blocking - the math would be meaningless (missing price, impossible square footage).
             The deal is rated "check_data" and never appears in the Top 3.
  warning  - the numbers can be computed but something looks off (2 beds, 3 baths).
             The deal is still rated, and the warning is shown next to it.
"""

from dataclasses import asdict, dataclass
from datetime import date
from typing import Any, Literal

Severity = Literal["blocking", "warning"]

REQUIRED_MONEY_FIELDS = ("list_price", "arv_estimate", "repair_estimate", "rent_estimate_monthly")

MIN_PRICE = 10_000
MIN_SQFT, MAX_SQFT = 300, 15_000
MIN_SQFT_PER_BED = 250
MIN_PRICE_PER_SQFT, MAX_PRICE_PER_SQFT = 15, 1_000
MAX_MONTHLY_RENT_RATIO = 0.03  # rent above 3% of price per month is very unusual
MIN_MONTHLY_RENT_RATIO = 0.003
MAX_REPAIR_TO_PRICE = 0.75
MIN_YEAR_BUILT = 1800


@dataclass(frozen=True)
class Issue:
    code: str
    severity: Severity
    field: str
    message: str

    def to_dict(self) -> dict:
        return asdict(self)


def _num(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def check_property(p: dict[str, Any], current_year: int | None = None) -> list[Issue]:
    """Return every problem found on one listing. `p` uses the effective values (overrides applied)."""
    current_year = current_year or date.today().year
    issues: list[Issue] = []

    for field in REQUIRED_MONEY_FIELDS:
        v = _num(p.get(field))
        if v is None:
            issues.append(Issue("missing_value", "blocking", field, f"{field} is missing, so returns cannot be computed."))
        elif v < 0 or (v == 0 and field != "repair_estimate"):
            issues.append(Issue("invalid_value", "blocking", field, f"{field} is {v:,.0f}, which is not possible."))

    price = _num(p.get("list_price"))
    arv = _num(p.get("arv_estimate"))
    repairs = _num(p.get("repair_estimate"))
    rent = _num(p.get("rent_estimate_monthly"))
    sqft = _num(p.get("sqft"))
    beds = _num(p.get("beds"))
    baths = _num(p.get("baths"))
    year = _num(p.get("year_built"))

    if price is not None and 0 < price < MIN_PRICE:
        issues.append(Issue("price_outlier", "blocking", "list_price", f"Price ${price:,.0f} looks like a typo."))

    if sqft is None:
        issues.append(Issue("missing_value", "warning", "sqft", "Square footage is missing."))
    elif not MIN_SQFT <= sqft <= MAX_SQFT:
        issues.append(Issue("sqft_outlier", "blocking", "sqft", f"{sqft:,.0f} sqft is outside a believable range for a house."))
    else:
        if beds and sqft / beds < MIN_SQFT_PER_BED:
            issues.append(
                Issue(
                    "sqft_per_bed_low",
                    "warning",
                    "sqft",
                    f"{beds:.0f} beds in {sqft:,.0f} sqft is under {MIN_SQFT_PER_BED} sqft per bedroom. Verify sqft or bed count.",
                )
            )
        if price and price >= MIN_PRICE:
            ppsf = price / sqft
            if not MIN_PRICE_PER_SQFT <= ppsf <= MAX_PRICE_PER_SQFT:
                issues.append(
                    Issue(
                        "price_per_sqft_outlier",
                        "warning",
                        "list_price",
                        f"${ppsf:,.0f} per sqft is unusual. Check price or sqft.",
                    )
                )

    if beds is None or baths is None:
        issues.append(Issue("missing_value", "warning", "beds" if beds is None else "baths", "Bed or bath count is missing."))
    elif beds and baths > beds + 0.5:
        issues.append(
            Issue("baths_exceed_beds", "warning", "baths", f"{baths:g} baths for {beds:g} beds is unusual. Verify the listing.")
        )

    if price and price >= MIN_PRICE and arv is not None and arv > 0:
        if arv < price:
            issues.append(
                Issue(
                    "arv_below_price",
                    "warning",
                    "arv_estimate",
                    "Value after repair is below the asking price. The ARV may be stale.",
                )
            )
        if arv > price * 4:
            issues.append(Issue("arv_outlier", "warning", "arv_estimate", "ARV is over 4x the price. Verify the estimate."))

    if price and price >= MIN_PRICE and rent:
        ratio = rent / price
        if ratio > MAX_MONTHLY_RENT_RATIO:
            issues.append(
                Issue("rent_high", "warning", "rent_estimate_monthly", "Rent estimate is unusually high for this price.")
            )
        elif ratio < MIN_MONTHLY_RENT_RATIO:
            issues.append(Issue("rent_low", "warning", "rent_estimate_monthly", "Rent estimate is unusually low for this price."))

    if price and price >= MIN_PRICE and repairs is not None and repairs > price * MAX_REPAIR_TO_PRICE:
        issues.append(
            Issue("repairs_high", "warning", "repair_estimate", "Repairs exceed 75% of the price. Treat the estimate as a guess.")
        )

    if year is not None and not MIN_YEAR_BUILT <= year <= current_year + 1:
        issues.append(Issue("year_built_invalid", "warning", "year_built", f"Year built {year:.0f} is not plausible."))

    return issues


def has_blocking(issues: list[Issue]) -> bool:
    return any(i.severity == "blocking" for i in issues)
