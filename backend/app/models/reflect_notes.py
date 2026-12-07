"""Reflect-style Per-Trade Notes and Daily Market Reflections models."""
from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from backend.app.database import Base


class TradeNote(Base):
    __tablename__ = "trade_notes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    trade_scope = Column(String(20), default="OPTIONS", nullable=False, index=True)  # OPTIONS | EQUITY | ORDER
    trade_ref_id = Column(String(64), nullable=False, index=True)
    symbol = Column(String(64), nullable=False, index=True)
    note_text = Column(Text, default="", nullable=False)
    tags = Column(Text, default="[]", nullable=False)   # JSON list of "#tag"
    links = Column(Text, default="[]", nullable=False)  # JSON list of "[[TARGET]]"
    emotion_tag = Column(String(32), nullable=True)     # DISCIPLINED | PATIENT | FOMO | GREED | FEAR | OVERCONFIDENT
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "trade_scope", "trade_ref_id", name="uq_trade_notes_user_scope_ref"),
    )

    user = relationship("User")


class DailyReflection(Base):
    __tablename__ = "daily_reflections"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    reflection_date = Column(String(10), nullable=False, index=True)  # YYYY-MM-DD in Asia/Kolkata IST
    title = Column(String(200), default="", nullable=False)
    content = Column(Text, default="", nullable=False)
    mood_or_discipline_tag = Column(String(50), default="Disciplined", nullable=False)
    tags = Column(Text, default="[]", nullable=False)   # JSON list of "#tag"
    links = Column(Text, default="[]", nullable=False)  # JSON list of "[[TARGET]]"
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "reflection_date", name="uq_daily_reflections_user_date"),
    )

    user = relationship("User")
