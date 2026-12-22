"""FastAPI entry point. Run with:  uvicorn --factory app.main:create_app"""

import logging
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings
from app.db import init_db, make_engine
from app.routers import assumptions, deals, shortlist
from app.seed import seed_if_empty

log = logging.getLogger("uvicorn.error")  # shows up in uvicorn's (and Render's) logs


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()  # type: ignore[call-arg]  # values come from the environment
    engine = make_engine(settings.sqlalchemy_url)
    session_factory = sessionmaker(bind=engine, expire_on_commit=False)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        applied = init_db(engine)
        if applied:
            log.info("Applied schema upgrades: %s", ", ".join(applied))
        if settings.seed_on_startup:
            with session_factory() as session:
                count = seed_if_empty(session)
                if count:
                    log.info("Seeded %s properties", count)
        yield
        engine.dispose()

    app = FastAPI(title="DealDesk API", version="1.0.0", lifespan=lifespan)
    app.state.session_factory = session_factory
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type"],
    )
    app.include_router(deals.router)
    app.include_router(shortlist.router)
    app.include_router(assumptions.router)

    @app.get("/api/health", tags=["health"])
    def health() -> dict:
        with Session(engine) as session:
            session.execute(text("SELECT 1"))
        # Render sets RENDER_GIT_COMMIT, so this shows which commit is live (handy after a redeploy).
        return {"status": "ok", "database": "ok", "version": os.environ.get("RENDER_GIT_COMMIT", "local")[:7]}

    return app
