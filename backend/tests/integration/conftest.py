"""Integration fixtures: the real FastAPI app against a real database.

By default each test gets a fresh SQLite file. Set TEST_DATABASE_URL to run the same tests against
PostgreSQL (docker compose does this: `docker compose --profile test run --rm backend-test`).
Every table in that database is dropped after each test, so never point it at real data.
"""

import os
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.config import Settings
from app.main import create_app
from app.models import Base


@pytest.fixture
def database_url(tmp_path: Path) -> Iterator[str]:
    url = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{tmp_path / 'test.db'}"
    yield url
    settings = Settings(DATABASE_URL=url, _env_file=None)
    engine = create_engine(settings.sqlalchemy_url)
    Base.metadata.drop_all(engine)
    engine.dispose()


def make_client(database_url: str) -> TestClient:
    settings = Settings(DATABASE_URL=database_url, CORS_ORIGINS="http://testserver", SEED_ON_STARTUP=True, _env_file=None)
    return TestClient(create_app(settings))


@pytest.fixture
def client(database_url: str) -> Iterator[TestClient]:
    with make_client(database_url) as c:  # `with` runs startup: create tables + seed
        yield c
