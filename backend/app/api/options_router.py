"""Options Trading Desk API Router."""
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from fastapi.responses import Response, FileResponse
from sqlalchemy import case, func
from sqlalchemy.orm import Session

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.options_models import OptionsPortfolio, OptionPosition, OptionTrade
from backend.app.schemas.options_schemas import (
    OptionChainResponse,
    OptionOrderRequest,
    OptionPositionSchema,
    OptionTradeSchema,
    OptionsPortfolioResponse,
    OptionsComparisonResponse,
    AISignalResponse,
    UnderlyingInfoSchema,
    PCRMaxPainResponse,
    SpreadOrderRequest,
    WhatsAppConfigSchema,
    WhatsAppTestRequest,
    BrokerConfigSchema,
    ChallengeResponse,
    TradeReplayResponse,
    TransferFundsSchema,
    TransferFundsResponse,
    VaultPinUpdateSchema
)
from backend.app.auth.dependencies import get_current_user
from backend.app.services.options_engine import OptionsEngine, LOT_SIZE
from backend.app.services.whatsapp_service import WhatsAppAlertService
from backend.app.services.options_audit_archiver import OptionsAuditArchiver

router = APIRouter(prefix="/api/options", tags=["Options Desk"])


@router.get("/underlyings", response_model=List[UnderlyingInfoSchema])
def get_supported_underlyings():
    """Get list of all supported indices and stocks available for options trading."""
    return OptionsEngine.get_supported_underlyings()


@router.get("/chain", response_model=OptionChainResponse)
def get_option_chain(underlying: str = Query("NIFTY", description="Underlying symbol (e.g. NIFTY, BANKNIFTY, RELIANCE, INFY)")):
    """Get live simulated option chain with Greeks (Delta, Theta, IV) for any selected stock or index."""
    return OptionsEngine.get_option_chain(underlying=underlying)


@router.get("/chart")
def get_options_chart(
    underlying: str = Query("NIFTY", description="Underlying symbol"),
    timeframe: str = Query("5m", pattern="^(1m|5m|15m)$"),
    limit: int = Query(48, ge=12, le=120),
    strike_price: Optional[int] = Query(None, ge=50, description="Optional exact strike price (e.g. open position strike)"),
):
    """Get intraday spot + CE/PE option premium candlestick data and day high/low range metrics."""
    return OptionsEngine.get_options_chart_data(
        underlying=underlying,
        timeframe=timeframe,
        limit=limit,
        strike_price=strike_price,
    )


@router.get("/dip-picks")
def get_options_dip_picks(
    timeframe: str = Query("5m", pattern="^(1m|5m|15m)$"),
):
    """Rank all active F&O stocks/indices by proximity to Today's Least Price (Day Low) for AutoPilot & Manual Buy."""
    from datetime import datetime
    from backend.app.market_data.market_calendar import to_ist_datetime

    picks = OptionsEngine.get_dip_scanner_opportunities(timeframe=timeframe)
    return {
        "timeframe": timeframe,
        "generated_at_ist": to_ist_datetime(datetime.utcnow()).strftime("%H:%M:%S IST"),
        "picks": picks,
    }


@router.get("/signal", response_model=AISignalResponse)
def get_ai_signal(underlying: str = Query("NIFTY", description="Underlying symbol")):
    """Get AI directional recommendation for any stock or index option."""
    return OptionsEngine.evaluate_ai_signal(underlying=underlying)


