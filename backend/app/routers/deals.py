from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, selectinload

from app import deals as svc
from app.db import get_session
from app.finance import Scenario
from app.models import Property
from app.pagination import DEFAULT_LIMIT, MAX_LIMIT, InvalidCursor, decode_cursor
from app.schemas import OverridesIn

router = APIRouter(prefix="/api", tags=["deals"])
DB = Annotated[Session, Depends(get_session)]


def _get_property(session: Session, property_id: str) -> Property:
    prop = session.get(Property, property_id, options=[selectinload(Property.shortlist_item)])
    if prop is None:
        raise HTTPException(status_code=404, detail=f"Property {property_id} not found")
    return prop


@router.get("/deals")
def list_deals(
    session: DB,
    strategy: Literal["flip", "rental"] = "flip",
    city: str | None = None,
    max_price: Annotated[float | None, Query(gt=0)] = None,
    min_beds: Annotated[float | None, Query(ge=0)] = None,
    rating: Literal["great", "ok", "pass", "check_data"] | None = None,
    hide_pending: bool = False,
    q: Annotated[str | None, Query(max_length=100)] = None,
    limit: Annotated[int, Query(ge=1, le=MAX_LIMIT, description="Listings per page")] = DEFAULT_LIMIT,
    cursor: Annotated[str | None, Query(max_length=500, description="next_cursor from the previous page")] = None,
) -> dict:
    """Ranked listings, one page at a time (cursor pagination). Start without `cursor`; pass the
    response's `next_cursor` to get the next page. `next_cursor` is null on the last page."""
    try:
        after = decode_cursor(cursor, strategy) if cursor else None
    except InvalidCursor as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    filters = {"city": city, "max_price": max_price, "min_beds": min_beds, "rating": rating, "hide_pending": hide_pending, "q": q}
    return svc.list_deals(session, strategy, filters, limit=limit, after=after)


@router.get("/deals/{property_id}")
def get_deal(
    property_id: str,
    session: DB,
    arv_adj: Annotated[float, Query(ge=-0.9, le=2)] = 0.0,
    repair_adj: Annotated[float, Query(ge=-0.9, le=5)] = 0.0,
    rent_adj: Annotated[float, Query(ge=-0.9, le=2)] = 0.0,
) -> dict:
    prop = _get_property(session, property_id)
    return svc.deal_detail(session, prop, Scenario(arv_adj=arv_adj, repair_adj=repair_adj, rent_adj=rent_adj))


@router.patch("/properties/{property_id}/overrides")
def update_overrides(property_id: str, body: OverridesIn, session: DB) -> dict:
    prop = _get_property(session, property_id)
    overrides = dict(prop.overrides or {})
    for field, value in body.model_dump(exclude_unset=True).items():
        if value is None:
            overrides.pop(field, None)
        else:
            overrides[field] = value
    prop.overrides = overrides  # reassign so SQLAlchemy sees the JSON change
    session.commit()
    session.refresh(prop)
    return svc.deal_detail(session, prop, Scenario())
