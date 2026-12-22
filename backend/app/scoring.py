"""Turns the deal math into a rating Maya can read, with the reasons behind it.

There is no hidden score. A deal's rating comes from plain threshold checks (Maya's "buy box",
editable in Assumptions), and the ranking is one visible metric:

  flip   -> sorted by net profit (dollars Maya keeps)
  rental -> sorted by cash-on-cash return (return on the cash she puts in)

Within the ranking, rating tier comes first (great > ok > pass > check_data), then the metric.
Top 3 = the first three deals that are not blocked by bad data and not already under contract.
"""

from dataclasses import dataclass, field
from typing import Any, Literal

from app.assumptions import Assumptions
from app.data_quality import Issue, has_blocking
from app.finance import FlipResult, RentalResult

Strategy = Literal["flip", "rental"]
Rating = Literal["great", "ok", "pass", "check_data"]
ReasonKind = Literal["good", "bad", "warn", "info"]

RATING_ORDER: dict[str, int] = {"great": 3, "ok": 2, "pass": 1, "check_data": 0}
STALE_LISTING_DAYS = 60
UNAVAILABLE_STATUSES = {"pending"}


@dataclass(frozen=True)
class Reason:
    kind: ReasonKind
    text: str

    def to_dict(self) -> dict[str, str]:
        return {"kind": self.kind, "text": self.text}


@dataclass
class Verdict:
    rating: Rating
    reasons: list[Reason] = field(default_factory=list)


def money(v: float) -> str:
    sign = "-" if v < 0 else ""
    return f"{sign}${abs(v):,.0f}"


def pct(v: float, digits: int = 1) -> str:
    return f"{v * 100:.{digits}f}%"


def rate_flip(f: FlipResult, a: Assumptions) -> Verdict:
    if f.net_profit >= a.flip_great_profit and f.roi >= a.flip_great_roi:
        rating: Rating = "great"
    elif f.net_profit >= a.flip_ok_profit and f.roi >= a.flip_ok_roi:
        rating = "ok"
    else:
        rating = "pass"

    reasons = [
        Reason(
            "good" if f.net_profit >= a.flip_ok_profit else "bad",
            f"Net profit {money(f.net_profit)} after all costs (target {money(a.flip_great_profit)}+)",
        ),
        Reason("good" if f.roi >= a.flip_ok_roi else "bad", f"ROI {pct(f.roi)} on {money(f.total_investment)} invested"),
        Reason(
            "good" if f.meets_70_rule else "warn",
            f"{'Meets' if f.meets_70_rule else 'Misses'} the 70% rule (max offer {money(f.max_offer_70)})",
        ),
    ]
    if f.net_profit > 0:
        kind: ReasonKind = "good" if f.repair_overrun_buffer >= 0.5 else "warn"
        reasons.append(Reason(kind, f"Still profitable if repairs run {pct(f.repair_overrun_buffer, 0)} over"))
    return Verdict(rating, reasons)


def rate_rental(r: RentalResult, a: Assumptions) -> Verdict:
    if r.cash_on_cash >= a.rental_great_coc and r.cap_rate >= a.rental_great_cap:
        rating: Rating = "great"
    elif r.cash_on_cash >= a.rental_ok_coc and r.annual_cash_flow > 0:
        rating = "ok"
    else:
        rating = "pass"

    reasons = [
        Reason(
            "good" if r.cash_on_cash >= a.rental_ok_coc else "bad",
            f"Cash-on-cash {pct(r.cash_on_cash)} (target {pct(a.rental_great_coc, 0)}+)",
        ),
        Reason(
            "good" if r.monthly_cash_flow > 0 else "bad",
            f"Cash flow {money(r.monthly_cash_flow)}/month after mortgage",
        ),
        Reason(
            "good" if r.cap_rate >= a.rental_great_cap else "warn",
            f"Cap rate {pct(r.cap_rate)} on all-in cost",
        ),
        Reason(
            "good" if r.meets_1_percent_rule else "warn",
            f"Rent is {pct(r.one_percent_ratio, 2)} of all-in cost ({'meets' if r.meets_1_percent_rule else 'misses'} the 1% rule)",
        ),
    ]
    return Verdict(rating, reasons)


def context_reasons(prop: dict[str, Any], issues: list[Issue]) -> list[Reason]:
    """Notes that apply to either strategy: availability, negotiating leverage, data warnings."""
    out: list[Reason] = []
    status = (prop.get("status") or "").lower()
    if status in UNAVAILABLE_STATUSES:
        out.append(Reason("warn", "Pending: already under contract, likely unavailable"))
    days = prop.get("days_listed")
    if days is not None and days >= STALE_LISTING_DAYS:
        out.append(Reason("info", f"Listed {days} days: seller may negotiate"))
    for issue in issues:
        out.append(Reason("warn", issue.message))
    return out


def verdict_for(
    strategy: Strategy, flip: FlipResult | None, rental: RentalResult | None, issues: list[Issue], a: Assumptions
) -> Verdict:
    if has_blocking(issues) or flip is None or rental is None:
        return Verdict("check_data", [Reason("bad", "Data problem: fix the listing before trusting any number")])
    return rate_flip(flip, a) if strategy == "flip" else rate_rental(rental, a)


def primary_metric(strategy: Strategy, flip: FlipResult | None, rental: RentalResult | None) -> float:
    if strategy == "flip":
        return flip.net_profit if flip else float("-inf")
    return rental.cash_on_cash if rental else float("-inf")


def is_top_pick_eligible(prop: dict[str, Any], rating: Rating) -> bool:
    if rating in ("check_data", "pass"):
        return False
    return (prop.get("status") or "").lower() not in UNAVAILABLE_STATUSES


RANKING_EXPLANATION = {
    "flip": "Ranked by rating, then by net profit after purchase, repair, holding and selling costs.",
    "rental": "Ranked by rating, then by cash-on-cash return: yearly cash flow after the mortgage divided by cash invested.",
}
