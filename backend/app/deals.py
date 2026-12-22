"""Service layer: loads listings, applies overrides and assumptions, and builds what the API returns."""

from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import scoring
from app.assumptions import DEFAULT_ASSUMPTIONS, Assumptions
from app.data_quality import Issue, check_property
from app.explain import flip_steps, rental_steps
from app.finance import DealInputs, FlipResult, RentalResult, Scenario, analyze_flip, analyze_rental
from app.models import OVERRIDABLE_FIELDS, AssumptionSet, Property
from app.pagination import Position, encode_cursor, page_after, position_from

ASSUMPTIONS_ROW_ID = 1
BASELINE = Scenario()


# ---------- Assumptions ----------


def get_assumptions(session: Session) -> Assumptions:
    row = session.get(AssumptionSet, ASSUMPTIONS_ROW_ID)
    if row is None:
        return DEFAULT_ASSUMPTIONS
    # Merge onto defaults so a newly added assumption gets its default instead of failing.
    return Assumptions(**{**DEFAULT_ASSUMPTIONS.model_dump(), **row.values})


def save_assumptions(session: Session, a: Assumptions) -> Assumptions:
    row = session.get(AssumptionSet, ASSUMPTIONS_ROW_ID)
    if row is None:
        row = AssumptionSet(id=ASSUMPTIONS_ROW_ID, values=a.model_dump())
        session.add(row)
    else:
        row.values = a.model_dump()
    session.commit()
    return a


def reset_assumptions(session: Session) -> Assumptions:
    row = session.get(AssumptionSet, ASSUMPTIONS_ROW_ID)
    if row is not None:
        session.delete(row)
        session.commit()
    return DEFAULT_ASSUMPTIONS


# ---------- Analysis ----------


@dataclass
class Analysis:
    values: dict[str, Any]  # effective listing values (overrides applied)
    inputs: DealInputs | None  # None when a required number is missing or not positive
    flip: FlipResult | None
    rental: RentalResult | None
    issues: list[Issue]


def effective_values(prop: Property) -> dict[str, Any]:
    values = prop.as_dict()
    for field, value in (prop.overrides or {}).items():
        if field in OVERRIDABLE_FIELDS:
            values[field] = value
    return values


def _inputs_from(values: dict[str, Any]) -> DealInputs | None:
    try:
        inputs = DealInputs(
            list_price=float(values["list_price"]),
            arv_estimate=float(values["arv_estimate"]),
            repair_estimate=float(values["repair_estimate"]),
            rent_estimate_monthly=float(values["rent_estimate_monthly"]),
        )
    except (TypeError, ValueError, KeyError):
        return None
    if inputs.list_price <= 0 or inputs.arv_estimate <= 0 or inputs.rent_estimate_monthly <= 0 or inputs.repair_estimate < 0:
        return None
    return inputs


def analyze(prop: Property, a: Assumptions, scenario: Scenario = BASELINE) -> Analysis:
    values = effective_values(prop)
    issues = check_property(values)
    inputs = _inputs_from(values)
    if inputs is None:
        return Analysis(values, None, None, None, issues)
    adjusted = scenario.apply(inputs)
    return Analysis(values, adjusted, analyze_flip(adjusted, a), analyze_rental(adjusted, a), issues)


def verdict(analysis: Analysis, strategy: scoring.Strategy, a: Assumptions) -> scoring.Verdict:
    return scoring.verdict_for(strategy, analysis.flip, analysis.rental, analysis.issues, a)


# ---------- Response builders ----------


def _metric_block(analysis: Analysis) -> dict[str, Any]:
    f, r = analysis.flip, analysis.rental
    return {
        "net_profit": f.net_profit if f else None,
        "roi": f.roi if f else None,
        "meets_70_rule": f.meets_70_rule if f else None,
        "cap_rate": r.cap_rate if r else None,
        "cash_on_cash": r.cash_on_cash if r else None,
        "monthly_cash_flow": r.monthly_cash_flow if r else None,
    }


def summarize(prop: Property, analysis: Analysis, strategy: scoring.Strategy, a: Assumptions) -> dict[str, Any]:
    deal_verdict = verdict(analysis, strategy, a)
    v = analysis.values
    return {
        "id": prop.id,
        "address": v["address"],
        "city": v["city"],
        "state": v["state"],
        "zip": v["zip"],
        "property_type": v["property_type"],
        "beds": v["beds"],
        "baths": v["baths"],
        "sqft": v["sqft"],
        "list_price": v["list_price"],
        "days_listed": v["days_listed"],
        "status": v["status"],
        "rating": deal_verdict.rating,
        "reasons": [r.to_dict() for r in deal_verdict.reasons],
        # Availability, negotiation and data-quality notes, kept apart so a UI never truncates them away.
        "notes": [r.to_dict() for r in scoring.context_reasons(v, analysis.issues)],
        "metrics": _metric_block(analysis),
        "issue_count": len(analysis.issues),
        "has_blocking_issue": any(i.severity == "blocking" for i in analysis.issues),
        "has_overrides": bool(prop.overrides),
        "shortlisted": prop.shortlist_item is not None,
        # The plan Maya saved it under ("flip"/"rental"), or None if saved before plans existed.
        "shortlist_strategy": prop.shortlist_item.strategy if prop.shortlist_item is not None else None,
        "top_pick_eligible": scoring.is_top_pick_eligible(v, deal_verdict.rating),
        # Internal: position in the ranking, used for sorting and cursors. Removed before responding.
        "_pos": position_from(
            scoring.RATING_ORDER[deal_verdict.rating],
            scoring.primary_metric(strategy, analysis.flip, analysis.rental),
            prop.id,
        ),
    }


