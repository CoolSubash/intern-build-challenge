"""Load the 30 synthetic listings into an empty database.

Usage:
  python -m app.seed            # seed only if the properties table is empty
  python -m app.seed --reset    # wipe listings, shortlist and assumptions, then seed
"""

import argparse
import json
from pathlib import Path

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models import AssumptionSet, Property, ShortlistItem

SEED_FILE = Path(__file__).parent / "seed_data" / "properties.json"
PROPERTY_FIELDS = {c.name for c in Property.__table__.columns} - {"overrides", "created_at", "updated_at"}


def load_seed_rows(path: Path = SEED_FILE) -> list[dict]:
    rows = json.loads(path.read_text())
    return [{k: v for k, v in row.items() if k in PROPERTY_FIELDS} for row in rows]


def seed_if_empty(session: Session, path: Path = SEED_FILE) -> int:
    if session.scalar(select(func.count()).select_from(Property)):
        return 0
    rows = load_seed_rows(path)
    session.add_all(Property(**row, overrides={}) for row in rows)
    session.commit()
    return len(rows)


def reset(session: Session, path: Path = SEED_FILE) -> int:
    session.execute(delete(ShortlistItem))
    session.execute(delete(AssumptionSet))
    session.execute(delete(Property))
    session.commit()
    return seed_if_empty(session, path)


def main() -> None:
    from app.config import Settings
    from app.db import init_db, make_engine

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reset", action="store_true", help="delete existing data first")
    args = parser.parse_args()

    engine = make_engine(Settings().sqlalchemy_url)
    init_db(engine)
    with Session(engine) as session:
        count = reset(session) if args.reset else seed_if_empty(session)
    print(f"Seeded {count} properties.")


if __name__ == "__main__":
    main()
