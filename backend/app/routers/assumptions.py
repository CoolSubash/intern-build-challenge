from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import deals as svc
from app.assumptions import DEFAULT_ASSUMPTIONS, Assumptions
from app.db import get_session

router = APIRouter(prefix="/api/assumptions", tags=["assumptions"])
DB = Annotated[Session, Depends(get_session)]


@router.get("")
def get_assumptions(session: DB) -> dict:
    return {"values": svc.get_assumptions(session).model_dump(), "defaults": DEFAULT_ASSUMPTIONS.model_dump()}


@router.put("")
def put_assumptions(body: Assumptions, session: DB) -> dict:
    return {"values": svc.save_assumptions(session, body).model_dump(), "defaults": DEFAULT_ASSUMPTIONS.model_dump()}


@router.post("/reset")
def reset_assumptions(session: DB) -> dict:
    return {"values": svc.reset_assumptions(session).model_dump(), "defaults": DEFAULT_ASSUMPTIONS.model_dump()}
