"""Deal math checked against numbers worked out by hand (see the comments), not against the code itself.

Worked example used throughout, with default assumptions:
  price 100,000 | ARV 200,000 | repairs 20,000 | rent 1,500/month
"""

import pytest

from app.assumptions import Assumptions
from app.finance import DealInputs, Scenario, analyze_flip, analyze_rental, monthly_mortgage_payment

A = Assumptions()
DEAL = DealInputs(list_price=100_000, arv_estimate=200_000, repair_estimate=20_000, rent_estimate_monthly=1_500)


class TestMortgage:
    def test_matches_published_amortization_table(self):
        # $75,000 at 7% for 30 years is $498.98/month in any standard amortization table.
        assert monthly_mortgage_payment(75_000, 0.07, 30) == pytest.approx(498.98, abs=0.01)

    def test_zero_interest_is_straight_division(self):
        assert monthly_mortgage_payment(120_000, 0.0, 30) == pytest.approx(333.33, abs=0.01)

    def test_no_loan_no_payment(self):
        assert monthly_mortgage_payment(0, 0.07, 30) == 0


class TestFlip:
    def test_worked_example(self):
        f = analyze_flip(DEAL, A)
        assert f.purchase_closing == pytest.approx(2_000)  # 100k * 2%
        assert f.repairs_with_contingency == pytest.approx(22_000)  # 20k * 1.10
        assert f.holding_costs == pytest.approx(6_000)  # 100k * 1% * 6 months
        assert f.total_investment == pytest.approx(130_000)  # 100k + 2k + 22k + 6k
        assert f.selling_costs == pytest.approx(16_000)  # 200k * 8%
        assert f.net_profit == pytest.approx(54_000)  # 200k - 16k - 130k
        assert f.roi == pytest.approx(54_000 / 130_000)  # 41.5%

    def test_seventy_percent_rule(self):
        f = analyze_flip(DEAL, A)
        assert f.max_offer_70 == pytest.approx(120_000)  # 0.7 * 200k - 20k
        assert f.meets_70_rule is True
        pricey = DealInputs(130_000, 200_000, 20_000, 1_500)
        assert analyze_flip(pricey, A).meets_70_rule is False

    def test_buffers_say_how_wrong_estimates_can_be(self):
        f = analyze_flip(DEAL, A)
        # Repairs (with contingency) of 22k can grow by 54k before profit is zero.
        assert f.repair_overrun_buffer == pytest.approx(54_000 / 22_000)
        # Each ARV dollar lost costs 0.92 after selling costs: 54k / (200k * 0.92).
        assert f.arv_drop_buffer == pytest.approx(54_000 / 184_000)

    def test_buffer_is_exact_break_even(self):
        f = analyze_flip(DEAL, A)
        at_break_even = Scenario(repair_adj=f.repair_overrun_buffer).apply(DEAL)
        # repair_adj is applied to the raw estimate; contingency scales with it, so profit hits 0.
        assert analyze_flip(at_break_even, A).net_profit == pytest.approx(0, abs=0.01)

    def test_losing_deal_has_negative_profit_and_roi(self):
        bad = DealInputs(list_price=190_000, arv_estimate=200_000, repair_estimate=30_000, rent_estimate_monthly=1_000)
        f = analyze_flip(bad, A)
        assert f.net_profit < 0
        assert f.roi < 0
        assert f.repair_overrun_buffer < 0

    def test_assumptions_change_the_answer(self):
        longer = A.model_copy(update={"flip_holding_months": 12})
        # 6 extra months at $1,000/month
        assert analyze_flip(DEAL, longer).net_profit == pytest.approx(54_000 - 6_000)


class TestRental:
    def test_worked_example(self):
        r = analyze_rental(DEAL, A)
        assert r.gross_annual_rent == pytest.approx(18_000)
        assert r.vacancy_loss == pytest.approx(1_440)  # 8%
        assert r.operating_expenses == pytest.approx(6_300)  # 35%
        assert r.noi == pytest.approx(10_260)
        assert r.all_in_cost == pytest.approx(124_000)  # 100k + 2k closing + 22k repairs
        assert r.cap_rate == pytest.approx(10_260 / 124_000)  # 8.27%
        assert r.loan_amount == pytest.approx(75_000)
        assert r.monthly_mortgage == pytest.approx(498.98, abs=0.01)
        assert r.annual_cash_flow == pytest.approx(10_260 - 498.98 * 12, abs=0.2)  # ~4,272
        assert r.cash_invested == pytest.approx(49_000)  # 25k down + 2k + 22k
        assert r.cash_on_cash == pytest.approx(4_272.24 / 49_000, abs=1e-4)  # ~8.7%

    def test_one_percent_rule(self):
        r = analyze_rental(DEAL, A)
        assert r.one_percent_ratio == pytest.approx(1_500 / 124_000)
        assert r.meets_1_percent_rule is True
        low_rent = DealInputs(100_000, 200_000, 20_000, 1_000)
        assert analyze_rental(low_rent, A).meets_1_percent_rule is False

    def test_rent_drop_buffer_is_break_even(self):
        r = analyze_rental(DEAL, A)
        at_break_even = Scenario(rent_adj=-r.rent_drop_buffer).apply(DEAL)
        assert analyze_rental(at_break_even, A).annual_cash_flow == pytest.approx(0, abs=0.01)

    def test_all_cash_purchase_has_no_mortgage(self):
        cash = A.model_copy(update={"down_payment_pct": 1.0})
        r = analyze_rental(DEAL, cash)
        assert r.monthly_mortgage == 0
        assert r.annual_cash_flow == pytest.approx(r.noi)


class TestScenario:
    def test_repairs_plus_twenty_percent(self):
        adjusted = Scenario(repair_adj=0.2).apply(DEAL)
        assert adjusted.repair_estimate == pytest.approx(24_000)
        # 24k * 1.1 = 26.4k repairs, 4.4k more than baseline
        assert analyze_flip(adjusted, A).net_profit == pytest.approx(54_000 - 4_400)

    def test_scenario_never_changes_price(self):
        adjusted = Scenario(arv_adj=-0.1, repair_adj=0.5, rent_adj=-0.2).apply(DEAL)
        assert adjusted.list_price == DEAL.list_price

    def test_baseline_flag(self):
        assert Scenario().is_baseline
        assert not Scenario(rent_adj=0.1).is_baseline
