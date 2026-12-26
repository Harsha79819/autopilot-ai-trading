"""Database configuration and session management."""
from datetime import datetime, timedelta
import os
from typing import Tuple
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker
from backend.app.config import settings


def normalize_database_url(url: str) -> str:
    """Normalize Postgres scheme variants to synchronous SQLAlchemy postgresql://."""
    url = (url or "").strip().strip('"').strip("'")
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql+asyncpg://"):
        return "postgresql://" + url[len("postgresql+asyncpg://"):]
    return url


DATABASE_URL = normalize_database_url(settings.DATABASE_URL)
IS_SQLITE = DATABASE_URL.startswith("sqlite")

# Ensure data directory exists if using local SQLite
if IS_SQLITE:
    db_path = DATABASE_URL.replace("sqlite:///", "")
    db_dir = os.path.dirname(db_path)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)

connect_args = {"check_same_thread": False} if IS_SQLITE else {"connect_timeout": 10}
engine_kwargs = {"connect_args": connect_args, "pool_pre_ping": True}
if not IS_SQLITE:
    engine_kwargs["pool_recycle"] = 300

engine = create_engine(
    DATABASE_URL,
    **engine_kwargs
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def day_bounds_from_str(date_str: str) -> Tuple[datetime, datetime]:
    """Return [start, end) naive datetime bounds for a YYYY-MM-DD date string."""
    start = datetime.strptime(date_str, "%Y-%m-%d")
    return start, start + timedelta(days=1)


def get_db():
    """FastAPI dependency for database sessions."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_database_health() -> bool:
    """Safely verify database connectivity (SQLite or Supabase Postgres). Never crashes app."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


def auto_migrate_columns():
    """Ensure missing columns are automatically added to existing tables."""
    bool_type = "BOOLEAN DEFAULT 0" if IS_SQLITE else "BOOLEAN DEFAULT FALSE"
    migrations = [
        ("trades", "is_archived", bool_type),
        ("trades", "trade_notes", "VARCHAR(255) DEFAULT ''"),
        ("trades", "strategy_used", "VARCHAR(60) DEFAULT ''"),
        ("trades", "signal_confidence", "FLOAT DEFAULT NULL"),
        ("trades", "entry_reason", "VARCHAR(500) DEFAULT ''"),
        ("trades", "market_context", "VARCHAR(1000) DEFAULT ''"),
        ("option_positions", "peak_premium", "FLOAT DEFAULT 0.0"),
        ("option_positions", "strategy_used", "VARCHAR(60) DEFAULT 'MANUAL'"),
        ("option_positions", "signal_confidence", "FLOAT DEFAULT NULL"),
        ("option_positions", "entry_reason", "VARCHAR(500) DEFAULT ''"),
        ("option_positions", "market_context", "VARCHAR(1000) DEFAULT ''"),
        ("option_trades", "gross_pnl", "FLOAT DEFAULT 0.0"),
        ("option_trades", "strategy_used", "VARCHAR(60) DEFAULT ''"),
        ("option_trades", "signal_confidence", "FLOAT DEFAULT NULL"),
        ("option_trades", "entry_reason", "VARCHAR(500) DEFAULT ''"),
        ("option_trades", "market_context", "VARCHAR(1000) DEFAULT ''"),
        ("option_trades", "net_pnl", "FLOAT DEFAULT 0.0"),
        ("option_trades", "brokerage", "FLOAT DEFAULT 40.0"),
        ("option_trades", "stt", "FLOAT DEFAULT 0.0"),
        ("option_trades", "exchange_charges", "FLOAT DEFAULT 0.0"),
        ("option_trades", "gst", "FLOAT DEFAULT 0.0"),
        ("option_trades", "stamp_duty", "FLOAT DEFAULT 0.0"),
        ("option_trades", "sebi_charges", "FLOAT DEFAULT 0.0"),
        ("options_portfolios", "telegram_bot_token", "VARCHAR(250) DEFAULT ''"),
        ("options_portfolios", "telegram_chat_id", "VARCHAR(100) DEFAULT ''"),
        ("options_portfolios", "risk_mode", "VARCHAR(30) DEFAULT 'SAFE_GUARD'"),
        ("users", "support_code", "VARCHAR(20) DEFAULT NULL"),
        ("users", "support_code_expires_at", "DATETIME DEFAULT NULL" if IS_SQLITE else "TIMESTAMP DEFAULT NULL"),
        ("users", "plan_tier", "VARCHAR(20) DEFAULT 'TRIAL'"),
        ("users", "plan_expires_at", "DATETIME DEFAULT NULL" if IS_SQLITE else "TIMESTAMP DEFAULT NULL"),
    ]
    inspector = inspect(engine)
    table_names = set(inspector.get_table_names())
    cols_cache = {}
    for table, col, col_type in migrations:
        if table not in table_names:
            continue
        if table not in cols_cache:
            cols_cache[table] = {c["name"] for c in inspector.get_columns(table)}
        if col in cols_cache[table]:
            continue
        try:
            with engine.begin() as conn:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {col_type}"))
            cols_cache[table].add(col)
        except Exception:
            pass


def init_db():
    """Create all database tables and apply automatic safe column migrations."""
    # Import all models so they are registered with Base metadata
    import backend.app.models  # noqa: F401

    if not IS_SQLITE:
        try:
            with engine.connect() as conn:
                rows = conn.execute(
                    text(
                        "SELECT table_name, column_name FROM information_schema.columns "
                        "WHERE table_schema = 'public'"
                    )
                ).all()
            existing_cols: dict = {}
            for tbl, col in rows:
                existing_cols.setdefault(tbl, set()).add(col)
            expected_tables = set(Base.metadata.tables.keys())
            required_cols = [
                ("trades", "is_archived"),
                ("trades", "trade_notes"),
                ("trades", "strategy_used"),
                ("trades", "signal_confidence"),
                ("trades", "entry_reason"),
                ("trades", "market_context"),
                ("option_positions", "peak_premium"),
                ("option_positions", "strategy_used"),
                ("option_positions", "signal_confidence"),
                ("option_positions", "entry_reason"),
                ("option_positions", "market_context"),
                ("option_trades", "gross_pnl"),
                ("option_trades", "strategy_used"),
                ("option_trades", "signal_confidence"),
                ("option_trades", "entry_reason"),
                ("option_trades", "market_context"),
                ("option_trades", "net_pnl"),
                ("option_trades", "brokerage"),
                ("option_trades", "stt"),
                ("option_trades", "exchange_charges"),
                ("option_trades", "gst"),
                ("option_trades", "stamp_duty"),
                ("option_trades", "sebi_charges"),
                ("options_portfolios", "telegram_bot_token"),
                ("options_portfolios", "telegram_chat_id"),
                ("options_portfolios", "risk_mode"),
                ("users", "support_code"),
                ("users", "support_code_expires_at"),
                ("users", "plan_tier"),
                ("users", "plan_expires_at"),
            ]
            if expected_tables.issubset(existing_cols.keys()) and all(
                col in existing_cols.get(tbl, set()) for tbl, col in required_cols
            ):
                return
        except Exception:
            pass

    Base.metadata.create_all(bind=engine)
    auto_migrate_columns()

