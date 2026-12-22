import pytest
from pydantic import ValidationError

from app.assumptions import Assumptions
from app.config import Settings


def test_defaults_are_valid():
    a = Assumptions()
    assert a.purchase_closing_pct == 0.02
    assert a.loan_years == 30


@pytest.mark.parametrize(
    ("field", "value"),
    [("rental_vacancy_pct", -0.1), ("down_payment_pct", 0), ("interest_rate", 0.5), ("loan_years", 0), ("flip_selling_pct", 0.5)],
)
def test_out_of_range_values_are_rejected(field, value):
    with pytest.raises(ValidationError):
        Assumptions(**{field: value})


def test_unknown_fields_are_rejected():
    with pytest.raises(ValidationError):
        Assumptions(made_up=1)


@pytest.mark.parametrize(
    ("given", "expected_prefix"),
    [
        ("postgres://u:p@host/db", "postgresql+psycopg://"),
        ("postgresql://u:p@host/db?sslmode=require", "postgresql+psycopg://"),
        ("postgresql+psycopg://u:p@host/db", "postgresql+psycopg://"),
        ("sqlite:///./x.db", "sqlite://"),
    ],
)
def test_database_url_gets_driver(given, expected_prefix, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", given)
    s = Settings(_env_file=None)
    assert s.sqlalchemy_url.startswith(expected_prefix)
    assert s.sqlalchemy_url.endswith(given.split("://", 1)[1])


def test_cors_origins_are_split(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite://")
    monkeypatch.setenv("CORS_ORIGINS", "http://a.com, https://b.app ,")
    assert Settings(_env_file=None).cors_origin_list == ["http://a.com", "https://b.app"]


def test_cors_origins_ignore_trailing_slash(monkeypatch):
    """Pasting the site URL with a trailing slash must still let the browser's origin through."""
    monkeypatch.setenv("DATABASE_URL", "sqlite://")
    monkeypatch.setenv("CORS_ORIGINS", "https://myapp.vercel.app/, http://localhost:5173")
    assert Settings(_env_file=None).cors_origin_list == ["https://myapp.vercel.app", "http://localhost:5173"]
