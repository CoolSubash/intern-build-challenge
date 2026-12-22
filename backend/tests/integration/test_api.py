"""End-to-end API flows against a real database, using the 30 seed listings."""

import pytest

from tests.integration.conftest import make_client

pytestmark = pytest.mark.integration

ALL = {"limit": 50}  # one page holds all 30 seed listings


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok", "database": "ok", "version": "local"}


def test_health_reports_the_deployed_commit(client, monkeypatch):
    monkeypatch.setenv("RENDER_GIT_COMMIT", "e0a3e04f1c2b")
    assert client.get("/api/health").json()["version"] == "e0a3e04"


class TestDealList:
    def test_seeded_and_ranked_by_flip_profit(self, client):
        body = client.get("/api/deals", params=ALL).json()
        assert body["strategy"] == "flip"
        assert body["total"] == 30
        deals = body["deals"]
        assert [d["rank"] for d in deals] == list(range(1, 31))
        # Within each rating tier, profit must be descending.
        order = {"great": 3, "ok": 2, "pass": 1, "check_data": 0}
        keys = [(order[d["rating"]], d["metrics"]["net_profit"]) for d in deals]
        assert keys == sorted(keys, reverse=True)

    def test_top_picks_skip_pending_listings(self, client):
        body = client.get("/api/deals", params=ALL).json()
        by_id = {d["id"]: d for d in body["deals"]}
        assert len(body["top_picks"]) == 3
        for pid in body["top_picks"]:
            assert by_id[pid]["status"] != "Pending"
            assert by_id[pid]["rating"] in ("great", "ok")
        # P021 (Dallas, ~$97k profit) is the best flip in the seed data.
        assert body["top_picks"][0] == "P021"

    def test_rental_strategy_ranks_by_cash_on_cash(self, client):
        deals = client.get("/api/deals", params={**ALL, "strategy": "rental"}).json()["deals"]
        great = [d["metrics"]["cash_on_cash"] for d in deals if d["rating"] == "great"]
        assert great == sorted(great, reverse=True)
        assert deals[0]["id"] == "P021"

    def test_filters(self, client):
        dallas = client.get("/api/deals", params={"city": "dallas"}).json()
        assert dallas["count"] > 0 and all(d["city"] == "Dallas" for d in dallas["deals"])
        cheap = client.get("/api/deals", params={"max_price": 150_000}).json()["deals"]
        assert all(d["list_price"] <= 150_000 for d in cheap)
        no_pending = client.get("/api/deals", params={"hide_pending": True}).json()["deals"]
        assert all(d["status"] != "Pending" for d in no_pending)
        search = client.get("/api/deals", params={"q": "hickory"}).json()["deals"]
        assert search and all("hickory" in d["address"].lower() for d in search)

    def test_reasons_and_warnings_present(self, client):
        deals = {d["id"]: d for d in client.get("/api/deals", params=ALL).json()["deals"]}
        assert deals["P021"]["reasons"][0]["text"].startswith("Net profit")
        p001 = " ".join(r["text"] for r in deals["P001"]["notes"])
        assert "baths" in p001  # 2 beds / 3 baths warning
        p029 = " ".join(r["text"] for r in deals["P029"]["notes"])
        assert "sqft per bedroom" in p029
        p022 = " ".join(r["text"] for r in deals["P022"]["notes"])
        assert "Pending" in p022

    def test_bad_query_params_are_rejected(self, client):
        assert client.get("/api/deals", params={"strategy": "crypto"}).status_code == 422
        assert client.get("/api/deals", params={"max_price": -5}).status_code == 422


