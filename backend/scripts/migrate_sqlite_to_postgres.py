"""Migrate all tables and rows from local SQLite autopilot.db to a target PostgreSQL database."""
import argparse
import os
import sys

current_dir = os.path.dirname(os.path.abspath(__file__))
project_root = os.path.dirname(os.path.dirname(current_dir))
if project_root not in sys.path:
    sys.path.insert(0, project_root)

from sqlalchemy import create_engine, text
from backend.app.database import Base, normalize_database_url
import backend.app.models  # noqa: F401 - register all ORM models on Base.metadata


def migrate(source_url: str, target_url: str, batch_size: int = 500) -> None:
    """Copy all SQLite tables into target PostgreSQL and sync serial sequences."""
    norm_target = normalize_database_url(target_url)
    if norm_target.startswith("sqlite"):
        raise ValueError("Target database URL must be PostgreSQL, not SQLite.")

    src_engine = create_engine(source_url, connect_args={"check_same_thread": False})
    dst_engine = create_engine(norm_target, pool_pre_ping=True)

    Base.metadata.create_all(bind=dst_engine)
    tables = Base.metadata.sorted_tables

    with dst_engine.begin() as dst_conn:
        dst_conn.execute(text("ALTER TABLE notification_logs ALTER COLUMN message TYPE TEXT"))

    with src_engine.connect() as src_conn, dst_engine.begin() as dst_conn:
        # Clear target tables in reverse dependency order so Screenshot 2 state is exact
        for table in reversed(tables):
            dst_conn.execute(table.delete())

        for table in tables:
            rows = src_conn.execute(table.select()).mappings().all()
            if not rows:
                continue
            payload = [dict(r) for r in rows]
            for i in range(0, len(payload), batch_size):
                dst_conn.execute(table.insert(), payload[i:i + batch_size])
            print(f"Migrated {len(payload):>5} rows -> {table.name}")

            # Reset PostgreSQL sequence when table has an integer primary key named 'id'
            if "id" in table.c:
                dst_conn.execute(
                    text(
                        f"SELECT setval(pg_get_serial_sequence('{table.name}', 'id'), "
                        f"COALESCE((SELECT MAX(id) FROM {table.name}), 1), "
                        f"EXISTS (SELECT 1 FROM {table.name}))"
                    )
                )

    print("Migration complete.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Migrate local autopilot.db to shared PostgreSQL.")
    parser.add_argument(
        "--source",
        default="sqlite:///./backend/data/autopilot.db",
        help="Source SQLite URL (default: sqlite:///./backend/data/autopilot.db)",
    )
    parser.add_argument(
        "--target",
        default=os.environ.get("TARGET_DATABASE_URL") or os.environ.get("DATABASE_URL", ""),
        help="Target PostgreSQL DATABASE_URL",
    )
    args = parser.parse_args()
    if not args.target:
        raise SystemExit("Error: pass --target <POSTGRES_URL> or set DATABASE_URL.")
    migrate(args.source, args.target)


if __name__ == "__main__":
    main()
