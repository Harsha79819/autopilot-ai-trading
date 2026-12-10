"""AutoPilot AI Trading Platform - Main FastAPI Application."""
import logging
from datetime import datetime
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from backend.app.config import settings
from backend.app.database import init_db, SessionLocal
from backend.app.models.user import User
from backend.app.models.portfolio import Portfolio
from backend.app.models.audit_log import AuditLog
from backend.app.auth.security import get_password_hash
from backend.app.services.auto_trader import autopilot_runner
from backend.app.api import (
    auth_router,
    portfolio_router,
    market_router,
    scanner_router,
    strategy_router,
    order_router,
    risk_router,
    backtest_router,
    websocket_router,
    autopilot_router,
    ai_chat_router
)
from backend.app.models.options_models import OptionsPortfolio
from backend.app.api.journal_router import router as journal_router
from backend.app.api.planner_router import router as planner_router
from backend.app.api.watchlist_router import router as watchlist_router
from backend.app.api.research_router import router as research_router
from backend.app.api.scenario_router import router as scenario_router
from backend.app.api.document_router import router as document_router
from backend.app.api.reports_router import router as reports_router
from backend.app.api.orderblock_router import router as orderblock_router
from backend.app.api.options_router import router as options_router
from backend.app.api.notes_router import router as notes_router