def _matches(summary: dict[str, Any], filters: dict[str, Any]) -> bool:
    if filters.get("city") and summary["city"].lower() != filters["city"].lower():
        return False
    if filters.get("max_price") is not None and (summary["list_price"] or 0) > filters["max_price"]:
        return False
    if filters.get("min_beds") is not None and (summary["beds"] or 0) < filters["min_beds"]:
        return False
    if filters.get("rating") and summary["rating"] != filters["rating"]:
        return False
    if filters.get("hide_pending") and (summary["status"] or "").lower() == "pending":
        return False
    q = (filters.get("q") or "").strip().lower()
    if q and q not in f"{summary['address']} {summary['city']} {summary['zip'] or ''} {summary['id']}".lower():
        return False
    return True


def _load_properties(session: Session) -> list[Property]:
    stmt = select(Property).options(selectinload(Property.shortlist_item)).order_by(Property.id)
    return list(session.scalars(stmt))


def list_deals(
    session: Session,
    strategy: scoring.Strategy,
    filters: dict[str, Any],
    limit: int,
    after: Position | None = None,
) -> dict[str, Any]:
    """One page of the ranked list. Ranking, counts and Top 3 always cover the whole filtered set,
    so they don't change from page to page."""
    a = get_assumptions(session)
    props = _load_properties(session)
    summaries = [summarize(p, analyze(p, a), strategy, a) for p in props]
    filtered = [s for s in summaries if _matches(s, filters)]
    filtered.sort(key=lambda s: s["_pos"].order_key())
    for rank, s in enumerate(filtered, start=1):
        s["rank"] = rank

    top = [s for s in filtered if s["top_pick_eligible"]][:3]
    page, has_more = page_after(filtered, lambda s: s["_pos"], after, limit)
    next_cursor = encode_cursor(strategy, page[-1]["_pos"]) if has_more and page else None

    def public(s: dict[str, Any]) -> dict[str, Any]:
        return {k: v for k, v in s.items() if k != "_pos"}

    return {
        "strategy": strategy,
        "ranking_explanation": scoring.RANKING_EXPLANATION[strategy],
        "total": len(summaries),
        "count": len(filtered),
        "top_picks": [s["id"] for s in top],
        "top_deals": [public(s) for s in top],
        "cities": sorted({s["city"] for s in summaries}),
        "limit": limit,
        "deals": [public(s) for s in page],
        "next_cursor": next_cursor,
    }


def _sensitivity(prop: Property, a: Assumptions) -> dict[str, Any]:
    """Two small grids answering "what if my estimates are wrong?"."""
    repair_steps = [0.0, 0.2, 0.4]
    arv_steps = [0.0, -0.05, -0.10]
    rent_steps = [0.0, -0.10, -0.20]
    flip_grid = [
        [_maybe(analyze(prop, a, Scenario(arv_adj=arv, repair_adj=rep)).flip, "net_profit") for rep in repair_steps]
        for arv in arv_steps
    ]
    rental_grid = [
        [_maybe(analyze(prop, a, Scenario(rent_adj=rent, repair_adj=rep)).rental, "cash_on_cash") for rep in repair_steps]
        for rent in rent_steps
    ]
    return {
        "repair_steps": repair_steps,
        "flip": {"row_label": "ARV change", "rows": arv_steps, "metric": "net_profit", "grid": flip_grid},
        "rental": {"row_label": "Rent change", "rows": rent_steps, "metric": "cash_on_cash", "grid": rental_grid},
    }


def _maybe(obj: Any, attr: str) -> float | None:
    return getattr(obj, attr) if obj is not None else None


def deal_detail(session: Session, prop: Property, scenario: Scenario) -> dict[str, Any]:
    a = get_assumptions(session)
    analysis = analyze(prop, a, scenario)
    flip_v = verdict(analysis, "flip", a)
    rental_v = verdict(analysis, "rental", a)
    context = [r.to_dict() for r in scoring.context_reasons(analysis.values, analysis.issues)]
    listing = prop.as_dict()
    i = analysis.inputs
    return {
        "property": {k: listing[k] for k in listing if k not in ("created_at", "updated_at")},
        "effective": {k: analysis.values[k] for k in OVERRIDABLE_FIELDS + ("list_price",)},
        "overrides": prop.overrides or {},
        "scenario": {"arv_adj": scenario.arv_adj, "repair_adj": scenario.repair_adj, "rent_adj": scenario.rent_adj},
        "inputs": None
        if i is None
        else {
            "list_price": i.list_price,
            "arv_estimate": i.arv_estimate,
            "repair_estimate": i.repair_estimate,
            "rent_estimate_monthly": i.rent_estimate_monthly,
        },
        "issues": [x.to_dict() for x in analysis.issues],
        "context": context,
        "flip": None
        if analysis.flip is None or i is None
        else {
            "rating": flip_v.rating,
            "reasons": [r.to_dict() for r in flip_v.reasons],
            "result": analysis.flip.to_dict(),
            "steps": flip_steps(i, analysis.flip, a),
        },
        "rental": None
        if analysis.rental is None or i is None
        else {
            "rating": rental_v.rating,
            "reasons": [r.to_dict() for r in rental_v.reasons],
            "result": analysis.rental.to_dict(),
            "steps": rental_steps(i, analysis.rental, a),
        },
        "flip_rating": flip_v.rating,
        "rental_rating": rental_v.rating,
        "sensitivity": _sensitivity(prop, a) if i is not None else None,
        "shortlist": None
        if prop.shortlist_item is None
        else {
            "note": prop.shortlist_item.note,
            "strategy": prop.shortlist_item.strategy,
            "created_at": prop.shortlist_item.created_at.isoformat(),
        },
        "assumptions": a.model_dump(),
    }