@router.get("/portfolio", response_model=OptionsPortfolioResponse)
def get_options_portfolio(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get options desk portfolio, open positions, realized trades, and win rate.
    Runs continuous risk guardian first to evaluate SL/TP/Trailing.
    """
    portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)

    # 1. Evaluate risk guardian only when open positions exist (avoids extra DB round-trips)
    open_positions = db.query(OptionPosition).filter(
        OptionPosition.portfolio_id == portfolio.id,
        OptionPosition.is_open == True
    ).all()
    if open_positions:
        OptionsEngine.update_positions_and_check_risk(db, current_user.id)
        db.refresh(portfolio)
        open_positions = db.query(OptionPosition).filter(
            OptionPosition.portfolio_id == portfolio.id,
            OptionPosition.is_open == True
        ).all()

    pos_schemas: List[OptionPositionSchema] = []
    total_unrealized_pnl = 0.0
    total_invested_margin = 0.0

    for pos in open_positions:
        cur_premium = pos.current_premium
        margin_inv = pos.entry_premium * pos.quantity
        pos_pnl = (cur_premium - pos.entry_premium) * pos.quantity
        pos_pnl_pct = ((cur_premium - pos.entry_premium) / pos.entry_premium) * 100.0 if pos.entry_premium > 0 else 0.0

        total_unrealized_pnl += pos_pnl
        total_invested_margin += margin_inv

        pos_schemas.append(OptionPositionSchema(
            id=pos.id,
            symbol=pos.symbol,
            underlying=pos.underlying,
            strike_price=pos.strike_price,
            option_type=pos.option_type,
            strategy_type=getattr(pos, "strategy_type", "NAKED") or "NAKED",
            paired_strike=getattr(pos, "paired_strike", None),
            net_debit=getattr(pos, "net_debit", None),
            expiry_date=pos.expiry_date,
            lot_size=pos.lot_size,
            quantity=pos.quantity,
            entry_premium=round(pos.entry_premium, 2),
            current_premium=round(cur_premium, 2),
            stop_loss_premium=round(pos.stop_loss_premium, 2),
            target_premium=round(pos.target_premium, 2),
            trailing_stop_premium=round(pos.trailing_stop_premium, 2),
            trailing_activated=pos.trailing_activated,
            is_open=pos.is_open,
            unrealized_pnl=round(pos_pnl, 2),
            unrealized_pnl_pct=round(pos_pnl_pct, 2),
            invested_margin=round(margin_inv, 2),
            created_at=pos.created_at,
            **OptionsEngine.get_hold_status(pos.id),
        ))

    # 4. Fetch closed trades stats in one SQL query (Windowed to 20 recent rows)
    agg = db.query(
        func.count(OptionTrade.id),
        func.coalesce(func.sum(case((OptionTrade.realized_pnl > 0, 1), else_=0)), 0),
        func.coalesce(func.sum(case((OptionTrade.realized_pnl < 0, 1), else_=0)), 0),
    ).filter(OptionTrade.portfolio_id == portfolio.id).one()
    total_trades = int(agg[0] or 0)
    winning_trades = int(agg[1] or 0)
    losing_trades = int(agg[2] or 0)
    win_rate = round((winning_trades / total_trades * 100.0), 1) if total_trades > 0 else 0.0

    recent_trades = db.query(OptionTrade).filter(
        OptionTrade.portfolio_id == portfolio.id
    ).order_by(OptionTrade.exit_time.desc()).limit(200).all()

    trade_schemas = [
        OptionTradeSchema(
            id=t.id,
            symbol=t.symbol,
            underlying=t.underlying,
            strike_price=t.strike_price,
            option_type=t.option_type,
            expiry_date=t.expiry_date,
            lot_size=t.lot_size,
            quantity=t.quantity,
            entry_premium=round(t.entry_premium, 2),
            exit_premium=round(t.exit_premium, 2),
            realized_pnl=round(t.realized_pnl, 2),
            return_pct=round(t.return_pct, 2),
            fees=round(t.fees, 2),
            entry_time=t.entry_time,
            exit_time=t.exit_time,
            exit_reason=t.exit_reason,
            trade_notes=t.trade_notes,
            strategy_used=getattr(t, "strategy_used", "") or "",
            signal_confidence=getattr(t, "signal_confidence", None),
            entry_reason=getattr(t, "entry_reason", "") or "",
            market_context=getattr(t, "market_context", "") or "",
        ) for t in recent_trades
    ]

    total_portfolio_value = round(portfolio.cash_balance + total_invested_margin + total_unrealized_pnl, 2)

    return OptionsPortfolioResponse(
        initial_capital=round(portfolio.initial_capital, 2),
        cash_balance=round(portfolio.cash_balance, 2),
        realized_pnl=round(portfolio.realized_pnl, 2),
        total_fees=round(portfolio.total_fees, 2),
        peak_equity=round(portfolio.peak_equity, 2),
        current_equity=round(portfolio.cash_balance + total_invested_margin, 2),
        unrealized_pnl=round(total_unrealized_pnl, 2),
        total_portfolio_value=total_portfolio_value,
        is_autopilot_enabled=getattr(portfolio, "is_autopilot_enabled", True),
        whatsapp_phone=getattr(portfolio, "whatsapp_phone", "") or "",
        whatsapp_alerts_enabled=bool(getattr(portfolio, "whatsapp_alerts_enabled", True)),
        broker_name=getattr(portfolio, "broker_name", "PAPER") or "PAPER",
        broker_client_code=getattr(portfolio, "broker_client_code", "") or "",
        is_live_broker_routing=bool(getattr(portfolio, "is_live_broker_routing", False)),
        open_positions=pos_schemas,
        recent_trades=trade_schemas,
        win_rate_pct=win_rate,
        total_trades=total_trades,
        winning_trades=winning_trades,
        losing_trades=losing_trades,
        autopilot_live_status=OptionsEngine.get_live_status(current_user.id),
    )


@router.post("/order")
def place_option_order(
    order_in: OptionOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Execute option BUY order (₹4.8k max margin, -20% SL, +40% TP1).
    """
    try:
        res = OptionsEngine.place_order(
            db=db,
            user_id=current_user.id,
            symbol=order_in.symbol,
            strike_price=order_in.strike_price,
            option_type=order_in.option_type,
            expiry_date=order_in.expiry_date,
            quantity=order_in.quantity,
            underlying=order_in.underlying
        )
        return res
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/square-off/{position_id}")
def square_off_position(
    position_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Square off active option position manually (strictly owned by current_user)."""
    from backend.app.models.options_models import OptionPosition, OptionsPortfolio
    owned = (
        db.query(OptionPosition)
        .join(OptionsPortfolio, OptionPosition.portfolio_id == OptionsPortfolio.id)
        .filter(OptionPosition.id == position_id, OptionsPortfolio.user_id == current_user.id)
        .first()
    )
    if not owned:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active option position not found.")
    try:
        res = OptionsEngine.square_off_position(
            db=db,
            position_id=position_id,
            exit_reason="MANUAL_EXIT"
        )
        return res
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/positions/{position_id}/hold")
def hold_option_position(
    position_id: int,
    minutes: int = 5,
    extend: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Pause auto-exit (SL / TIME_DECAY / Trailing) on an active option position for up to 15 minutes (default 5m). Pass extend=true to add minutes onto current hold."""
    from backend.app.models.options_models import OptionPosition, OptionsPortfolio
    owned = (
        db.query(OptionPosition)
        .join(OptionsPortfolio, OptionPosition.portfolio_id == OptionsPortfolio.id)
        .filter(
            OptionPosition.id == position_id,
            OptionsPortfolio.user_id == current_user.id,
            OptionPosition.is_open == True,
        )
        .first()
    )
    if not owned:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active option position not found.")
    return OptionsEngine.set_position_hold(position_id=position_id, minutes=minutes, extend=extend)


@router.get("/nfo-status")
def get_nfo_pricing_status():
    """Verify Angel One SmartAPI live NFO option token index status and test sample NIFTY LTP."""
    from backend.app.market_data import market_provider
    fn = getattr(market_provider, "get_nfo_status", None)
    status_info = fn() if callable(fn) else {"loaded_tokens": 0, "note": "Provider has no NFO resolver"}
    # Kick off lazy load if not yet loaded
    if status_info.get("loaded_tokens", 0) == 0 and callable(getattr(market_provider, "_load_nfo_master_bg", None)):
        market_provider._load_nfo_master_bg()
    return {
        "pricing_mode": "LIVE_NFO_PRIMARY_BS_FALLBACK",
        "smartapi_configured": bool(market_provider.is_configured()) if hasattr(market_provider, "is_configured") else False,
        **status_info,
    }


@router.get("/ai-thinking")
def get_ai_thinking_report(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Step 7 & 8: Return saved trade decisions (winners vs losers), strategy learning stats, and daily metrics."""
    from backend.app.models.options_models import OptionTrade
    portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    insights = OptionsEngine.get_options_ai_insights(db, current_user.id)
    trades = (
        db.query(OptionTrade)
        .filter(OptionTrade.portfolio_id == portfolio.id)
        .order_by(OptionTrade.exit_time.desc())
        .limit(100)
        .all()
    )

    def _serialize(t: OptionTrade) -> dict:
        reason = (getattr(t, "entry_reason", None) or "").strip()
        return {
            "id": t.id,
            "symbol": t.symbol,
            "underlying": t.underlying,
            "option_type": t.option_type,
            "entry_premium": round(float(t.entry_premium or 0.0), 2),
            "exit_premium": round(float(t.exit_premium or 0.0), 2),
            "realized_pnl": round(float(t.realized_pnl or 0.0), 2),
            "return_pct": round(float(t.return_pct or 0.0), 2),
            "exit_reason": t.exit_reason,
            "exit_time": t.exit_time.isoformat() if t.exit_time else None,
            "strategy_used": getattr(t, "strategy_used", "") or "",
            "signal_confidence": getattr(t, "signal_confidence", None),
            "entry_reason": reason if reason else "ఈ ట్రేడ్‌కి కారణం సేవ్ కాలేదు",
            "has_saved_reason": bool(reason),
            "market_context": getattr(t, "market_context", "") or "",
        }

    serialized = [_serialize(t) for t in trades]
    return {
        "insights": insights,
        "winners": [x for x in serialized if x["realized_pnl"] > 0][:30],
        "losers": [x for x in serialized if x["realized_pnl"] < 0][:30],
        "all_trades": serialized,
    }


@router.post("/ai-thinking/ask")
def ask_ai_thinking(
    payload: dict,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Grounded Q&A: answer strictly from saved trade records; never hallucinate missing reasons."""
    from backend.app.models.options_models import OptionTrade
    question = str((payload or {}).get("question") or "").strip()
    if not question:
        return {"answer": "దయచేసి ఏదైనా ట్రేడ్ లేదా షేర్ పేరు అడగండి (ఉదా: 'RELIANCE ఎందుకు కొన్నావు?').", "matched_trade": None}

    q_up = question.upper()
    portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    trades = (
        db.query(OptionTrade)
        .filter(OptionTrade.portfolio_id == portfolio.id)
        .order_by(OptionTrade.exit_time.desc())
        .limit(150)
        .all()
    )
    matched = None
    for t in trades:
        sym = (t.symbol or "").upper()
        und = (t.underlying or "").upper()
        if (sym and sym in q_up) or (und and und in q_up):
            matched = t
            break

    if not matched:
        return {
            "answer": "మీ ప్రశ్నకు సరిపోయే ట్రేడ్ సేవ్ అయిన రికార్డులలో కనిపించలేదు. దయచేసి షేర్ పేరు సరిగ్గా రాయండి (ఉదా: TCS, RELIANCE, NIFTY).",
            "matched_trade": None,
        }

    reason = (getattr(matched, "entry_reason", None) or "").strip()
    strat = (getattr(matched, "strategy_used", None) or "").strip()
    conf = getattr(matched, "signal_confidence", None)
    ctx = (getattr(matched, "market_context", None) or "").strip()
    pnl = float(matched.realized_pnl or 0.0)
    sign = "+" if pnl >= 0 else "-"

    if not reason:
        return {
            "answer": (
                f"ఈ ట్రేడ్‌కి కారణం సేవ్ కాలేదు.\n"
                f"ట్రేడ్: {matched.symbol} | ఎంట్రీ: ₹{matched.entry_premium:.2f} | ఎగ్జిట్: ₹{matched.exit_premium:.2f} | "
                f"ఫలితం: {sign}₹{abs(pnl):,.2f} ({matched.return_pct:+.1f}%) | ఎగ్జిట్ కారణం: {matched.exit_reason}"
            ),
            "matched_trade": {"id": matched.id, "symbol": matched.symbol, "has_saved_reason": False},
        }

    conf_str = f" | సిగ్నల్ బలం: {conf:.1f}%" if conf is not None else ""
    strat_str = f" | స్ట్రాటజీ: {strat}" if strat else ""
    ctx_str = f"\nమార్కెట్ పరిస్థితి: {ctx}" if ctx else ""
    return {
        "answer": (
            f"ట్రేడ్: {matched.symbol}{strat_str}{conf_str}\n"
            f"కొన్న కారణం: {reason}{ctx_str}\n"
            f"ఎంట్రీ: ₹{matched.entry_premium:.2f} → ఎగ్జిట్: ₹{matched.exit_premium:.2f} | "
            f"ఫలితం: {sign}₹{abs(pnl):,.2f} ({matched.return_pct:+.1f}%) | ఎగ్జిట్: {matched.exit_reason}"
        ),
        "matched_trade": {"id": matched.id, "symbol": matched.symbol, "has_saved_reason": True},
    }


@router.post("/autopilot/toggle")
def toggle_autopilot(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Toggle autonomous options auto-pilot ON / OFF."""
    portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    portfolio.is_autopilot_enabled = not portfolio.is_autopilot_enabled
    db.commit()
    db.refresh(portfolio)
    return {
        "status": "SUCCESS",
        "is_autopilot_enabled": portfolio.is_autopilot_enabled,
        "message": f"Options AutoPilot is now {'ENABLED' if portfolio.is_autopilot_enabled else 'DISABLED'}."
    }


@router.get("/comparison", response_model=OptionsComparisonResponse)
def get_comparison(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get side-by-side performance analytics between Equity and Options."""
    return OptionsEngine.get_comparison_metrics(db, current_user.id)


# -------------------------------------------------------------
# 1. Real-Time PCR (Put-Call Ratio) & Institutional Max Pain
# -------------------------------------------------------------
@router.get("/pcr-maxpain", response_model=PCRMaxPainResponse)
def get_pcr_max_pain(
    underlying: str = Query("NIFTY", description="Underlying symbol (e.g. NIFTY, BANKNIFTY, RELIANCE, INFY)")
):
    """
    Get live Put-Call Ratio (PCR) and Institutional Max Pain strike analysis.
    Identifies institutional floor and ceiling levels.
    """
    return OptionsEngine.calculate_pcr_and_max_pain(underlying=underlying)


# -------------------------------------------------------------
# 2. 1-Click Hedged Spreads
# -------------------------------------------------------------
@router.post("/spread/order")
def execute_spread_order(
    spread_in: SpreadOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Execute 1-Click Hedged Spread (Bull Call Spread or Bear Put Spread).
    Cuts risk & margin in half and immunizes against overnight theta decay.
    """
    try:
        res = OptionsEngine.execute_hedged_spread(
            db=db,
            user_id=current_user.id,
            underlying=spread_in.underlying,
            spread_type=spread_in.spread_type,
            quantity=spread_in.quantity
        )
        return res
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


# -------------------------------------------------------------
# 3. 30-Day ₹5k Capital Compounding Challenge
# -------------------------------------------------------------
@router.get("/challenge", response_model=ChallengeResponse)
def get_challenge_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get 30-Day ₹5,000 Capital Compounding Challenge status, stage milestones, and risk badges.
    """
    return OptionsEngine.get_challenge_progress(db=db, user_id=current_user.id)


# -------------------------------------------------------------
# 4. Tick-by-Tick Trade Replay & Simulator
# -------------------------------------------------------------
@router.get("/trade-replay/{trade_id}", response_model=TradeReplayResponse)
def get_trade_replay(
    trade_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get tick-by-tick trajectory and post-mortem review for any executed option trade.
    """
    try:
        return OptionsEngine.get_trade_replay(db=db, trade_id=trade_id, user_id=current_user.id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


# -------------------------------------------------------------
# 5. WhatsApp Real-Time Notification Engine
# -------------------------------------------------------------
@router.get("/whatsapp/config")
def get_whatsapp_config(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get user's configured WhatsApp phone number and alert preferences."""
    return OptionsEngine.get_whatsapp_config(db=db, user_id=current_user.id)


@router.post("/whatsapp/configure")
def configure_whatsapp(
    config_in: WhatsAppConfigSchema,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Save WhatsApp alert phone number and toggle notifications."""
    return OptionsEngine.configure_whatsapp(
        db=db,
        user_id=current_user.id,
        phone=config_in.phone,
        alerts_enabled=config_in.alerts_enabled,
        phone_number_id=config_in.phone_number_id,
        access_token=config_in.access_token,
        api_key=config_in.api_key,
        telegram_bot_token=config_in.telegram_bot_token,
        telegram_chat_id=config_in.telegram_chat_id,
    )


@router.post("/whatsapp/test")
def test_whatsapp_alert(
    test_in: WhatsAppTestRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Send test alert to verify WhatsApp integration and return 1-click dispatch link."""
    time_str = WhatsAppAlertService.get_ist_time_str()
    sample_msg = test_in.custom_message or (
        "⚡ *AutoPilot AI Telemetry | Connection Verified* 🟢\n"
        "━━━━━━━━━━━━━━━━━━\n"
        "✅ Real-time algorithmic trading alerts and voice telemetry are now actively connected to your verified WhatsApp.\n\n"
        "🔔 *Active Automated Alerts:*\n"
        "• 🟢 Autonomous Option Orders (Buy / Spread)\n"
        "• 🎯 Profit Target Booking (+40% Gain)\n"
        "• 🛑 Stop-Loss Capital Shield (-20% Protection)\n"
        "• 🟡 Trailing Stop-Loss Dynamic Profit Locking\n"
        "• ⚡ 15:10 IST Mandatory EOD Auto Square-Off\n"
        "• 🌅 Pre-Market & Post-Market Intelligence Digests\n"
        f"⏰ Timestamp: {time_str}\n"
        "🌐 *Institutional Terminal:* https://autopilot-ai-trading.onrender.com\n"
        "━━━━━━━━━━━━━━━━━━\n"
        "🛡️ _AutoPilot AI • Capital Preservation & Automated Discipline First._"
    )
    res = WhatsAppAlertService.dispatch_alert(
        db=db,
        user_id=current_user.id,
        phone=test_in.phone,
        message=sample_msg,
        category="WHATSAPP_TEST"
    )
    return res


# -------------------------------------------------------------
# 6. 1-Click Real Broker Bridge Gateway
# -------------------------------------------------------------
@router.get("/broker/config")
def get_broker_bridge_config(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get active broker bridge configuration and supported gateway connectors."""
    return OptionsEngine.get_broker_config(db=db, user_id=current_user.id)


@router.post("/broker/configure")
def configure_broker_bridge(
    broker_in: BrokerConfigSchema,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Save broker API credentials and set Live Demat vs Paper Trading toggle."""
    try:
        return OptionsEngine.configure_broker(
            db=db,
            user_id=current_user.id,
            broker_name=broker_in.broker_name,
            api_key=broker_in.broker_api_key,
            client_code=broker_in.broker_client_code,
            is_live_broker_routing=broker_in.is_live_broker_routing
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/broker/test-connection")
def test_broker_bridge_connection(
    test_in: BrokerConfigSchema
):
    """Verify handshake ping with selected broker OMS."""
    try:
        return OptionsEngine.test_broker_connection(
            broker_name=test_in.broker_name,
            api_key=test_in.broker_api_key or "",
            client_code=test_in.broker_client_code or ""
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/transfer-funds", response_model=TransferFundsResponse)
def transfer_funds_between_desks(
    transfer_in: TransferFundsSchema,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Transfer profits or capital between Options Desk and Main Equity Desk."""
    try:
        return OptionsEngine.transfer_funds(
            db=db,
            user_id=current_user.id,
            amount=transfer_in.amount,
            from_desk=transfer_in.from_desk,
            note=transfer_in.note or "Profit Vault Transfer"
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/vault/status")
def get_vault_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Returns the current Capital Vault and 3-Strategy allocation status."""
    import json
    from backend.app.models.portfolio import Portfolio
    from backend.app.models.audit_log import AuditLog
    from backend.app.models.strategy_config import StrategyConfig

    opt_portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    equity_portfolio = db.query(Portfolio).filter(Portfolio.user_id == current_user.id).first()
    equity_cash = equity_portfolio.cash_balance if equity_portfolio else 0.0

    # Calculate total profit transferred to main desk
    transfer_audits = db.query(AuditLog).filter(
        AuditLog.user_id == current_user.id,
        AuditLog.event_type == "FUNDS_TRANSFER"
    ).all()
    transferred_total = 0.0
    for a in transfer_audits:
        try:
            d = json.loads(a.details_json) if a.details_json else {}
            if d.get("from_desk") == "OPTIONS":
                transferred_total += float(d.get("amount", 0.0))
        except Exception:
            pass

    # Strategy configurations (Options 2 & 3 default to SLEEP unless activated by user)
    s_spreads = db.query(StrategyConfig).filter(
        StrategyConfig.user_id == current_user.id,
        StrategyConfig.strategy_name == "dynamic_spreads"
    ).first()
    is_spreads_active = s_spreads.is_active if s_spreads else False

    s_bluechip = db.query(StrategyConfig).filter(
        StrategyConfig.user_id == current_user.id,
        StrategyConfig.strategy_name == "bluechip_swing"
    ).first()
    is_bluechip_active = s_bluechip.is_active if s_bluechip else False

    # Build recent transfers list (newest first) — includes manual transfers, undos, AND auto-vault sweeps
    recent_transfer_audits = db.query(AuditLog).filter(
        AuditLog.user_id == current_user.id,
        AuditLog.event_type.in_(["FUNDS_TRANSFER", "FUNDS_TRANSFER_UNDO", "AUTO_VAULT_SWEEP"])
    ).order_by(AuditLog.id.desc()).limit(30).all()

    import re as _re
    recent_transfers = []
    for a in recent_transfer_audits:
        try:
            d = json.loads(a.details_json) if a.details_json else {}
            amt = float(d.get("amount", 0.0))
            from_desk = d.get("from_desk", "OPTIONS")
            to_desk = d.get("to_desk", "VAULT" if a.event_type == "AUTO_VAULT_SWEEP" else "EQUITY")
            if a.event_type == "AUTO_VAULT_SWEEP" and amt <= 0 and a.reason:
                m = _re.search(r"₹([\d,]+(?:\.\d+)?)", a.reason)
                if m:
                    amt = float(m.group(1).replace(",", ""))
            recent_transfers.append({
                "id": a.id,
                "amount": round(amt, 2),
                "from_desk": from_desk,
                "to_desk": to_desk,
                "event_type": a.event_type,
                "timestamp": a.timestamp.strftime("%Y-%m-%d %H:%M:%S") if a.timestamp else "",
                "reason": a.reason
            })
        except Exception:
            pass

    vault_locked = round(getattr(opt_portfolio, "profit_vault_locked", 0.0), 2)

    return {
        "main_equity_cash_balance": round(equity_cash, 2),
        "options_cash_balance": round(opt_portfolio.cash_balance, 2),
        "options_realized_pnl": round(opt_portfolio.realized_pnl, 2),
        "profit_vault_locked": vault_locked,
        "vault_pin_default": "••••",
        "recent_transfers": recent_transfers,
        "strategies": {
            "option_1_vault": {
                "name": "Option 1: Safe Profit Vault",
                "status": "ACTIVE",
                "locked_amount": vault_locked,
                "description": "Custom profit vault transfer between desks with Security PIN lock"
            },
            "option_2_dynamic_spreads": {
                "name": "Option 2: Dynamic Multi-Asset Spreads",
                "status": "ACTIVE" if is_spreads_active else "SLEEP",
                "description": "Multi-asset hedged spreads (NIFTY & BANKNIFTY)"
            },
            "option_3_bluechip_swing": {
                "name": "Option 3: Blue-Chip Swing Auto-Deploy",
                "status": "ACTIVE" if is_bluechip_active else "SLEEP",
                "description": "Bluechip equity swing accumulation"
            }
        }
    }


@router.post("/vault/transfer", response_model=TransferFundsResponse)
def transfer_profit_vault(
    transfer_in: TransferFundsSchema,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Transfer funds using the Vault interface with Security PIN verification."""
    try:
        return OptionsEngine.transfer_funds(
            db=db,
            user_id=current_user.id,
            amount=transfer_in.amount,
            from_desk=transfer_in.from_desk or "OPTIONS",
            to_desk=transfer_in.to_desk or "VAULT",
            pin=transfer_in.pin,
            note=transfer_in.note or "Capital Vault Transfer"
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/vault/undo")
def undo_last_vault_transfer(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Undo the most recent vault fund transfer."""
    try:
        return OptionsEngine.undo_last_transfer(db=db, user_id=current_user.id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


_PIN_ATTEMPTS: Dict[int, list] = {}


@router.post("/vault/verify-pin")
def verify_vault_pin(
    payload: Dict[str, Any],
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Verify Owner Vault PIN with brute-force rate limiting (5 fails / 60s lockout)."""
    import time
    from backend.app.utils.crypto import verify_pin

    now = time.time()
    attempts = [ts for ts in _PIN_ATTEMPTS.get(current_user.id, []) if now - ts < 60.0]
    if len(attempts) >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed PIN attempts. Please wait 60 seconds."
        )

    opt_portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    saved_pin = getattr(opt_portfolio, "vault_pin", "7981") or "7981"
    provided = str(payload.get("pin") or "").strip()
    if not verify_pin(provided, saved_pin):
        attempts.append(now)
        _PIN_ATTEMPTS[current_user.id] = attempts
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid Security PIN")

    _PIN_ATTEMPTS.pop(current_user.id, None)
    return {"verified": True}


@router.post("/vault/pin")
def update_vault_pin(
    pin_in: VaultPinUpdateSchema,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Update 4-digit Vault Security PIN."""
    try:
        return OptionsEngine.set_vault_pin(
            db=db,
            user_id=current_user.id,
            current_pin=pin_in.current_pin,
            new_pin=pin_in.new_pin
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/vault/strategy/toggle")
def toggle_vault_strategy(
    payload: Dict[str, Any],
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Toggle Option 2 or Option 3 strategy between SLEEP and ACTIVE mode."""
    from backend.app.models.strategy_config import StrategyConfig
    strategy_key = payload.get("strategy_key")
    is_active = bool(payload.get("enabled", False))

    if not strategy_key:
        raise HTTPException(status_code=400, detail="Missing strategy_key")

    cfg = db.query(StrategyConfig).filter(
        StrategyConfig.user_id == current_user.id,
        StrategyConfig.strategy_name == strategy_key
    ).first()

    if not cfg:
        cfg = StrategyConfig(
            user_id=current_user.id,
            strategy_name=strategy_key,
            is_active=is_active,
            parameters_json="{}"
        )
        db.add(cfg)
    else:
        cfg.is_active = is_active

    db.commit()
    db.refresh(cfg)
    return {
        "strategy_key": strategy_key,
        "is_active": cfg.is_active,
        "status": "ACTIVE" if cfg.is_active else "SLEEP",
        "message": f"Strategy {strategy_key} status set to {'ACTIVE' if cfg.is_active else 'SLEEP'}."
    }


@router.get("/taxes")
def get_tax_and_charges_breakdown(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns statutory Indian F&O taxes (STT, GST, Exchange charges, Stamp Duty, SEBI fees),
    business income tax estimation, and realistic real-world trading vs paper simulation comparison.
    """
    return OptionsEngine.get_tax_and_charges_breakdown(db=db, user_id=current_user.id)


# -------------------------------------------------------------
# 6. Automated Daily WhatsApp Schedule Management
# -------------------------------------------------------------
@router.get("/whatsapp/schedule")
def get_whatsapp_schedule_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns the daily automated WhatsApp notification schedule,
    covering trading days (09:00, 15:30, 19:00) and weekend/holidays (10:00, 18:00),
    along with today's dispatch state and next trigger time.
    """
    from backend.app.services.daily_scheduler_service import DailySchedulerService
    return DailySchedulerService.get_schedule_status(db)


@router.post("/whatsapp/schedule/test-slot")
def test_whatsapp_schedule_slot(
    slot_key: str = Query(..., description="Schedule slot key (e.g. MORNING_BRIEF, MARKET_WRAP, EVENING_DIGEST, WEEKEND_MORNING, WEEKEND_EVENING)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Manually triggers an immediate test dispatch for any scheduled briefing slot,
    sending both the WhatsApp text message and the neural voice note to the user.
    """
    from backend.app.services.daily_scheduler_service import DailySchedulerService
    if slot_key not in DailySchedulerService.SLOTS_CONFIG:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid slot_key '{slot_key}'. Valid options: {list(DailySchedulerService.SLOTS_CONFIG.keys())}"
        )
    return DailySchedulerService.dispatch_slot(slot_key=slot_key, db=db, force=True)


# -------------------------------------------------------------
# 7. Compressed Cold Storage & Audit Archive Exports
# -------------------------------------------------------------
@router.get("/audit/weeks")
def get_audit_weekly_archives(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    List all available weekly compressed archives (.csv.gz) with trade counts and file sizes.
    Backfills automatically from DB if archive directory is empty.
    """
    archives = OptionsAuditArchiver.list_weekly_archives()
    if not archives:
        OptionsAuditArchiver.backfill_from_db(db)
        archives = OptionsAuditArchiver.list_weekly_archives()
    return {"status": "SUCCESS", "archives": archives}


@router.get("/audit/download/csv")
def download_full_audit_csv(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Stream full historical uncompressed CSV of all closed option trades for Excel / tax audit.
    """
    from datetime import datetime as dt_now
    csv_content = OptionsAuditArchiver.export_full_csv_string(db, user_id=None)
    filename = f"options_audit_ledger_{dt_now.now().strftime('%Y%m%d_%H%M%S')}.csv"
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-cache"
        }
    )


@router.post("/backup-telegram")
def backup_to_telegram(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Immediately export user's trades, balances, and journal to their Telegram Bot as a JSON backup file."""
    from backend.app.services.daily_scheduler_service import DailySchedulerService
    res = DailySchedulerService.backup_user_data_to_telegram(db=db, user_id=current_user.id)
    if not res.get("success"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=res.get("error") or res.get("message") or "Telegram backup failed",
        )
    return {"status": "SUCCESS", "message": "Backup file sent to your Telegram Bot!", **res}


@router.get("/audit/download/week")
def download_weekly_archive(
    week: str = Query(..., description="ISO week identifier, e.g. '2026-W48' or '2026_W48'"),
    current_user: User = Depends(get_current_user)
):
    """
    Download a specific week's compressed cold storage archive (.csv.gz).
    """
    file_path = OptionsAuditArchiver.get_weekly_archive_path(week)
    if not file_path or not file_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Weekly archive for '{week}' not found."
        )
    return FileResponse(
        path=str(file_path),
        media_type="application/gzip",
        filename=file_path.name,
        headers={"Content-Disposition": f'attachment; filename="{file_path.name}"'}
    )


@router.get("/audit/download/weekly-pdf")
def download_weekly_pdf_report(
    days: int = Query(7, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Download a formatted Weekly Activity & Trade Audit PDF report."""
    from backend.app.services.weekly_pdf_report import generate_weekly_pdf_bytes
    pdf_bytes, filename, _ = generate_weekly_pdf_bytes(db, current_user.id, days=days)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/audit/send-weekly-telegram")
def send_weekly_pdf_telegram(
    days: int = Query(7, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate and send the Weekly Activity & Trade Audit PDF directly to Telegram."""
    from backend.app.services.weekly_pdf_report import send_weekly_pdf_to_telegram
    res = send_weekly_pdf_to_telegram(db, current_user.id, days=days)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error", "Failed to send Weekly PDF to Telegram."))
    return res


@router.delete("/audit/trades/{trade_id}")
def delete_erroneous_option_trade(
    trade_id: int,
    reason: str = Query("Mixed price-source anomaly cleanup"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Owner-only audit cleanup: remove an erroneous OptionTrade and reconcile cash/realized P&L/fees atomically."""
    if (current_user.email or "").lower() != "demo@autopilot.ai":
        raise HTTPException(status_code=403, detail="Owner access required for audit trade cleanup.")
    from backend.app.models.options_models import OptionsPortfolio, OptionTrade
    from backend.app.models.audit_log import AuditLog

    portfolio = db.query(OptionsPortfolio).filter(OptionsPortfolio.user_id == current_user.id).first()
    if not portfolio:
        raise HTTPException(status_code=404, detail="Options portfolio not found.")

    trade = (
        db.query(OptionTrade)
        .filter(OptionTrade.id == trade_id, OptionTrade.portfolio_id == portfolio.id)
        .first()
    )
    if not trade:
        raise HTTPException(status_code=404, detail=f"OptionTrade #{trade_id} not found.")

    removed_pnl = round(float(trade.realized_pnl or 0.0), 2)
    removed_fees = round(float(trade.fees or 0.0), 2)
    removed_sym = trade.symbol

    portfolio.cash_balance = round(float(portfolio.cash_balance or 0.0) - removed_pnl, 2)
    portfolio.realized_pnl = round(float(portfolio.realized_pnl or 0.0) - removed_pnl, 2)
    portfolio.total_fees = round(max(0.0, float(portfolio.total_fees or 0.0) - removed_fees), 2)
    if portfolio.cash_balance < portfolio.peak_equity:
        portfolio.peak_equity = max(float(portfolio.initial_capital or 5000.0), portfolio.cash_balance)

    db.add(AuditLog(
        user_id=current_user.id,
        event_type="TRADE_REMOVED_AUDIT",
        symbol=removed_sym,
        decision="CLEANED",
        reason=f"Removed erroneous trade #{trade_id} ({removed_sym}, pnl={removed_pnl:+.2f}, fees={removed_fees:.2f}): {reason}",
    ))
    db.delete(trade)
    db.commit()
    db.refresh(portfolio)

    return {
        "status": "DELETED",
        "removed_trade_id": trade_id,
        "removed_symbol": removed_sym,
        "reversed_pnl": removed_pnl,
        "reversed_fees": removed_fees,
        "new_cash_balance": portfolio.cash_balance,
        "new_realized_pnl": portfolio.realized_pnl,
    }


@router.get("/audit/watchdog")
def check_sentinel_watchdog(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Run the ₹0 Auto-Sentinel Watchdog on demand and return live health checks."""
    return OptionsEngine.run_sentinel_watchdog(db, current_user.id, force=True)


@router.post("/audit/run-cycle")
def trigger_options_cycle_once(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Owner-only diagnostic: run one autonomous_options_cycle synchronously and return its exact status."""
    if (current_user.email or "").lower() != "demo@autopilot.ai":
        raise HTTPException(status_code=403, detail="Owner access required.")
    return OptionsEngine.autonomous_options_cycle(db, current_user.id)


@router.post("/audit/reconcile-cash")
def reconcile_options_cash(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Owner-only ledger reconciliation: align cash_balance to initial_capital + realized_pnl - vault - open_margin."""
    if (current_user.email or "").lower() != "demo@autopilot.ai":
        raise HTTPException(status_code=403, detail="Owner access required.")
    from backend.app.models.options_models import OptionsPortfolio, OptionPosition
    from backend.app.models.audit_log import AuditLog

    portfolio = db.query(OptionsPortfolio).filter(OptionsPortfolio.user_id == current_user.id).first()
    if not portfolio:
        raise HTTPException(status_code=404, detail="Options portfolio not found.")

    open_margin = sum(
        float(p.entry_premium or 0.0) * int(p.quantity or 0)
        for p in db.query(OptionPosition).filter(OptionPosition.portfolio_id == portfolio.id, OptionPosition.is_open == True).all()
    )
    old_cash = round(float(portfolio.cash_balance or 0.0), 2)
    vault = round(float(getattr(portfolio, "profit_vault_locked", 0.0) or 0.0), 2)
    expected_cash = round(float(portfolio.initial_capital or 5000.0) + float(portfolio.realized_pnl or 0.0) - vault - open_margin, 2)
    diff = round(old_cash - expected_cash, 2)
    portfolio.cash_balance = expected_cash
    if portfolio.cash_balance < portfolio.peak_equity:
        portfolio.peak_equity = max(float(portfolio.initial_capital or 5000.0), portfolio.cash_balance)

    db.add(AuditLog(
        user_id=current_user.id,
        event_type="CASH_RECONCILED_AUDIT",
        symbol="CASH",
        decision="RECONCILED",
        reason=f"Reconciled cash_balance from Rs.{old_cash:.2f} to Rs.{expected_cash:.2f} (diff Rs.{diff:+.2f})",
    ))
    db.commit()
    db.refresh(portfolio)
    return {
        "status": "RECONCILED",
        "old_cash_balance": old_cash,
        "new_cash_balance": portfolio.cash_balance,
        "adjustment": -diff,
        "realized_pnl": portfolio.realized_pnl,
        "initial_capital": portfolio.initial_capital,
    }


class BackupRestoreRequest(BaseModel):
    backup_date_ist: Optional[str] = None
    options_portfolio: Optional[Dict[str, Any]] = None
    options_trades: Optional[List[Dict[str, Any]]] = None
    main_portfolio: Optional[Dict[str, Any]] = None
    restore_balances: bool = True


@router.post("/audit/restore-backup")
def restore_from_telegram_backup(
    payload: BackupRestoreRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Restore Options/Main portfolio balances and missing OptionTrades from a Telegram JSON backup."""
    import re
    from datetime import datetime
    from backend.app.services.options_engine import OptionsEngine
    from backend.app.models.portfolio import Portfolio
    from backend.app.models.audit_log import AuditLog

    opt_port = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    main_port = db.query(Portfolio).filter(Portfolio.user_id == current_user.id).first()

    if payload.restore_balances and payload.options_portfolio:
        op = payload.options_portfolio
        if op.get("cash_balance") is not None:
            opt_port.cash_balance = round(float(op["cash_balance"]), 2)
        if op.get("profit_vault_locked") is not None:
            opt_port.profit_vault_locked = round(float(op["profit_vault_locked"]), 2)
        if op.get("realized_pnl") is not None:
            opt_port.realized_pnl = round(float(op["realized_pnl"]), 2)
        if op.get("total_fees") is not None:
            opt_port.total_fees = round(float(op["total_fees"]), 2)

    if payload.restore_balances and main_port and payload.main_portfolio:
        mp = payload.main_portfolio
        if mp.get("cash_balance") is not None:
            main_port.cash_balance = round(float(mp["cash_balance"]), 2)
        if mp.get("realized_pnl") is not None:
            main_port.realized_pnl = round(float(mp["realized_pnl"]), 2)

    existing_trades = db.query(OptionTrade).filter(OptionTrade.portfolio_id == opt_port.id).all()
    existing_keys = {
        (
            t.symbol,
            t.exit_time.isoformat()[:19] if t.exit_time else "",
            round(float(t.entry_premium or 0.0), 2),
            round(float(t.exit_premium or 0.0), 2),
        )
        for t in existing_trades
    }

    restored_count = 0
    skipped_count = 0
    for item in (payload.options_trades or []):
        sym = str(item.get("symbol") or "").strip().upper()
        if not sym:
            continue
        exit_iso = str(item.get("exit_time") or "")
        entry_iso = str(item.get("entry_time") or "")
        entry_p = round(float(item.get("entry_premium") or 0.0), 2)
        exit_p = round(float(item.get("exit_premium") or 0.0), 2)
        dedup_key = (sym, exit_iso[:19], entry_p, exit_p)
        if dedup_key in existing_keys:
            skipped_count += 1
            continue

        m = re.search(r"(\d+(?:\.\d+)?)(CE|PE)$", sym)
        strike_val = float(m.group(1)) if m else 0.0
        opt_type = m.group(2) if m else "CE"
        qty = int(item.get("quantity") or 1)
        try:
            entry_dt = datetime.fromisoformat(entry_iso.replace("Z", "+00:00")).replace(tzinfo=None) if entry_iso else datetime.utcnow()
        except Exception:
            entry_dt = datetime.utcnow()
        try:
            exit_dt = datetime.fromisoformat(exit_iso.replace("Z", "+00:00")).replace(tzinfo=None) if exit_iso else datetime.utcnow()
        except Exception:
            exit_dt = datetime.utcnow()

        pnl_val = round(float(item.get("realized_pnl") or 0.0), 2)
        fees_val = round(float(item.get("fees") or 0.0), 2)
        ret_pct = round(((exit_p - entry_p) / entry_p * 100.0), 2) if entry_p > 0 else 0.0

        db.add(
            OptionTrade(
                portfolio_id=opt_port.id,
                symbol=sym,
                underlying=str(item.get("underlying") or "NIFTY").upper(),
                strike_price=strike_val,
                option_type=opt_type,
                expiry_date="RESTORED",
                lot_size=qty,
                quantity=qty,
                entry_premium=entry_p,
                exit_premium=exit_p,
                realized_pnl=pnl_val,
                gross_pnl=round(pnl_val + fees_val, 2),
                net_pnl=pnl_val,
                return_pct=ret_pct,
                fees=fees_val,
                entry_time=entry_dt,
                exit_time=exit_dt,
                exit_reason=str(item.get("exit_reason") or "RESTORED_BACKUP"),
                trade_notes=f"Restored from backup ({payload.backup_date_ist or 'JSON'})",
            )
        )
        existing_keys.add(dedup_key)
        restored_count += 1

    db.add(
        AuditLog(
            user_id=current_user.id,
            event_type="BACKUP_RESTORED",
            symbol=None,
            decision="EXECUTED",
            reason=f"Restored {restored_count} option trades (skipped {skipped_count} existing) from backup.",
        )
    )
    db.commit()
    return {
        "success": True,
        "restored_trades": restored_count,
        "skipped_duplicates": skipped_count,
        "options_cash_balance": opt_port.cash_balance,
        "vault_balance": getattr(opt_port, "profit_vault_locked", 0.0),
    }


class BrokerModeSwitchRequest(BaseModel):
    is_live_broker_routing: bool
    pin: str = Field(..., min_length=4, max_length=20)
    acknowledged_risks: bool = False


@router.get("/broker/readiness")
def get_broker_readiness(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Pre-flight readiness checklist for Angel One TOTP, NSE lot sizes, and Paper <-> Live safety."""
    import time as _time
    from backend.app.config import settings
    from backend.app.market_data import market_provider
    from backend.app.services.options_engine import OptionsEngine, SUPPORTED_UNDERLYINGS

    portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    smartapi_ok = bool(market_provider.is_configured())

    t0 = _time.time()
    spot_price, _ = OptionsEngine.get_underlying_spot("NIFTY")
    latency_ms = round((_time.time() - t0) * 1000.0, 1)

    lot_sample = [
        {"symbol": sym, "lot_size": cfg["lot_size"], "strike_step": cfg["strike_step"]}
        for sym, cfg in list(SUPPORTED_UNDERLYINGS.items())[:6]
    ]
    broker_creds_ok = bool(
        (portfolio.broker_name or "PAPER").upper() != "PAPER"
        and (portfolio.broker_client_code or "").strip()
        and (portfolio.broker_api_key or "").strip()
    )
    strict_paper = bool(getattr(settings, "STRICT_PAPER_TRADING_ONLY", True))

    checks = [
        {
            "key": "angel_totp",
            "label": "Angel One TOTP & Live Stream",
            "ok": smartapi_ok,
            "detail": "SmartAPI Connected (Live NSE Feed)" if smartapi_ok else (getattr(market_provider, "_last_error", None) or "Not configured"),
        },
        {
            "key": "nse_lots",
            "label": "NSE Real Lot Size Sync & Feed Latency",
            "ok": spot_price > 0,
            "detail": f"NIFTY Spot ₹{spot_price:,.2f} | {len(SUPPORTED_UNDERLYINGS)} F&O symbols synced ({latency_ms} ms)",
        },
        {
            "key": "broker_creds",
            "label": "Broker Client Code & API Key",
            "ok": broker_creds_ok,
            "detail": f"{portfolio.broker_name} ({portfolio.broker_client_code})" if broker_creds_ok else "Paper Sandbox Only (Configure Angel One in Broker Bridge)",
        },
        {
            "key": "risk_guard",
            "label": "PIN-Locked Risk & Auto-Vault (>₹20k)",
            "ok": True,
            "detail": f"Mode: {getattr(portfolio, 'risk_mode', 'SAFE_GUARD')} | 15:10 IST EOD Square-Off Active",
        },
    ]
    ready_for_live = bool(smartapi_ok and broker_creds_ok and not strict_paper)
    return {
        "is_live_broker_routing": bool(portfolio.is_live_broker_routing),
        "broker_name": portfolio.broker_name,
        "strict_paper_only": strict_paper,
        "ready_for_live": ready_for_live,
        "checks": checks,
        "lot_sizes_sample": lot_sample,
    }


@router.post("/broker/switch-mode")
def switch_broker_execution_mode(
    req: BrokerModeSwitchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Switch between PAPER and LIVE broker routing with Vault PIN + safety checklist verification."""
    from backend.app.config import settings
    from backend.app.models.audit_log import AuditLog
    from backend.app.services.options_engine import OptionsEngine
    from backend.app.utils.crypto import verify_pin

    portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    saved_pin = getattr(portfolio, "vault_pin", "7981") or "7981"
    if not verify_pin(req.pin, saved_pin):
        raise HTTPException(status_code=403, detail="Incorrect Vault Security PIN.")

    if req.is_live_broker_routing:
        if not req.acknowledged_risks:
            raise HTTPException(status_code=400, detail="Please confirm the Live Trading Safety Checklist first.")
        if getattr(settings, "STRICT_PAPER_TRADING_ONLY", True):
            raise HTTPException(
                status_code=400,
                detail="Server safety lock STRICT_PAPER_TRADING_ONLY=True is active. Set it to false on Render when ready for real-money orders.",
            )
        if (portfolio.broker_name or "PAPER").upper() == "PAPER" or not (portfolio.broker_client_code or "").strip():
            raise HTTPException(
                status_code=400,
                detail="Configure Angel One Client Code & API Key in Broker Bridge before enabling Live mode.",
            )

    portfolio.is_live_broker_routing = bool(req.is_live_broker_routing)
    mode_label = "LIVE" if portfolio.is_live_broker_routing else "PAPER"
    db.add(
        AuditLog(
            user_id=current_user.id,
            event_type="BROKER_MODE_SWITCH",
            symbol=portfolio.broker_name,
            decision=mode_label,
            reason=f"Switched execution mode to {mode_label} (PIN verified)",
        )
    )
    db.commit()
    return {
        "success": True,
        "is_live_broker_routing": portfolio.is_live_broker_routing,
        "message": f"Execution mode switched to {mode_label}.",
    }


def _resolve_platform_bot_token(db: Session, user_id: int) -> str:
    """Resolve the shared @UltronTrading_bot token from env or owner portfolio."""
    from backend.app.config import settings
    from backend.app.utils.crypto import decrypt_secret

    tok = (getattr(settings, "TELEGRAM_BOT_TOKEN", None) or "").strip()
    if tok:
        return tok
    opt = (
        db.query(OptionsPortfolio)
        .filter(OptionsPortfolio.telegram_bot_token != "", OptionsPortfolio.telegram_bot_token.isnot(None))
        .order_by((OptionsPortfolio.user_id == user_id).desc(), OptionsPortfolio.id.asc())
        .first()
    )
    if opt and opt.telegram_bot_token:
        return decrypt_secret(opt.telegram_bot_token)
    return ""


@router.get("/telegram/link-info")
def get_telegram_link_info(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return 1-click @UltronTrading_bot deep link for this user's AP-XXXX ID."""
    from backend.app.services.options_engine import OptionsEngine

    portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    chat_id = (getattr(portfolio, "telegram_chat_id", None) or "").strip()
    pub_id = current_user.public_user_id
    return {
        "bot_username": "UltronTrading_bot",
        "public_user_id": pub_id,
        "deep_link": f"https://t.me/UltronTrading_bot?start={pub_id}",
        "linked": bool(chat_id),
        "masked_chat_id": f"...{chat_id[-4:]}" if len(chat_id) >= 4 else chat_id,
    }


@router.post("/telegram/sync-link")
def sync_telegram_client_link(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Poll Telegram getUpdates for '/start AP-XXXX' and bind that chat_id to this user."""
    import json
    import urllib.request
    from backend.app.services.options_engine import OptionsEngine
    from backend.app.services.whatsapp_service import WhatsAppAlertService
    from backend.app.utils.crypto import encrypt_secret

    bot_token = _resolve_platform_bot_token(db, current_user.id)
    if not bot_token:
        raise HTTPException(status_code=503, detail="Platform Telegram Bot is not configured yet.")

    pub_id = current_user.public_user_id.upper()
    try:
        url = f"https://api.telegram.org/bot{bot_token}/getUpdates?limit=80"
        with urllib.request.urlopen(urllib.request.Request(url), timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Could not reach Telegram API: {e}")

    matched_chat_id = None
    for upd in reversed(data.get("result") or []):
        msg = upd.get("message") or {}
        text = str(msg.get("text") or "").strip().upper()
        if pub_id in text:
            matched_chat_id = str((msg.get("chat") or {}).get("id") or "").strip()
            if matched_chat_id:
                break

    if not matched_chat_id:
        raise HTTPException(
            status_code=404,
            detail=f"No message found yet. Open @UltronTrading_bot and tap Start (or send '{pub_id}'), then click Verify Link.",
        )

    portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    portfolio.telegram_chat_id = matched_chat_id
    if not (portfolio.telegram_bot_token or "").strip():
        portfolio.telegram_bot_token = encrypt_secret(bot_token)
    portfolio.whatsapp_provider = "TELEGRAM_BOT"
    portfolio.whatsapp_alerts_enabled = True
    db.commit()

    WhatsAppAlertService.send_telegram_message(
        bot_token=bot_token,
        chat_id=matched_chat_id,
        message=(
            f"AutoPilot AI Linked!\n"
            f"User ID: {pub_id}\n"
            f"Account: {current_user.email}\n"
            f"You will now receive your own private Trade, Risk & Weekly PDF alerts here."
        ),
    )
    return {
        "success": True,
        "linked": True,
        "public_user_id": pub_id,
        "masked_chat_id": f"...{matched_chat_id[-4:]}",
        "message": f"Telegram linked successfully to {pub_id}!",
    }


@router.get("/backtest")
def run_options_30day_backtest(
    symbol: str = Query("NIFTY", description="Underlying index or F&O stock"),
    days: int = Query(30, ge=7, le=90),
    risk_mode: str = Query("SAFE_GUARD", description="SAFE_GUARD, BALANCED, or AGGRESSIVE"),
    starting_capital: float = Query(20000.0, ge=5000.0, le=500000.0),
    current_user: User = Depends(get_current_user),
):
    """Simulate 30-day F&O strategy performance using real NSE historical candles and Risk Presets."""
    import yfinance as yf
    from backend.app.services.options_engine import INDEX_YAHOO_TICKERS, RISK_PRESETS, BREAKEVEN_LOCK_PCT

    sym = symbol.strip().upper()
    mode = risk_mode.strip().upper()
    preset = RISK_PRESETS.get(mode, RISK_PRESETS["SAFE_GUARD"])
    ticker = INDEX_YAHOO_TICKERS.get(sym, f"{sym}.NS")

    try:
        df = yf.Ticker(ticker).history(period=f"{min(days + 15, 120)}d", interval="1d", auto_adjust=True)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Historical candle fetch failed: {e}")

    if df is None or df.empty or len(df) < 5:
        raise HTTPException(status_code=404, detail=f"Insufficient historical NSE candles for {sym}.")

    rows = df.tail(days + 1)
    equity = float(starting_capital)
    peak_eq = equity
    max_dd = 0.0
    wins = 0
    losses = 0
    gross_win = 0.0
    gross_loss = 0.0
    equity_curve = []
    sample_trades = []

    sl_pct = float(preset["sl_pct"])
    trail_act = float(preset["trailing_activation"])
    trail_give = float(preset["trailing_giveback"])
    cap_pct = float(preset["max_capital_pct"])

    prev_close = None
    prev_move_pct = 0.0
    for idx, row in rows.iterrows():
        o = float(row["Open"])
        h = float(row["High"])
        l = float(row["Low"])
        c = float(row["Close"])
        date_str = idx.strftime("%d-%b") if hasattr(idx, "strftime") else str(idx)[:10]

        if prev_close is None or prev_close <= 0:
            prev_close = c
            prev_move_pct = (c - o) / max(o, 1.0)
            equity_curve.append({"date": date_str, "equity": round(equity, 2)})
            continue

        day_move_pct = (c - o) / max(o, 1.0)
        intraday_range_pct = (h - l) / max(o, 1.0)

        # Predict direction from PRIOR session momentum (no hindsight bias!)
        signal_move = prev_move_pct
        prev_close = c
        prev_move_pct = day_move_pct

        # Skip dead sideways prior days (<0.20% move)
        if abs(signal_move) < 0.0020:
            equity_curve.append({"date": date_str, "equity": round(equity, 2)})
            continue

        opt_type = "CE" if signal_move > 0 else "PE"
        # Favorable vs adverse move during today's session relative to our chosen direction
        if opt_type == "CE":
            favorable_opt_pct = max(0.0, (h - o) / max(o, 1.0) * 16.0)
            adverse_opt_pct = max(0.0, (o - l) / max(o, 1.0) * 16.0)
            close_opt_pct = (c - o) / max(o, 1.0) * 16.0
        else:
            favorable_opt_pct = max(0.0, (o - l) / max(o, 1.0) * 16.0)
            adverse_opt_pct = max(0.0, (h - o) / max(o, 1.0) * 16.0)
            close_opt_pct = (o - c) / max(o, 1.0) * 16.0

        deployed = min(max(equity * cap_pct, min(equity, 3500.0)), equity - 40.0)
        if deployed < 1000.0:
            break

        if adverse_opt_pct >= sl_pct and favorable_opt_pct < BREAKEVEN_LOCK_PCT:
            raw_ret = -sl_pct
            reason = "STOP_LOSS_HIT"
        elif favorable_opt_pct >= trail_act:
            raw_ret = min(0.60, max(0.08, favorable_opt_pct * (1.0 - trail_give)))
            reason = "TRAILING_STOP_HIT"
        elif favorable_opt_pct >= BREAKEVEN_LOCK_PCT and close_opt_pct < 0.01:
            raw_ret = 0.01
            reason = "BREAKEVEN_LOCK"
        else:
            raw_ret = max(-sl_pct, min(0.40, close_opt_pct - 0.02))
            reason = "INTRADAY_SQUARE_OFF"

        net_pnl = round(deployed * raw_ret - 48.0, 2)
        equity = round(equity + net_pnl, 2)
        if equity > peak_eq:
            peak_eq = equity
        dd = ((peak_eq - equity) / peak_eq * 100.0) if peak_eq > 0 else 0.0
        if dd > max_dd:
            max_dd = dd

        if net_pnl >= 0:
            wins += 1
            gross_win += net_pnl
        else:
            losses += 1
            gross_loss += abs(net_pnl)

        equity_curve.append({"date": date_str, "equity": equity})
        sample_trades.append({
            "date": date_str,
            "symbol": f"{sym} {opt_type}",
            "deployed": round(deployed, 2),
            "return_pct": round(raw_ret * 100.0, 1),
            "net_pnl": net_pnl,
            "exit_reason": reason,
        })

    total = wins + losses
    net_total = round(equity - starting_capital, 2)
    return {
        "symbol": sym,
        "days": days,
        "risk_mode": mode,
        "starting_capital": starting_capital,
        "ending_equity": round(equity, 2),
        "net_pnl": net_total,
        "return_pct": round((net_total / starting_capital) * 100.0, 2),
        "total_trades": total,
        "wins": wins,
        "losses": losses,
        "win_rate_pct": round((wins / total) * 100.0, 1) if total > 0 else 0.0,
        "max_drawdown_pct": round(max_dd, 2),
        "profit_factor": round(gross_win / max(gross_loss, 1.0), 2),
        "equity_curve": equity_curve,
        "sample_trades": list(reversed(sample_trades[-10:])),
    }


class RiskModeUpdateRequest(BaseModel):
    risk_mode: str = Field(..., description="SAFE_GUARD, BALANCED, or AGGRESSIVE")
    pin: str = Field(..., min_length=4, max_length=20, description="Vault Security PIN required")


@router.get("/risk-mode")
def get_risk_mode(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from backend.app.services.options_engine import OptionsEngine, RISK_PRESETS
    portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    preset = OptionsEngine._get_risk_preset(portfolio)
    return {
        "risk_mode": preset["mode"],
        "active_preset": preset,
        "presets": list(RISK_PRESETS.values()),
    }


@router.post("/risk-mode")
def update_risk_mode(
    req: RiskModeUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Switch risk protection mode (PIN-locked so regular users cannot accidentally change it)."""
    from backend.app.services.options_engine import OptionsEngine, RISK_PRESETS
    from backend.app.utils.crypto import verify_pin

    mode = req.risk_mode.strip().upper()
    if mode not in RISK_PRESETS:
        raise HTTPException(status_code=400, detail="Invalid risk_mode. Choose SAFE_GUARD, BALANCED, or AGGRESSIVE.")

    portfolio = OptionsEngine.get_or_create_portfolio(db, current_user.id)
    saved_pin = getattr(portfolio, "vault_pin", "7981") or "7981"
    if not verify_pin(req.pin, saved_pin):
        raise HTTPException(status_code=403, detail="Incorrect Security PIN. Risk mode unchanged.")

    portfolio.risk_mode = mode
    db.commit()
    return {
        "success": True,
        "risk_mode": mode,
        "active_preset": RISK_PRESETS[mode],
        "message": f"Risk Protection updated to {RISK_PRESETS[mode]['label']}.",
    }