# Configure logging
logging.basicConfig(
    level=logging.INFO if not settings.DEBUG else logging.DEBUG,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("autopilot.main")

# ARCHITECTURAL SAFETY ASSERTION: Real live trading is disabled in this platform version.
assert settings.STRICT_PAPER_TRADING_ONLY is True, "CRITICAL ERROR: Live trading is prohibited in this version."


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown lifecycle manager."""
    logger.info("Initializing AutoPilot AI Trading Platform...")
    # Initialize DB tables
    init_db()

    # Seed default demo user for paper trading mode
    if settings.STRICT_PAPER_TRADING_ONLY:
        db = SessionLocal()
        try:
            demo_user = db.query(User).filter(User.email == "demo@autopilot.ai").first()
            if not demo_user:
                demo_user = User(
                    email="demo@autopilot.ai",
                    hashed_password=get_password_hash("demo1234"),
                    full_name="Paper Trader Demo",
                    is_active=True
                )
                db.add(demo_user)
                db.flush()

            if not demo_user.portfolio:
                portfolio = Portfolio(
                    user_id=demo_user.id,
                    initial_cash=settings.INITIAL_VIRTUAL_CAPITAL_INR,
                    cash_balance=settings.INITIAL_VIRTUAL_CAPITAL_INR,
                    realized_pnl=0.0,
                    total_fees_paid=0.0,
                    peak_portfolio_value=settings.INITIAL_VIRTUAL_CAPITAL_INR,
                    is_kill_switched=False
                )
                db.add(portfolio)
                db.add(AuditLog(
                    user_id=demo_user.id,
                    event_type="ACCOUNT_INITIALIZATION",
                    symbol="INR",
                    decision="SEEDED",
                    reason=f"Initialized paper trading capital of ₹{settings.INITIAL_VIRTUAL_CAPITAL_INR:.2f}",
                    timestamp=datetime.utcnow()
                ))
                db.commit()
                logger.info(f"Default demo user initialized with virtual cash: INR {settings.INITIAL_VIRTUAL_CAPITAL_INR:.2f}")

            # Initialize Options Desk Portfolio with ₹5,000 virtual capital
            if not demo_user.options_portfolio:
                options_portfolio = OptionsPortfolio(
                    user_id=demo_user.id,
                    initial_capital=5000.00,
                    cash_balance=5000.00,
                    realized_pnl=0.00,
                    total_fees=0.00,
                    peak_equity=5000.00
                )
                db.add(options_portfolio)
                db.commit()
            # Run heavy catch-up, corrupted Main Desk cleanup, and spot cache warm-up in background
            # so FastAPI reaches `yield` and binds $PORT immediately without Render cold-start timeouts.
            import asyncio
            def _bg_startup_maintenance():
                bg_db = SessionLocal()
                try:
                    try:
                        from backend.app.services.options_engine import OptionsEngine
                        OptionsEngine.startup_catchup(bg_db)
                    except Exception as catchup_err:
                        logger.error(f"Error during options startup catch-up: {catchup_err}")

                    try:
                        from backend.app.models.position import Position
                        from backend.app.models.trade import Trade
                        from backend.app.models.order import Order
                        from backend.app.models.position_risk_state import PositionRiskState
                        from backend.app.models.trading_journal import TradingJournal

                        corrupted = bg_db.query(Portfolio).all()
                        cleaned_any = False
                        for p in corrupted:
                            base_cap = max(float(p.initial_cash or 0.0), float(settings.INITIAL_VIRTUAL_CAPITAL_INR))
                            if float(p.realized_pnl or 0.0) > base_cap * 500.0 or float(p.cash_balance or 0.0) > base_cap * 500.0:
                                target_cap = float(settings.INITIAL_VIRTUAL_CAPITAL_INR)
                                bg_db.query(PositionRiskState).filter(PositionRiskState.user_id == p.user_id).delete()
                                bg_db.query(TradingJournal).filter(TradingJournal.portfolio_id == p.id).delete()
                                bg_db.query(Position).filter(Position.portfolio_id == p.id).delete()
                                bg_db.query(Trade).filter(Trade.portfolio_id == p.id).delete()
                                bg_db.query(Order).filter(Order.portfolio_id == p.id).delete()
                                p.initial_cash = target_cap
                                p.cash_balance = target_cap
                                p.realized_pnl = 0.0
                                p.total_fees_paid = 0.0
                                p.peak_portfolio_value = target_cap
                                p.is_kill_switched = False
                                bg_db.add(AuditLog(
                                    user_id=p.user_id,
                                    event_type="SYSTEM",
                                    symbol=None,
                                    decision="EXECUTED",
                                    reason=f"Auto-reset corrupted Main Desk balance back to INR {target_cap:.2f}",
                                    timestamp=datetime.utcnow()
                                ))
                                cleaned_any = True
                                logger.warning(f"Auto-reset corrupted Main Desk portfolio id={p.id} (user_id={p.user_id}) to INR {target_cap:.2f}")
                        if cleaned_any:
                            autopilot_runner.reset_state()
                            bg_db.commit()
                    except Exception as clean_err:
                        logger.error(f"Error during corrupted Main Desk cleanup: {clean_err}")
                        bg_db.rollback()

                    try:
                        from backend.app.services.options_engine import OptionsEngine
                        OptionsEngine._refresh_index_spots_bg()
                    except Exception:
                        pass
                finally:
                    bg_db.close()

            asyncio.create_task(asyncio.to_thread(_bg_startup_maintenance))
        finally:
            db.close()

    # Start continuous background auto-pilot runner & daily WhatsApp scheduler
    if settings.AUTOPILOT_RUNNER_ENABLED:
        autopilot_runner.start()
        from backend.app.services.daily_scheduler_service import daily_scheduler_worker
        daily_scheduler_worker.start()

    yield

    # Shutdown
    if settings.AUTOPILOT_RUNNER_ENABLED:
        from backend.app.services.daily_scheduler_service import daily_scheduler_worker
        daily_scheduler_worker.stop()
    autopilot_runner.stop()
    logger.info("AutoPilot AI Trading Platform shutdown complete.")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Mobile-Responsive AI-Assisted Stock Market Analysis & Automated Paper Trading Platform",
    lifespan=lifespan
)

# CORS Middleware
origins = settings.cors_origins_list
if "*" not in origins and settings.DEBUG:
    origins.append("*")

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request, call_next):
    """Attach standard HTTP security headers to all responses."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response

# Mount API Routers
app.include_router(auth_router)
app.include_router(portfolio_router)
app.include_router(market_router)
app.include_router(scanner_router)
app.include_router(strategy_router)
app.include_router(order_router)
app.include_router(risk_router)
app.include_router(backtest_router)
app.include_router(websocket_router)
app.include_router(autopilot_router)
app.include_router(ai_chat_router)
app.include_router(journal_router)
app.include_router(planner_router)
app.include_router(watchlist_router)
app.include_router(research_router)
app.include_router(scenario_router)
app.include_router(document_router)
app.include_router(reports_router)
app.include_router(orderblock_router, prefix="/api/v1")
app.include_router(options_router)
app.include_router(notes_router)


import os
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

@app.api_route("/api/health", methods=["GET", "HEAD"])
def health_check():
    from backend.app.market_data import market_provider
    resp = {
        "status": "healthy",
        "app_name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "paper_trading_mode": True,
        "live_trading_enabled": False,
        "data_provider": market_provider.get_provider_name(),
        "is_realtime": market_provider.is_realtime,
        "data_delay_seconds": market_provider.data_delay_seconds,
        "initial_capital_inr": settings.INITIAL_VIRTUAL_CAPITAL_INR,
        "intraday_only": settings.INTRADAY_ONLY,
        "kill_switch_closes_positions": settings.KILL_SWITCH_CLOSES_POSITIONS
    }
    if hasattr(market_provider, "_last_error"):
        resp["smartapi_status"] = "connected" if market_provider.is_configured() else (market_provider._last_error or "not_configured")
    return resp

# Production Unified SPA Static File Server
_frontend_dist = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist"))
if os.path.exists(_frontend_dist):
    assets_dir = os.path.join(_frontend_dist, "assets")
    if os.path.exists(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="static_assets")

    @app.api_route("/{full_path:path}", methods=["GET", "HEAD"])
    async def serve_spa(full_path: str):
        if full_path.startswith("api") or full_path.startswith("ws"):
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Not Found")
        candidate = os.path.join(_frontend_dist, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(_frontend_dist, "index.html"))
