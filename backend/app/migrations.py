"""Small, idempotent schema upgrades run at startup, after create_all.

create_all only creates missing *tables*; it never changes an existing one. A database created by an
earlier version (a local Docker volume, or a deployed Neon database) needs these steps to catch up.
Each step checks before it acts, so running them on every start is safe.

This is deliberately tiny. If the schema keeps changing, move to Alembic (see DECISION_LOG.md).
"""

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine


def _columns(engine: Engine, table: str) -> set[str]:
    insp = inspect(engine)
    if table not in insp.get_table_names():
        return set()
    return {c["name"] for c in insp.get_columns(table)}


def add_shortlist_strategy(engine: Engine) -> bool:
    """v1.1: remember whether a bookmark was saved as a flip or a rental. Existing rows stay null
    ("plan not set") rather than guessing."""
    cols = _columns(engine, "shortlist_items")
    if not cols or "strategy" in cols:
        return False
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE shortlist_items ADD COLUMN strategy VARCHAR(10)"))
    return True


MIGRATIONS = [add_shortlist_strategy]


def run_migrations(engine: Engine) -> list[str]:
    return [m.__name__ for m in MIGRATIONS if m(engine)]
