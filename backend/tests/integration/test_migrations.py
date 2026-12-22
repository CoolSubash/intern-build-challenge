"""An existing database from before shortlist plans existed must upgrade in place and keep its data."""

from pathlib import Path

from sqlalchemy import create_engine, inspect, text

from app.db import init_db


def test_old_shortlist_table_gets_plan_column_and_keeps_rows(tmp_path: Path):
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with engine.begin() as conn:  # schema as created by v1.0
        conn.execute(
            text(
                "CREATE TABLE properties (id VARCHAR(32) PRIMARY KEY, address VARCHAR(200), city VARCHAR(100), state VARCHAR(2))"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE shortlist_items (id INTEGER PRIMARY KEY, property_id VARCHAR(32) UNIQUE, note TEXT, created_at TIMESTAMP)"
            )
        )
        conn.execute(text("INSERT INTO properties VALUES ('P001', '1 Main St', 'Dallas', 'TX')"))
        conn.execute(text("INSERT INTO shortlist_items VALUES (1, 'P001', 'old note', '2026-01-01')"))

    assert init_db(engine) == ["add_shortlist_strategy"]
    assert "strategy" in {c["name"] for c in inspect(engine).get_columns("shortlist_items")}
    with engine.connect() as conn:
        assert conn.execute(text("SELECT note, strategy FROM shortlist_items")).one() == ("old note", None)

    assert init_db(engine) == []  # second start: nothing to do
    engine.dispose()


def test_fresh_database_needs_no_upgrade(tmp_path: Path):
    engine = create_engine(f"sqlite:///{tmp_path / 'new.db'}")
    assert init_db(engine) == []
    engine.dispose()
