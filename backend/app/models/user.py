"""User model for authentication and data isolation."""
from datetime import datetime, timedelta
from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from backend.app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True)
    support_code = Column(String(20), nullable=True)
    support_code_expires_at = Column(DateTime, nullable=True)
    plan_tier = Column(String(20), default="TRIAL", nullable=False)
    plan_expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    @property
    def public_user_id(self) -> str:
        return f"AP-{1000 + int(self.id or 0)}"

    @property
    def plan_days_left(self) -> int:
        if (self.email or "").strip().lower() == "demo@autopilot.ai" or (self.plan_tier or "").upper() == "OWNER":
            return 999
        exp = self.plan_expires_at or ((self.created_at + timedelta(days=7)) if self.created_at else None)
        if not exp:
            return 7
        return max(0, (exp - datetime.utcnow()).days)

    # Relationships for isolated user data
    portfolio = relationship("Portfolio", back_populates="user", uselist=False, cascade="all, delete-orphan")
    options_portfolio = relationship("OptionsPortfolio", backref="user", uselist=False, cascade="all, delete-orphan")
    orders = relationship("Order", back_populates="user", cascade="all, delete-orphan")
    trades = relationship("Trade", back_populates="user", cascade="all, delete-orphan")
    audit_logs = relationship("AuditLog", back_populates="user", cascade="all, delete-orphan")
    strategy_configs = relationship("StrategyConfig", back_populates="user", cascade="all, delete-orphan")


class EmailOTP(Base):
    """Stores 6-digit email verification OTPs with expiration."""
    __tablename__ = "email_otps"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), index=True, nullable=False)
    otp_code = Column(String(10), nullable=False)
    expires_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class UserSessionLog(Base):
    """Tracks user login, logout, and consent-based support access timings."""
    __tablename__ = "user_session_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    public_user_id = Column(String(20), nullable=False, index=True)
    event_type = Column(String(20), nullable=False)  # LOGIN, LOGOUT, SUPPORT_ACCESS
    login_time = Column(DateTime, nullable=False, default=datetime.utcnow)
    logout_time = Column(DateTime, nullable=True)
    duration_minutes = Column(Integer, nullable=True)
    details = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
