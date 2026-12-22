"""Shortlist = Maya's bookmarks. One list; each bookmark remembers the plan she saved it for
("flip" or "rental"), which she can change later. A house is bookmarked at most once."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app import deals as svc
from app.assumptions import Assumptions
from app.db import get_session
from app.models import Property, ShortlistItem
from app.schemas import ShortlistIn, ShortlistUpdateIn

router = APIRouter(prefix="/api/shortlist", tags=["shortlist"])
DB = Annotated[Session, Depends(get_session)]
WITH_PROPERTY = selectinload(ShortlistItem.property).selectinload(Property.shortlist_item)


def _item_dict(item: ShortlistItem, a: Assumptions) -> dict:
    prop = item.property
    analysis = svc.analyze(prop, a)
    # The card summary is rated for the plan she saved it for (flip if no plan was recorded).
    summary = svc.summarize(prop, analysis, item.strategy or "flip", a)  # type: ignore[arg-type]
    summary.pop("_pos")
    return {
        "property_id": item.property_id,
        "note": item.note,
        "strategy": item.strategy,
        "created_at": item.created_at.isoformat(),
        "deal": summary,
        "compare": {
            "list_price": analysis.values["list_price"],
            "arv_estimate": analysis.values["arv_estimate"],
            "repair_estimate": analysis.values["repair_estimate"],
            "rent_estimate_monthly": analysis.values["rent_estimate_monthly"],
            "flip_rating": svc.verdict(analysis, "flip", a).rating,
            "rental_rating": svc.verdict(analysis, "rental", a).rating,
            "total_investment": analysis.flip.total_investment if analysis.flip else None,
            "max_offer_70": analysis.flip.max_offer_70 if analysis.flip else None,
            "repair_overrun_buffer": analysis.flip.repair_overrun_buffer if analysis.flip else None,
            "noi": analysis.rental.noi if analysis.rental else None,
            "cash_invested": analysis.rental.cash_invested if analysis.rental else None,
        },
    }


def _get_item(session: Session, property_id: str) -> ShortlistItem:
    item = session.scalar(select(ShortlistItem).where(ShortlistItem.property_id == property_id).options(WITH_PROPERTY))
    if item is None:
        raise HTTPException(status_code=404, detail=f"{property_id} is not on the shortlist")
    return item


@router.get("")
def list_shortlist(session: DB, plan: Literal["flip", "rental", "unset"] | None = None) -> list[dict]:
    """All bookmarks, oldest first. `plan` filters by the plan they were saved for."""
    stmt = select(ShortlistItem).options(WITH_PROPERTY).order_by(ShortlistItem.created_at, ShortlistItem.id)
    if plan == "unset":
        stmt = stmt.where(ShortlistItem.strategy.is_(None))
    elif plan is not None:
        stmt = stmt.where(ShortlistItem.strategy == plan)
    a = svc.get_assumptions(session)
    return [_item_dict(item, a) for item in session.scalars(stmt)]


@router.post("", status_code=201)
def add_to_shortlist(body: ShortlistIn, session: DB, response: Response) -> dict:
    """Idempotent: saving a house that is already saved returns the existing bookmark (200) unchanged.
    To change its plan or note, use PATCH."""
    if session.get(Property, body.property_id) is None:
        raise HTTPException(status_code=404, detail=f"Property {body.property_id} not found")
    existing = session.scalar(select(ShortlistItem).where(ShortlistItem.property_id == body.property_id))
    if existing is not None:
        response.status_code = 200
    else:
        session.add(ShortlistItem(property_id=body.property_id, note=body.note.strip(), strategy=body.strategy))
        try:
            session.commit()
        except IntegrityError:
            # Two saves of the same house at the same moment: both passed the check above, and the
            # UNIQUE constraint let only one insert through. The other one gets the saved bookmark.
            session.rollback()
            response.status_code = 200
    return _item_dict(_get_item(session, body.property_id), svc.get_assumptions(session))


@router.patch("/{property_id}")
def update_bookmark(property_id: str, body: ShortlistUpdateIn, session: DB) -> dict:
    item = _get_item(session, property_id)
    if body.note is not None:
        item.note = body.note.strip()
    if body.strategy is not None:
        item.strategy = body.strategy
    session.commit()
    return _item_dict(_get_item(session, property_id), svc.get_assumptions(session))


@router.delete("/{property_id}", status_code=204)
def remove_from_shortlist(property_id: str, session: DB) -> Response:
    item = _get_item(session, property_id)
    session.delete(item)
    session.commit()
    return Response(status_code=204)
