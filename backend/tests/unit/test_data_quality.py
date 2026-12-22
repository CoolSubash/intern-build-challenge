import pytest

from app.data_quality import check_property, has_blocking

CLEAN = {
    "list_price": 150_000,
    "arv_estimate": 240_000,
    "repair_estimate": 25_000,
    "rent_estimate_monthly": 1_800,
    "sqft": 1_600,
    "beds": 3,
    "baths": 2,
    "year_built": 1985,
}


def codes(p: dict) -> set[str]:
    return {i.code for i in check_property(p, current_year=2026)}


def test_clean_listing_has_no_issues():
    assert check_property(CLEAN, current_year=2026) == []


@pytest.mark.parametrize("field", ["list_price", "arv_estimate", "repair_estimate", "rent_estimate_monthly"])
def test_missing_money_field_blocks(field):
    issues = check_property({**CLEAN, field: None}, current_year=2026)
    assert has_blocking(issues)
    assert any(i.field == field and i.code == "missing_value" for i in issues)


def test_zero_repairs_is_allowed_but_zero_price_is_not():
    assert not has_blocking(check_property({**CLEAN, "repair_estimate": 0}, current_year=2026))
    assert has_blocking(check_property({**CLEAN, "list_price": 0}, current_year=2026))


def test_non_numeric_value_is_treated_as_missing():
    assert "missing_value" in codes({**CLEAN, "list_price": "$144,000"})


@pytest.mark.parametrize("price", [12, 1_200, 9_999])
def test_typo_price_blocks(price):
    issues = check_property({**CLEAN, "list_price": price}, current_year=2026)
    assert has_blocking(issues)
    assert "price_outlier" in {i.code for i in issues}


@pytest.mark.parametrize("sqft", [120, 299, 15_001, 45_000])
def test_impossible_sqft_blocks(sqft):
    assert "sqft_outlier" in codes({**CLEAN, "sqft": sqft})


def test_too_many_beds_for_size_warns():
    # Seed listing P029: 4 beds in 872 sqft
    issues = check_property({**CLEAN, "beds": 4, "baths": 3, "sqft": 872}, current_year=2026)
    assert "sqft_per_bed_low" in {i.code for i in issues}
    assert not has_blocking(issues)


def test_more_baths_than_beds_warns():
    # Seed listing P001: 2 beds, 3 baths
    assert "baths_exceed_beds" in codes({**CLEAN, "beds": 2, "baths": 3})
    assert "baths_exceed_beds" not in codes({**CLEAN, "beds": 2, "baths": 2.5})


def test_missing_beds_warns_but_does_not_block():
    issues = check_property({**CLEAN, "beds": None}, current_year=2026)
    assert not has_blocking(issues)
    assert "missing_value" in {i.code for i in issues}


def test_arv_below_price_warns():
    assert "arv_below_price" in codes({**CLEAN, "arv_estimate": 140_000})


def test_rent_out_of_range_warns():
    assert "rent_high" in codes({**CLEAN, "rent_estimate_monthly": 6_000})
    assert "rent_low" in codes({**CLEAN, "rent_estimate_monthly": 300})


def test_huge_repairs_warns():
    assert "repairs_high" in codes({**CLEAN, "repair_estimate": 120_000})


def test_future_year_built_warns():
    assert "year_built_invalid" in codes({**CLEAN, "year_built": 2030})