class TestDealDetail:
    def test_detail_traces_every_number(self, client):
        d = client.get("/api/deals/P021").json()
        assert d["property"]["id"] == "P021"
        labels = [s["label"] for s in d["flip"]["steps"]]
        assert "Net profit" in labels and "70% rule max offer" in labels
        net = next(s for s in d["flip"]["steps"] if s["label"] == "Net profit")
        assert net["value"] == pytest.approx(d["flip"]["result"]["net_profit"])
        assert d["rental"]["result"]["cash_on_cash"] > 0
        assert len(d["sensitivity"]["flip"]["grid"]) == 3

    def test_what_if_repairs_cost_more(self, client):
        base = client.get("/api/deals/P021").json()["flip"]["result"]["net_profit"]
        worse = client.get("/api/deals/P021", params={"repair_adj": 0.2}).json()
        # P021 repairs 27,000 -> +20% = +5,400, times 1.10 contingency = 5,940 less profit
        assert worse["flip"]["result"]["net_profit"] == pytest.approx(base - 5_940)
        assert worse["scenario"]["repair_adj"] == 0.2

    def test_unknown_property_404(self, client):
        assert client.get("/api/deals/NOPE").status_code == 404


class TestOverrides:
    def test_override_changes_math_and_can_be_cleared(self, client):
        base = client.get("/api/deals/P021").json()
        r = client.patch("/api/properties/P021/overrides", json={"arv_estimate": 300_000})
        assert r.status_code == 200
        body = r.json()
        assert body["overrides"] == {"arv_estimate": 300_000}
        assert body["property"]["arv_estimate"] == 360_000  # original listing value kept
        # ARV down 60k loses 60k * (1 - 8% selling) = 55.2k profit
        assert body["flip"]["result"]["net_profit"] == pytest.approx(base["flip"]["result"]["net_profit"] - 55_200)

        cleared = client.patch("/api/properties/P021/overrides", json={"arv_estimate": None}).json()
        assert cleared["overrides"] == {}
        assert cleared["flip"]["result"]["net_profit"] == pytest.approx(base["flip"]["result"]["net_profit"])

    def test_fixing_bad_data_clears_warning(self, client):
        before = client.get("/api/deals/P029").json()
        assert any(i["code"] == "sqft_per_bed_low" for i in before["issues"])
        after = client.patch("/api/properties/P029/overrides", json={"sqft": 1_872}).json()
        assert not any(i["code"] == "sqft_per_bed_low" for i in after["issues"])

    def test_invalid_override_rejected(self, client):
        assert client.patch("/api/properties/P021/overrides", json={"arv_estimate": -1}).status_code == 422
        assert client.patch("/api/properties/P021/overrides", json={"list_price": 1}).status_code == 422


class TestShortlist:
    def test_full_flow(self, client):
        assert client.get("/api/shortlist").json() == []

        r = client.post("/api/shortlist", json={"property_id": "P021", "note": "  Call agent Monday ", "strategy": "flip"})
        assert r.status_code == 201
        assert r.json()["note"] == "Call agent Monday"
        assert r.json()["strategy"] == "flip"

        again = client.post("/api/shortlist", json={"property_id": "P021"})
        assert again.status_code == 200  # idempotent, no duplicate

        client.post("/api/shortlist", json={"property_id": "P004", "strategy": "rental"})
        items = client.get("/api/shortlist").json()
        assert [i["property_id"] for i in items] == ["P021", "P004"]
        assert items[0]["compare"]["flip_rating"] == "great"

        deals = {d["id"]: d for d in client.get("/api/deals", params=ALL).json()["deals"]}
        assert deals["P021"]["shortlisted"] is True and deals["P001"]["shortlisted"] is False
        assert deals["P021"]["shortlist_strategy"] == "flip" and deals["P004"]["shortlist_strategy"] == "rental"
        assert deals["P001"]["shortlist_strategy"] is None

        assert client.patch("/api/shortlist/P021", json={"note": "Offer at 180k"}).json()["note"] == "Offer at 180k"
        assert client.delete("/api/shortlist/P021").status_code == 204
        assert [i["property_id"] for i in client.get("/api/shortlist").json()] == ["P004"]

    def test_errors(self, client):
        assert client.post("/api/shortlist", json={"property_id": "NOPE"}).status_code == 404
        assert client.delete("/api/shortlist/P001").status_code == 404
        assert client.post("/api/shortlist", json={"property_id": "P001", "note": "x" * 2001}).status_code == 422


