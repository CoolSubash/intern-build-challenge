from dataclasses import replace

import pytest

from app import scoring
from app.assumptions import Assumptions
from app.data_quality import Issue
from app.finance import DealInputs, analyze_flip, analyze_rental

A = Assumptions()
GOOD = DealInputs(list_price=100_000, arv_estimate=200_000, repair_estimate=20_000, rent_estimate_monthly=1_500)


def flip_with(profit: float, roi: float):
    return replace(analyze_flip(GOOD, A), net_profit=profit, roi=roi)


def rental_with(coc: float, cap: float, cash_flow: float):
    return replace(
        analyze_rental(GOOD, A), cash_on_cash=coc, cap_rate=cap, annual_cash_flow=cash_flow, monthly_cash_flow=cash_flow / 12
    )


class TestFlipRating:
    @pytest.mark.parametrize(
        ("profit", "roi", "expected"),
        [
            (30_000, 0.15, "great"),  # exactly on both thresholds
            (29_999, 0.30, "ok"),  # profit just under great
            (50_000, 0.149, "ok"),  # ROI just under great
            (15_000, 0.08, "ok"),  # exactly on ok thresholds
            (14_999, 0.30, "pass"),
            (40_000, 0.079, "pass"),
            (-5_000, -0.02, "pass"),
        ],
    )
    def test_thresholds(self, profit, roi, expected):
        assert scoring.rate_flip(flip_with(profit, roi), A).rating == expected

    def test_thresholds_follow_assumptions(self):
        picky = A.model_copy(update={"flip_great_profit": 60_000})
        assert scoring.rate_flip(flip_with(54_000, 0.4), picky).rating == "ok"

    def test_reasons_explain_the_numbers(self):
        verdict = scoring.rate_flip(analyze_flip(GOOD, A), A)
        texts = " | ".join(r.text for r in verdict.reasons)
        assert "Net profit $54,000" in texts
        assert "ROI 41.5%" in texts
        assert "Meets the 70% rule" in texts


class TestRentalRating:
    @pytest.mark.parametrize(
        ("coc", "cap", "cash_flow", "expected"),
        [
            (0.10, 0.08, 5_000, "great"),
            (0.12, 0.079, 5_000, "ok"),  # cap just under great
            (0.05, 0.06, 1, "ok"),
            (0.06, 0.07, 0, "pass"),  # no positive cash flow
            (0.049, 0.09, 2_000, "pass"),
        ],
    )
    def test_thresholds(self, coc, cap, cash_flow, expected):
        assert scoring.rate_rental(rental_with(coc, cap, cash_flow), A).rating == expected


class TestVerdictAndRanking:
    def test_blocking_issue_overrides_good_numbers(self):
        blocking = [Issue("price_outlier", "blocking", "list_price", "Price $12 looks like a typo.")]
        v = scoring.verdict_for("flip", analyze_flip(GOOD, A), analyze_rental(GOOD, A), blocking, A)
        assert v.rating == "check_data"

    def test_warning_does_not_override_rating(self):
        warning = [Issue("baths_exceed_beds", "warning", "baths", "odd")]
        v = scoring.verdict_for("flip", analyze_flip(GOOD, A), analyze_rental(GOOD, A), warning, A)
        assert v.rating == "great"

    def test_missing_numbers_mean_check_data(self):
        assert scoring.verdict_for("rental", None, None, [], A).rating == "check_data"

    @pytest.mark.parametrize(
        ("status", "rating", "eligible"),
        [
            ("Active", "great", True),
            ("New", "ok", True),
            ("Pending", "great", False),  # under contract: not actionable
            ("Active", "pass", False),
            ("Active", "check_data", False),
            (None, "great", True),
        ],
    )
    def test_top_pick_eligibility(self, status, rating, eligible):
        assert scoring.is_top_pick_eligible({"status": status}, rating) is eligible

    def test_context_reasons(self):
        reasons = scoring.context_reasons({"status": "Pending", "days_listed": 74}, [])
        texts = [r.text for r in reasons]
        assert any("Pending" in t for t in texts)
        assert any("74 days" in t for t in texts)
        assert scoring.context_reasons({"status": "Active", "days_listed": 10}, []) == []


def test_money_and_pct_formatting():
    assert scoring.money(-1234.4) == "-$1,234"
    assert scoring.money(54_000) == "$54,000"
    assert scoring.pct(0.4153) == "41.5%"
