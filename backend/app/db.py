from collections.abc import Iterator

from fastapi import Request
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.migrations import run_migrations
from app.models import Base


def make_engine(url: str) -> Engine:
    kwargs: dict = {"pool_pre_ping": True}  # serverless Postgres (Neon) drops idle connections
    if url.startswith("sqlite"):
        kwargs = {"connect_args": {"check_same_thread": False}}
    return create_engine(url, **kwargs)


def init_db(engine: Engine) -> list[str]:
    """Create missing tables, then bring existing ones up to date. Returns the upgrades applied."""
    Base.metadata.create_all(engine)
    return run_migrations(engine)


def get_session(request: Request) -> Iterator[Session]:
    session_factory: sessionmaker[Session] = request.app.state.session_factory
    with session_factory() as session:
        yield session