class TestAssumptions:
    def test_update_changes_results_and_reset_restores(self, client):
        defaults = client.get("/api/assumptions").json()
        assert defaults["values"] == defaults["defaults"]
        base = client.get("/api/deals/P021").json()["flip"]["result"]["net_profit"]

        changed = {**defaults["values"], "flip_holding_months": 12}
        assert client.put("/api/assumptions", json=changed).json()["values"]["flip_holding_months"] == 12
        # 6 extra months at 1% of the 189,000 price
        assert client.get("/api/deals/P021").json()["flip"]["result"]["net_profit"] == pytest.approx(base - 11_340)

        client.post("/api/assumptions/reset")
        assert client.get("/api/deals/P021").json()["flip"]["result"]["net_profit"] == pytest.approx(base)

    def test_invalid_assumptions_rejected(self, client):
        values = client.get("/api/assumptions").json()["values"]
        assert client.put("/api/assumptions", json={**values, "interest_rate": 3}).status_code == 422


def test_data_survives_restart(database_url):
    """A new app process (like a redeploy) sees the same shortlist, overrides and assumptions,
    and does not seed the listings twice."""
    with make_client(database_url) as first:
        first.post("/api/shortlist", json={"property_id": "P004", "note": "keep me"})
        first.patch("/api/properties/P004/overrides", json={"repair_estimate": 30_000})
        values = first.get("/api/assumptions").json()["values"]
        first.put("/api/assumptions", json={**values, "interest_rate": 0.065})

    with make_client(database_url) as second:
        assert second.get("/api/deals").json()["total"] == 30
        assert second.get("/api/shortlist").json()[0]["note"] == "keep me"
        assert second.get("/api/deals/P004").json()["overrides"] == {"repair_estimate": 30_000}
        assert second.get("/api/assumptions").json()["values"]["interest_rate"] == 0.065


class TestPagination:
    def all_pages(self, client, **params):
        pages, cursor = [], None
        while True:
            body = client.get("/api/deals", params={**params, **({"cursor": cursor} if cursor else {})}).json()
            pages.append(body)
            cursor = body["next_cursor"]
            if cursor is None:
                return pages

    @pytest.mark.parametrize("strategy", ["flip", "rental"])
    def test_pages_cover_the_ranking_exactly_once(self, client, strategy):
        everything = client.get("/api/deals", params={"strategy": strategy, "limit": 50}).json()["deals"]
        pages = self.all_pages(client, strategy=strategy, limit=7)
        assert [len(p["deals"]) for p in pages] == [7, 7, 7, 7, 2]
        paged = [d["id"] for p in pages for d in p["deals"]]
        assert paged == [d["id"] for d in everything]  # same order, no gaps, no repeats
        assert [d["rank"] for p in pages for d in p["deals"]] == list(range(1, 31))

    def test_top_picks_and_counts_do_not_depend_on_the_page(self, client):
        first = client.get("/api/deals", params={"limit": 5}).json()
        second = client.get("/api/deals", params={"limit": 5, "cursor": first["next_cursor"]}).json()
        assert first["top_picks"] == second["top_picks"] == ["P021", "P007", "P023"]
        assert [d["id"] for d in first["top_deals"]] == first["top_picks"]
        assert first["count"] == second["count"] == 30

    def test_default_page_size_and_last_page(self, client):
        body = client.get("/api/deals").json()
        assert len(body["deals"]) == body["limit"] == 12
        assert body["next_cursor"]
        assert client.get("/api/deals", params={"limit": 50}).json()["next_cursor"] is None

    def test_pagination_respects_filters(self, client):
        pages = self.all_pages(client, city="Atlanta", limit=3)
        ids = [d["id"] for p in pages for d in p["deals"]]
        assert len(ids) == len(set(ids)) == pages[0]["count"]
        assert all(d["city"] == "Atlanta" for p in pages for d in p["deals"])

    def test_no_repeats_when_ranking_changes_between_pages(self, client):
        """The reason for cursors: a listing moving up mid-scroll must not shift later pages.
        With offset paging, P010 jumping to #1 would push P0xx from page 1 onto page 2 again."""
        first = client.get("/api/deals", params={"limit": 10}).json()
        seen = {d["id"] for d in first["deals"]}
        assert "P010" not in seen  # P010 is a losing flip, deep in the list
        client.patch("/api/properties/P010/overrides", json={"arv_estimate": 600_000})  # now the best flip
        second = client.get("/api/deals", params={"limit": 10, "cursor": first["next_cursor"]}).json()
        assert seen.isdisjoint(d["id"] for d in second["deals"])

    def test_bad_cursors(self, client):
        flip_cursor = client.get("/api/deals", params={"limit": 5}).json()["next_cursor"]
        r = client.get("/api/deals", params={"strategy": "rental", "cursor": flip_cursor})
        assert r.status_code == 400 and "different strategy" in r.json()["detail"]
        assert client.get("/api/deals", params={"cursor": "not-a-cursor"}).status_code == 400
        assert client.get("/api/deals", params={"limit": 0}).status_code == 422
        assert client.get("/api/deals", params={"limit": 51}).status_code == 422


class TestShortlistPlans:
    def test_plan_is_saved_filtered_and_changeable(self, client):
        client.post("/api/shortlist", json={"property_id": "P021", "strategy": "flip"})
        client.post("/api/shortlist", json={"property_id": "P004", "strategy": "rental"})
        client.post("/api/shortlist", json={"property_id": "P024"})  # no plan given

        def ids(plan=None):
            params = {"plan": plan} if plan else {}
            return [i["property_id"] for i in client.get("/api/shortlist", params=params).json()]

        assert ids() == ["P021", "P004", "P024"]
        assert ids("flip") == ["P021"]
        assert ids("rental") == ["P004"]
        assert ids("unset") == ["P024"]

        changed = client.patch("/api/shortlist/P021", json={"strategy": "rental"}).json()
        assert changed["strategy"] == "rental"
        assert changed["deal"]["rating"] == changed["compare"]["rental_rating"]  # card is rated for its plan
        assert ids("rental") == ["P021", "P004"]

    def test_saving_again_does_not_change_the_plan(self, client):
        client.post("/api/shortlist", json={"property_id": "P021", "strategy": "flip"})
        again = client.post("/api/shortlist", json={"property_id": "P021", "strategy": "rental"})
        assert again.status_code == 200 and again.json()["strategy"] == "flip"

    def test_validation(self, client):
        assert client.post("/api/shortlist", json={"property_id": "P021", "strategy": "crypto"}).status_code == 422
        client.post("/api/shortlist", json={"property_id": "P021"})
        assert client.patch("/api/shortlist/P021", json={}).status_code == 422
        assert client.patch("/api/shortlist/P021", json={"strategy": "hold"}).status_code == 422
        assert client.get("/api/shortlist", params={"plan": "hold"}).status_code == 422


def test_two_saves_of_the_same_house_at_once_do_not_error(client, monkeypatch):
    """Simulate the race: the second save doesn't see the first bookmark when it checks, then hits the
    UNIQUE constraint on insert. It must get the existing bookmark (200), not a server error."""
    from sqlalchemy.orm import Session

    assert client.post("/api/shortlist", json={"property_id": "P021", "strategy": "flip"}).status_code == 201

    real_scalar = Session.scalar
    calls = {"n": 0}

    def scalar_missing_first_lookup(self, stmt, *args, **kwargs):
        calls["n"] += 1
        if calls["n"] == 1 and "shortlist_items" in str(stmt):
            return None  # the bookmark was saved by the other request a moment after this check
        return real_scalar(self, stmt, *args, **kwargs)

    monkeypatch.setattr(Session, "scalar", scalar_missing_first_lookup)
    r = client.post("/api/shortlist", json={"property_id": "P021", "strategy": "rental"})
    monkeypatch.undo()

    assert r.status_code == 200
    assert r.json()["strategy"] == "flip"  # the first save wins and is not overwritten
    assert [i["property_id"] for i in client.get("/api/shortlist").json()] == ["P021"]
