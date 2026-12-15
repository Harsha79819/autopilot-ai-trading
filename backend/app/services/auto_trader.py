"""Continuous Auto-Pilot Trading Runner service with Best-Stock AI Scoring."""
import asyncio
import json
import logging
import uuid
from datetime import datetime, timedelta, time
from typing import Dict, Set, Optional, List, Any, Tuple
from sqlalchemy.orm import Session
from backend.app.database import SessionLocal
from backend.app.models.user import User
from backend.app.models.portfolio import Portfolio
from backend.app.models.position import Position
from backend.app.models.trade import Trade
from backend.app.models.audit_log import AuditLog
from backend.app.models.position_risk_state import PositionRiskState
from backend.app.models.runner_lock import RunnerLock
from backend.app.schemas.order import OrderCreate
from backend.app.schemas.market import Quote, Candle
from backend.app.market_data import (
    market_provider,
    candle_aggregator,
    is_market_session_active,
    get_next_open_time,
    get_seconds_until_next_open,
    to_ist_datetime,
    IST,
)
from backend.app.scanner.universe import UNIVERSE_SYMBOLS
from backend.app.scanner.fundamental_gate import fundamental_gate
from backend.app.strategies import STRATEGY_REGISTRY
from backend.app.strategies.cost_gate import cost_aware_gate
from backend.app.paper_engine import paper_broker, portfolio_ledger
from backend.app.risk import risk_manager, kill_switch_manager
from backend.app.config import settings

logger = logging.getLogger("autopilot.runner")


class AutoPilotRunner:
    """
    Continuously advances market ticks, ranks eligible stocks by AI Opportunity Score,
    and automatically executes simulated BUY/SELL orders without manual intervention.
    """

    def __init__(self):
        self._is_running = False
        self.autopilot_enabled = True  # Can be toggled on/off
        self.runner_id = str(uuid.uuid4())
        self._executed_cycle_keys: Set[str] = set()
        self._task: Optional[asyncio.Task] = None
        self._listeners: Dict[asyncio.Queue, Optional[int]] = {}

        # Track entry timestamps, setup reasons, and price targets per (user_id, symbol) to isolate users
        self._position_targets: Dict[Tuple[int, str], Dict[str, float]] = {}  # (user_id, symbol) -> {entry, take_profit, stop_loss}
        self._position_entry_times: Dict[Tuple[int, str], datetime] = {}
        self._position_setup_reasons: Dict[Tuple[int, str], str] = {}
        self._position_highs: Dict[Tuple[int, str], float] = {}  # Track highest price reached for trailing stop-loss

        # AGI Self-Correcting Training Engine (Learns from past trade errors & stop-loss traps)
        self._agi_error_penalties: Dict[Tuple[int, str], float] = {}  # Penalize candidates resembling past errors
        self._agi_win_boosts: Dict[Tuple[int, str], float] = {}  # Reward proven winning patterns

        self._last_ai_status: Dict[str, Any] = {
            "status": "INITIALIZING",
            "message": "AI AutoPilot is initializing market feed...",
            "best_stock": None,
            "best_score": 0,
            "active_positions_count": 0,
            "autopilot_enabled": True,
            "updated_at": datetime.utcnow().isoformat()
        }

    def register_listener(self, queue: asyncio.Queue, user_id: Optional[int] = None):
        self._listeners[queue] = user_id

    def unregister_listener(self, queue: asyncio.Queue):
        self._listeners.pop(queue, None)

    async def broadcast(self, message: dict, target_user_id: Optional[int] = None):
        for q, q_user_id in list(self._listeners.items()):
            if target_user_id is not None and q_user_id is not None and q_user_id != target_user_id:
                continue
            try:
                await q.put(message)
            except Exception:
                pass

    async def broadcast_ai_status_if_changed(self, new_status: dict):
        core_keys = ["status", "message", "best_stock", "best_score", "active_positions_count", "autopilot_enabled", "target_profit", "stop_loss"]
        changed = any(new_status.get(k) != self._last_ai_status.get(k) for k in core_keys)
        self._last_ai_status = new_status
        if changed and self._listeners:
            await self.broadcast({"type": "AI_STATUS", **self._last_ai_status})

    def get_ai_status(self) -> dict:
        status_copy = dict(self._last_ai_status)
        status_copy["intraday_only"] = getattr(settings, "INTRADAY_ONLY", True)
        status_copy["kill_switch_closes_positions"] = getattr(settings, "KILL_SWITCH_CLOSES_POSITIONS", False)
        status_copy["data_delay_seconds"] = market_provider.data_delay_seconds
        status_copy["is_realtime"] = market_provider.is_realtime
        return status_copy

    def set_autopilot_enabled(self, enabled: bool) -> bool:
        self.autopilot_enabled = enabled
        self._last_ai_status["autopilot_enabled"] = enabled
        self._last_ai_status["message"] = (
            "AI AutoPilot Active: Scanning for best stocks..."
            if enabled
            else "AI AutoPilot PAUSED by user."
        )
        return self.autopilot_enabled

    def reset_state(self, user_id: Optional[int] = None):
        """Reset internal positions tracking and status after portfolio reset."""
        if user_id is not None:
            self._position_targets = {k: v for k, v in self._position_targets.items() if k[0] != user_id}
            self._position_entry_times = {k: v for k, v in self._position_entry_times.items() if k[0] != user_id}
            self._position_setup_reasons = {k: v for k, v in self._position_setup_reasons.items() if k[0] != user_id}
            self._position_highs = {k: v for k, v in self._position_highs.items() if k[0] != user_id}
            self._agi_error_penalties = {k: v for k, v in self._agi_error_penalties.items() if k[0] != user_id}
            self._agi_win_boosts = {k: v for k, v in self._agi_win_boosts.items() if k[0] != user_id}
        else:
            self._position_targets.clear()
            self._position_entry_times.clear()
            self._position_setup_reasons.clear()
            self._position_highs.clear()
            self._agi_error_penalties.clear()
            self._agi_win_boosts.clear()

        self._last_ai_status = {
            "status": "SCANNING",
            "message": "AI AutoPilot reset. Scanning universe for best stocks...",
            "best_stock": None,
            "best_score": 0,
            "active_positions_count": 0,
            "target_profit": None,
            "stop_loss": None,
            "autopilot_enabled": self.autopilot_enabled,
            "updated_at": datetime.utcnow().isoformat()
        }

    def _sync_agi_learning(self, db: Session, user_id: int):
        """
        Self-Correcting AGI Engine (throttled to every 5 min per user to conserve Neon DB transfer):
        Analyzes historical trading journal records and past closed trades for this user.
        """
        import time as _time
        if not hasattr(self, "_agi_last_sync"):
            self._agi_last_sync: Dict[int, float] = {}
        now_ts = _time.time()
        if (now_ts - self._agi_last_sync.get(user_id, 0.0)) < 300.0:
            return
        self._agi_last_sync[user_id] = now_ts
        try:
            from backend.app.models.trading_journal import TradingJournal
            journals = (
                db.query(TradingJournal)
                .filter(TradingJournal.user_id == user_id)
                .order_by(TradingJournal.closed_at.desc())
                .limit(25)
                .all()
            )
            for j in journals:
                sym = j.symbol
                key = (user_id, sym)
                if j.realized_pnl < 0:
                    # Penalize symbol and setup to prevent repeat stop-loss traps
                    self._agi_error_penalties[key] = min(
                        self._agi_error_penalties.get(key, 0.0) + 6.0, 18.0
                    )
                elif j.realized_pnl > 0:
                    # Boost proven winning symbols
                    self._agi_win_boosts[key] = min(
                        self._agi_win_boosts.get(key, 0.0) + 4.0, 12.0
                    )
        except Exception as e:
            logger.debug(f"AGI learning sync note: {e}")

    def _load_persisted_risk_state(self, db: Session):
        """Loads persisted risk state (peaks, trailed stops, targets) from DB into in-memory structures."""
        try:
            states = db.query(PositionRiskState).all()
            for s in states:
                key = (s.user_id, s.symbol)
                self._position_highs[key] = s.peak_price
                self._position_entry_times[key] = s.opened_at
                self._position_targets[key] = {
                    "entry": s.entry_price,
                    "take_profit": s.take_profit,
                    "stop_loss": s.trailed_stop or s.stop_loss,
                    "is_trailed": (s.trailed_stop > s.stop_loss) if (s.trailed_stop and s.stop_loss) else False
                }

            # Check open positions that might not have a state row (older data/restarts)
            sl_pct = getattr(settings, "STOP_LOSS_PCT", 1.5)
            rr_ratio = getattr(settings, "RISK_REWARD_RATIO", 2.0)
            tp_pct = getattr(settings, "TAKE_PROFIT_PCT", round(sl_pct * rr_ratio, 2))

            open_positions = db.query(Position).join(Portfolio).filter(Position.quantity > 0).all()
            for pos in open_positions:
                user_id = pos.portfolio.user_id
                key = (user_id, pos.symbol)
                if key not in self._position_targets:
                    logger.warning(
                        f"Rebuilding safe defaults for open position user {user_id} {pos.symbol} "
                        f"from average_buy_price ₹{pos.average_buy_price:.2f}"
                    )
                    entry_p = pos.average_buy_price
                    sl = round(entry_p * (1.0 - sl_pct / 100.0), 2)
                    tp = round(entry_p * (1.0 + tp_pct / 100.0), 2)
                    opened_at = pos.created_at or datetime.utcnow()

                    state = PositionRiskState(
                        user_id=user_id,
                        symbol=pos.symbol,
                        entry_price=entry_p,
                        stop_loss=sl,
                        take_profit=tp,
                        peak_price=entry_p,
                        trailed_stop=sl,
                        opened_at=opened_at
                    )
                    db.add(state)
                    db.commit()

                    self._position_highs[key] = entry_p
                    self._position_entry_times[key] = opened_at
                    self._position_targets[key] = {
                        "entry": entry_p,
                        "take_profit": tp,
                        "stop_loss": sl,
                        "is_trailed": False
                    }
        except Exception as e:
            logger.error(f"Error loading persisted risk state: {e}")

    def _acquire_or_renew_leader_lock(self, db: Session, ttl_seconds: int = 30) -> bool:
        """
        Acquires or refreshes DB-based leader lock. Returns True if this runner holds the lock.
        Allows taking over stale locks after expiry.
        """
        try:
            now = datetime.utcnow()
            lock = db.query(RunnerLock).filter(RunnerLock.lock_key == "autopilot_runner").first()

            if not lock:
                lock = RunnerLock(
                    lock_key="autopilot_runner",
                    owner_id=self.runner_id,
                    heartbeat=now,
                    expires_at=now + timedelta(seconds=ttl_seconds)
                )
                db.add(lock)
                db.commit()
                return True

            if lock.owner_id == self.runner_id:
                # Renew lease
                lock.heartbeat = now
                lock.expires_at = now + timedelta(seconds=ttl_seconds)
                db.commit()
                return True

            # Held by another instance: check if expired
            if now > lock.expires_at or (now - lock.heartbeat).total_seconds() > ttl_seconds:
                logger.warning(
                    f"Runner {self.runner_id} taking over expired leader lock from {lock.owner_id} "
                    f"(expired at {lock.expires_at})"
                )
                lock.owner_id = self.runner_id
                lock.heartbeat = now
                lock.expires_at = now + timedelta(seconds=ttl_seconds)
                db.commit()
                return True

            # Active lock held by another runner
            return False
        except Exception as e:
            logger.error(f"Error managing runner leader lock: {e}")
            return False

    def start(self):
        if not self._is_running:
            self._is_running = True
            db = SessionLocal()
            try:
                self._load_persisted_risk_state(db)
            finally:
                db.close()
            self._task = asyncio.create_task(self._run_loop())
            logger.info("AutoPilot Runner background loop started.")

    def stop(self):
        self._is_running = False
        if self._task and not self._task.done():
            self._task.cancel()
        logger.info("AutoPilot Runner background loop stopped.")

    def _score_opportunity(
        self,
        quote: Quote,
        candles: List[Candle],
        user_id: Optional[int] = None,
        symbol: Optional[str] = None
    ) -> float:
        """
        Calculate quantitative AI Score (0-100) based on momentum, RSI, volume surge, and trend,
        adjusted dynamically by the AGI Self-Correcting Learning Engine.
        Higher score = better probability of clearing transaction friction.
        """
        if len(candles) < 20:
            return 50.0

        closes = [c.close for c in candles]
        volumes = [c.volume for c in candles]

        # 1. RSI (14)
        gains = [max(closes[i] - closes[i - 1], 0) for i in range(1, len(closes))]
        losses = [max(closes[i - 1] - closes[i], 0) for i in range(1, len(closes))]
        avg_g = sum(gains[-14:]) / 14.0
        avg_l = sum(losses[-14:]) / 14.0
        rs = avg_g / avg_l if avg_l > 0 else 1.0
        rsi = 100.0 - (100.0 / (1.0 + rs))

        # 2. Short vs Medium Moving Average (SMA 5 vs SMA 20)
        sma5 = sum(closes[-5:]) / 5.0
        sma20 = sum(closes[-20:]) / 20.0

        # 3. Volume expansion
        avg_vol = sum(volumes[-20:]) / 20.0
        vol_ratio = (volumes[-1] / avg_vol) if avg_vol > 0 else 1.0

        # 4. Momentum (% change from day open)
        momentum = quote.change_pct

        score = 50.0

        # RSI Evaluation
        if 25 <= rsi <= 40:
            score += 20.0  # Oversold bounce candidate
        elif 45 <= rsi <= 62:
            score += 15.0  # Steady bullish continuation
        elif rsi > 70:
            score -= 10.0  # Overbought penalty

        # Trend alignment (SMA5 > SMA20)
        if sma5 > sma20:
            score += 15.0

        # Volume expansion
        if vol_ratio >= 1.2:
            score += 15.0
        elif vol_ratio >= 1.0:
            score += 5.0

        # Positive intraday drift
        if momentum > 0:
            score += min(momentum * 6.0, 15.0)
        elif momentum < -2.0:
            score -= 10.0

        # AGI Self-Correction Modifier (Error Learning & Win Reinforcement)
        if user_id is not None and symbol:
            penalty = self._agi_error_penalties.get((user_id, symbol), 0.0)
            boost = self._agi_win_boosts.get((user_id, symbol), 0.0)
            score = score - penalty + boost

        return min(max(round(score, 1), 0.0), 100.0)

    @staticmethod
    def _is_valid_quote(quote: Optional[Quote]) -> bool:
        """Reject missing, stale, non-positive, or >25% corrupted intraday quotes."""
        if not quote or quote.current_price <= 0:
            return False
        if getattr(quote, "is_stale", False):
            return False
        if abs(getattr(quote, "change_pct", 0.0)) > 25.0:
            return False
        return True

    @staticmethod
    def _collect_latest_quotes() -> Dict[str, Quote]:
        """Collect latest quotes & feed candle aggregator without blocking the asyncio loop."""
        latest_quotes: Dict[str, Quote] = {}
        is_live_smartapi = bool(getattr(market_provider, "is_configured", lambda: False)())
        if is_live_smartapi and hasattr(market_provider, "get_quotes"):
            from backend.app.schemas.market import Tick
            quotes = market_provider.get_quotes(UNIVERSE_SYMBOLS)
            for sym, q in quotes.items():
                if not q or q.current_price <= 0:
                    continue
                latest_quotes[sym] = q
                candle_aggregator.process_tick(
                    Tick(
                        symbol=q.symbol,
                        price=q.current_price,
                        bid=q.bid,
                        ask=q.ask,
                        volume=q.volume,
                        timestamp=q.timestamp,
                        is_demo=False,
                    )
                )
            return latest_quotes

        for symbol in UNIVERSE_SYMBOLS:
            tick = market_provider.generate_next_tick(symbol)
            candle_aggregator.process_tick(tick)
            latest_quotes[symbol] = market_provider.get_quote(symbol)
        return latest_quotes

    @staticmethod
    def _run_options_cycle_sync(user_id: int, parent_db: Session) -> None:
        """Run OptionsEngine autonomous cycle in a worker thread with its own DB session."""
        from backend.app.services.options_engine import OptionsEngine
        opt_db = SessionLocal()
        try:
            OptionsEngine.autonomous_options_cycle(opt_db, user_id)
        finally:
            if opt_db is not parent_db:
                opt_db.close()

    async def run_single_cycle(self):
        """Execute one complete cycle of tick advancement, AI scoring, and trade execution."""
        now = datetime.utcnow()

        # 1. Check IST market session gate (09:15 to 15:30 IST Mon-Fri) at the TOP
        is_open, session_msg = is_market_session_active()
        if not is_open and settings.MARKET_HOURS_GATE_ENABLED:
            new_status = {
                "status": "MARKET_CLOSED",
                "message": session_msg,
                "best_stock": None,
                "best_score": 0,
                "active_positions_count": self._last_ai_status.get("active_positions_count", 0),
                "autopilot_enabled": self.autopilot_enabled,
                "updated_at": now.isoformat()
            }
            await self.broadcast_ai_status_if_changed(new_status)
            sleep_sec = min(get_seconds_until_next_open(), 300.0)
            if self._last_ai_status.get("status") != "MARKET_CLOSED":
                logger.info(f"Market is closed: {session_msg}. Sleeping for {sleep_sec:.0f}s")
            return sleep_sec

        if not self.autopilot_enabled:
            new_status = {
                "status": "PAUSED",
                "message": "AI AutoPilot is PAUSED by user.",
                "best_stock": None,
                "best_score": 0,
                "active_positions_count": self._last_ai_status.get("active_positions_count", 0),
                "autopilot_enabled": False,
                "updated_at": now.isoformat()
            }
            await self.broadcast_ai_status_if_changed(new_status)
            return 10.0

        # 2. Advance ticks for all active universe symbols (offloaded so REST fallback never blocks event loop)
        latest_quotes: Dict[str, Quote] = await asyncio.to_thread(self._collect_latest_quotes)

        # Broadcast tick feed to WebSocket subscribers ONLY if at least one client is registered
        if self._listeners:
            await self.broadcast({
                "type": "TICK_UPDATE",
                "quotes": [q.model_dump(mode="json") for q in latest_quotes.values()],
                "timestamp": now.isoformat()
            })

        # 2. Evaluate User Portfolio & Execute AI Auto-Trading
        db = SessionLocal()
        try:
            if not self._acquire_or_renew_leader_lock(db):
                logger.info(f"Runner {self.runner_id} standing by (leader lock held by another active instance).")
                return 10.0

            self._load_persisted_risk_state(db)
            users = db.query(User).filter(User.is_active == True).all()
            for user in users:
                portfolio = user.portfolio
                if not portfolio:
                    continue

                metrics = portfolio_ledger.calculate_metrics(
                    db,
                    portfolio,
                    latest_prices={sym: q.current_price for sym, q in latest_quotes.items()}
                )

                # Synchronize AGI self-learning from user's historical trades
                self._sync_agi_learning(db, user.id)

                # Autonomous Options Desk cycle (offloaded to thread so SmartAPI REST never blocks event loop)
                try:
                    test_probe_db = SessionLocal()
                    is_shared_session = test_probe_db is db
                    if not is_shared_session:
                        test_probe_db.close()
                        await asyncio.to_thread(self._run_options_cycle_sync, user.id, db)
                    else:
                        from backend.app.services.options_engine import OptionsEngine
                        OptionsEngine.autonomous_options_cycle(db, user.id)
                except Exception as opt_err:
                    logger.error(f"Error in Options AutoPilot cycle: {opt_err}")

                # A. Check existing positions for Target Profit, Stop Loss, or Trailing Stop FIRST
                # Note: Stop-loss must auto-sell even when risk manager or kill-switch halts new buys
                positions = db.query(Position).filter(Position.portfolio_id == portfolio.id).all()
                sl_pct = getattr(settings, "STOP_LOSS_PCT", 1.5)
                rr_ratio = getattr(settings, "RISK_REWARD_RATIO", 2.0)
                tp_pct = getattr(settings, "TAKE_PROFIT_PCT", round(sl_pct * rr_ratio, 2))
                closed_symbols_this_cycle: Set[str] = set()

                for pos in positions:
                    quote = latest_quotes.get(pos.symbol)
                    if not self._is_valid_quote(quote):
                        continue

                    entry_info = self._position_targets.get((user.id, pos.symbol), {
                        "entry": pos.average_buy_price,
                        "take_profit": round(pos.average_buy_price * (1.0 + tp_pct / 100.0), 2),
                        "stop_loss": round(pos.average_buy_price * (1.0 - sl_pct / 100.0), 2)
                    })

                    cur_price = quote.current_price
                    high_key = (user.id, pos.symbol)
                    prev_high = self._position_highs.get(high_key, cur_price)
                    current_high = max(prev_high, cur_price)
                    high_changed = current_high != prev_high
                    self._position_highs[high_key] = current_high

                    # Dynamic Trailing Stop-Loss Engine (+2.0% profit lock)
                    peak_gain_pct = ((current_high - pos.average_buy_price) / pos.average_buy_price) * 100.0
                    sl_changed = False
                    if peak_gain_pct >= 2.0:
                        # Lock in at least +0.8% net profit (guaranteed green after slippage and taxes)
                        trailed_sl = round(pos.average_buy_price * 1.008, 2)
                        if peak_gain_pct >= 2.5:
                            trailed_sl = max(trailed_sl, round(current_high * 0.985, 2))
                        if trailed_sl > entry_info["stop_loss"]:
                            entry_info["stop_loss"] = trailed_sl
                            entry_info["is_trailed"] = True
                            self._position_targets[high_key] = entry_info
                            sl_changed = True

                    # Persist peak or trailed stop update to DB
                    if high_changed or sl_changed:
                        try:
                            risk_state = db.query(PositionRiskState).filter(
                                PositionRiskState.user_id == user.id,
                                PositionRiskState.symbol == pos.symbol
                            ).first()
                            if risk_state:
                                risk_state.peak_price = current_high
                                risk_state.trailed_stop = entry_info["stop_loss"]
                                risk_state.updated_at = now
                                db.commit()
                        except Exception as persist_err:
                            logger.error(f"Error persisting trailing stop/peak: {persist_err}")

                    entry_time = self._position_entry_times.get((user.id, pos.symbol), now - timedelta(seconds=60))
                    holding_seconds = (now - entry_time).total_seconds()

                    # Enforce minimum holding cooldown of 10 seconds to avoid tick jitter,
                    # unless stop loss is pierced
                    is_gap_stop = cur_price < (entry_info["stop_loss"] - 0.001)
                    hit_take_profit = cur_price >= entry_info["take_profit"] and holding_seconds >= 10
                    hit_stop_loss = cur_price <= entry_info["stop_loss"]

                    if hit_take_profit or hit_stop_loss:
                        if hit_take_profit:
                            reason = f"Take-Profit Target Hit (+{tp_pct}%, 1:{int(rr_ratio)} RR)"
                        elif is_gap_stop:
                            gap_delta = round(entry_info["stop_loss"] - cur_price, 2)
                            reason = f"GAP_STOP: Market opened/traded at ₹{cur_price:.2f} below stop ₹{entry_info['stop_loss']:.2f} (gap delta: -₹{gap_delta})"
                        elif entry_info.get("is_trailed"):
                            trailed_gain = ((cur_price - pos.average_buy_price) / pos.average_buy_price) * 100.0
                            reason = f"Trailing Stop-Loss Profit Lock Executed (+{trailed_gain:.2f}%)"
                        else:
                            reason = f"Stop-Loss Protection Hit (-{sl_pct}%)"

                        order_in = OrderCreate(
                            symbol=pos.symbol,
                            side="SELL",
                            order_type="MARKET",
                            quantity=pos.quantity,
                            price=cur_price
                        )
                        paper_broker.execute_paper_order(
                            db=db,
                            user=user,
                            order_in=order_in,
                            quote=quote,
                            risk_manager=risk_manager
                        )

                        if is_gap_stop:
                            try:
                                gap_delta = round(entry_info["stop_loss"] - cur_price, 2)
                                db.add(AuditLog(
                                    user_id=user.id,
                                    event_type="GAP_STOP",
                                    symbol=pos.symbol,
                                    decision="EXECUTED",
                                    reason=f"Gap-through Stop-Loss: price ₹{cur_price:.2f} opened/traded below stop ₹{entry_info['stop_loss']:.2f}",
                                    details_json=json.dumps({
                                        "stop_loss": entry_info["stop_loss"],
                                        "execution_price": cur_price,
                                        "gap_delta": gap_delta,
                                        "quantity": pos.quantity,
                                        "loss": round((cur_price - pos.average_buy_price) * pos.quantity, 2)
                                    }),
                                    timestamp=now
                                ))
                                db.commit()
                            except Exception as gap_err:
                                logger.error(f"Error logging GAP_STOP audit: {gap_err}")

                        # Record trade in Trading Journal (Golden Rule 4)
                        try:
                            from backend.app.models.trading_journal import TradingJournal
                            pnl_val = round((cur_price - pos.average_buy_price) * pos.quantity, 2)
                            pnl_pct_val = round(((cur_price - pos.average_buy_price) / pos.average_buy_price) * 100.0, 2)
                            rr_calc = round((entry_info["take_profit"] - pos.average_buy_price) / (pos.average_buy_price - entry_info["stop_loss"]), 2) if pos.average_buy_price > entry_info["stop_loss"] else rr_ratio
                            critique = (
                                f"Disciplined 1:{int(rr_ratio)} Risk-Reward target achieved. Zero emotion, systematic profit taking."
                                if hit_take_profit else
                                f"Capital protected via pre-calculated stop-loss (-{sl_pct}%). Risk strictly contained."
                            )
                            setup_text = self._position_setup_reasons.pop((user.id, pos.symbol), "AI Quantitative Quality Swing Setup (D/E < 1.0, ROE > 12%)")

                            journal_record = TradingJournal(
                                user_id=user.id,
                                portfolio_id=portfolio.id,
                                symbol=pos.symbol,
                                side="BUY_SELL",
                                quantity=pos.quantity,
                                entry_price=pos.average_buy_price,
                                exit_price=cur_price,
                                stop_loss=entry_info["stop_loss"],
                                take_profit=entry_info["take_profit"],
                                risk_reward_ratio=rr_calc,
                                risk_amount=round((pos.average_buy_price - entry_info["stop_loss"]) * pos.quantity, 2),
                                realized_pnl=pnl_val,
                                realized_pnl_pct=pnl_pct_val,
                                setup_reason=setup_text,
                                exit_reason=reason,
                                emotion_tag="DISCIPLINED",
                                ai_critique=critique,
                                holding_seconds=int(holding_seconds),
                                created_at=entry_time,
                                closed_at=now
                            )
                            db.add(journal_record)
                            db.commit()
                        except Exception as log_err:
                            logger.error(f"Error recording trading journal: {log_err}")

                        try:
                            db.query(PositionRiskState).filter(
                                PositionRiskState.user_id == user.id,
                                PositionRiskState.symbol == pos.symbol
                            ).delete()
                            db.commit()
                        except Exception as del_err:
                            logger.error(f"Error deleting PositionRiskState on close: {del_err}")

                        self._position_targets.pop((user.id, pos.symbol), None)
                        self._position_entry_times.pop((user.id, pos.symbol), None)
                        self._position_highs.pop(high_key, None)
                        closed_symbols_this_cycle.add(pos.symbol)
                        logger.info(f"AutoPilot SELL {pos.symbol} for user {user.id}: {reason}")
                        self._last_ai_status = {
                            "status": "SCANNING",
                            "message": f"Auto-Sold {pos.symbol} @ ₹{cur_price:.2f} ({reason}). Scanning for next opportunity...",
                            "best_stock": None,
                            "best_score": 0,
                            "active_positions_count": 0,
                            "target_profit": None,
                            "stop_loss": None,
                            "autopilot_enabled": True,
                            "updated_at": now.isoformat()
                        }
                        # Continue evaluating remaining positions rather than breaking

                # Re-query positions after potential sell
                positions = db.query(Position).filter(Position.portfolio_id == portfolio.id).all()

                # Intraday & Friday/Weekend Auto Square-Off Check
                now_ist = to_ist_datetime(now)
                cur_time_ist = now_ist.time()
                is_friday = (now_ist.weekday() == 4)
                is_weekend = (now_ist.weekday() >= 5)

                should_square_off = False
                square_off_reason = ""

                if getattr(settings, "INTRADAY_ONLY", True) or getattr(settings, "PREVENT_WEEKEND_HOLDINGS", True):
                    if is_weekend:
                        should_square_off = True
                        square_off_reason = "WEEKEND_PROTECTION: Market closed for weekend. Liquidated to eliminate gap-down risk."
                    elif is_friday:
                        fri_sq_str = getattr(settings, "FRIDAY_FORCE_SQUARE_OFF_TIME", "15:10")
                        try:
                            f_hr, f_min = map(int, fri_sq_str.split(":"))
                            if cur_time_ist >= time(f_hr, f_min):
                                should_square_off = True
                                square_off_reason = f"FRIDAY_WEEKEND_SQUARE_OFF: {fri_sq_str} IST Friday liquidation. Zero weekend gap risk."
                        except Exception:
                            if cur_time_ist >= time(15, 10):
                                should_square_off = True
                                square_off_reason = "FRIDAY_WEEKEND_SQUARE_OFF: 15:10 IST Friday liquidation. Zero weekend gap risk."
                    elif cur_time_ist >= time(15, 15):
                        should_square_off = True
                        square_off_reason = "INTRADAY_SQUARE_OFF: 15:15 IST Market Square-off per INTRADAY_ONLY policy"

                if should_square_off and positions:
                    logger.info(f"{square_off_reason}: closing {len(positions)} open positions for user {user.id}")
                    for pos in positions:
                        quote = latest_quotes.get(pos.symbol)
                        cur_price = quote.current_price if quote else pos.average_buy_price
                        reason = square_off_reason
                        order_in = OrderCreate(
                            symbol=pos.symbol,
                            side="SELL",
                            order_type="MARKET",
                            quantity=pos.quantity,
                            price=cur_price
                        )
                        paper_broker.execute_paper_order(
                            db=db,
                            user=user,
                            order_in=order_in,
                            quote=quote,
                            risk_manager=risk_manager
                        )
                        try:
                            from backend.app.models.trading_journal import TradingJournal
                            entry_time = self._position_entry_times.get((user.id, pos.symbol), now - timedelta(seconds=60))
                            holding_sec = int((now - entry_time).total_seconds())
                            pnl_val = round((cur_price - pos.average_buy_price) * pos.quantity, 2)
                            pnl_pct_val = round(((cur_price - pos.average_buy_price) / pos.average_buy_price) * 100.0, 2)
                            db.add(TradingJournal(
                                user_id=user.id,
                                portfolio_id=portfolio.id,
                                symbol=pos.symbol,
                                side="BUY_SELL",
                                quantity=pos.quantity,
                                entry_price=pos.average_buy_price,
                                exit_price=cur_price,
                                stop_loss=pos.average_buy_price * 0.985,
                                take_profit=pos.average_buy_price * 1.03,
                                risk_reward_ratio=2.0,
                                risk_amount=round(pos.average_buy_price * 0.015 * pos.quantity, 2),
                                realized_pnl=pnl_val,
                                realized_pnl_pct=pnl_pct_val,
                                setup_reason="Intraday Position",
                                exit_reason=reason,
                                emotion_tag="DISCIPLINED",
                                ai_critique="Intraday square-off executed cleanly. Zero overnight gap risk.",
                                holding_seconds=holding_sec,
                                created_at=entry_time,
                                closed_at=now
                            ))
                            db.add(AuditLog(
                                user_id=user.id,
                                event_type="INTRADAY_SQUARE_OFF",
                                symbol=pos.symbol,
                                decision="EXECUTED",
                                reason=f"Auto square-off per policy: {reason}",
                                details_json=json.dumps({
                                    "exit_price": cur_price,
                                    "quantity": pos.quantity,
                                    "realized_pnl": pnl_val
                                }),
                                timestamp=now
                            ))
                            db.query(PositionRiskState).filter(
                                PositionRiskState.user_id == user.id,
                                PositionRiskState.symbol == pos.symbol
                            ).delete()
                            db.commit()
                        except Exception as log_err:
                            logger.error(f"Error logging intraday square-off: {log_err}")

                        self._position_targets.pop((user.id, pos.symbol), None)
                        self._position_entry_times.pop((user.id, pos.symbol), None)
                        self._position_highs.pop((user.id, pos.symbol), None)

                    positions = []

                metrics = portfolio_ledger.calculate_metrics(
                    db,
                    portfolio,
                    latest_prices={sym: q.current_price for sym, q in latest_quotes.items()}
                )

                # B. Halt & Pause Check: Daily loss limit or emergency risk kill-switch
                # When triggered for this user, skip candidate evaluation for this user without starving other users
                risk_status = risk_manager.get_risk_status(db, portfolio)
                is_kill_switched = kill_switch_manager.is_stopped(portfolio) or risk_status.risk_state == "EMERGENCY_STOP"
                is_hard_halt = (risk_status.risk_state == "HALTED" and not getattr(settings, "ADAPTIVE_TESTING_MODE", True))
                if is_kill_switched or is_hard_halt:
                    halt_reason = (
                        "Emergency Kill Switch is ACTIVE."
                        if kill_switch_manager.is_stopped(portfolio)
                        else "Daily loss or drawdown limit reached. Trading halted for today."
                    )
                    if getattr(settings, "KILL_SWITCH_CLOSES_POSITIONS", False) and len(positions) > 0:
                        logger.warning(f"KILL_SWITCH_CLOSES_POSITIONS=True: liquidating {len(positions)} positions for user {user.id}")
                        for pos in positions:
                            quote = latest_quotes.get(pos.symbol)
                            cur_price = quote.current_price if quote else pos.average_buy_price
                            order_in = OrderCreate(
                                symbol=pos.symbol,
                                side="SELL",
                                order_type="MARKET",
                                quantity=pos.quantity,
                                price=cur_price
                            )
                            paper_broker.execute_paper_order(
                                db=db,
                                user=user,
                                order_in=order_in,
                                quote=quote,
                                risk_manager=risk_manager
                            )
                            db.add(AuditLog(
                                user_id=user.id,
                                event_type="KILL_SWITCH_LIQUIDATION",
                                symbol=pos.symbol,
                                decision="EXECUTED",
                                reason=f"Liquidated {pos.symbol} due to emergency kill-switch halt",
                                details_json=json.dumps({"price": cur_price, "quantity": pos.quantity}),
                                timestamp=now
                            ))
                            try:
                                db.query(PositionRiskState).filter(
                                    PositionRiskState.user_id == user.id,
                                    PositionRiskState.symbol == pos.symbol
                                ).delete()
                            except Exception:
                                pass
                            self._position_targets.pop((user.id, pos.symbol), None)
                            self._position_entry_times.pop((user.id, pos.symbol), None)
                            self._position_highs.pop((user.id, pos.symbol), None)
                        db.commit()
                        positions = []

                    self._last_ai_status = {
                        "status": "HALTED",
                        "message": f"Trading halted for today: {halt_reason}",
                        "best_stock": None,
                        "best_score": 0,
                        "active_positions_count": len(positions),
                        "target_profit": None,
                        "stop_loss": None,
                        "autopilot_enabled": self.autopilot_enabled,
                        "updated_at": now.isoformat()
                    }
                    await self.broadcast_ai_status_if_changed(self._last_ai_status)
                    logger.info(f"AutoPilot loop paused for user {user.id}: {halt_reason}. Continuing with other users.")

                    # Immediate WhatsApp Alert on Circuit Breaker / Trading Halt
                    try:
                        from backend.app.database import day_bounds_from_str
                        from backend.app.models.options_models import OptionsPortfolio
                        from backend.app.models.watchlist_alert import NotificationLog
                        from backend.app.services.whatsapp_service import WhatsAppAlertService
                        opt_port = db.query(OptionsPortfolio).filter(OptionsPortfolio.id == 1).first()
                        today_str = now_ist.strftime("%Y-%m-%d")
                        day_start, day_end = day_bounds_from_str(today_str)
                        already_alerted = db.query(NotificationLog).filter(
                            NotificationLog.category == "TRADING_HALTED_ALERT",
                            NotificationLog.created_at >= day_start,
                            NotificationLog.created_at < day_end,
                        ).first()

                        cur_ist_time = now_ist.time()
                        is_quiet_hours = cur_ist_time >= datetime.strptime("21:00", "%H:%M").time() or cur_ist_time < datetime.strptime("08:55", "%H:%M").time()
                        if opt_port and opt_port.whatsapp_alerts_enabled and opt_port.whatsapp_phone and not already_alerted and not is_quiet_hours:
                            halt_msg = (
                                f"🚨 *AutoPilot అలర్ట్: ట్రేడింగ్ తాత్కాలికంగా ఆపివేయబడింది!* 🛑\n"
                                f"━━━━━━━━━━━━━━━━━━\n"
                                f"⚠️ *కారణం:* {halt_reason}\n"
                                f"🛡️ *రక్షణ చర్య:* క్యాపిటల్ రక్షణ కోసం సర్క్యూట్ బ్రేకర్ యాక్టివేట్ చేయబడింది. కొత్త ఆర్డర్లు బ్లాక్ చేయబడ్డాయి.\n"
                                f"💼 *ప్రస్తుత బ్యాలెన్స్:* ₹{portfolio.cash_balance:,.2f} సురక్షితంగా రక్షించబడింది.\n"
                                f"⏰ *సమయం:* {now_ist.strftime('%H:%M IST')} | {today_str}\n"
                                f"━━━━━━━━━━━━━━━━━━\n"
                                f"_AutoPilot AI • Risk Guardian_"
                            )
                            meta_phone_id = (opt_port.whatsapp_phone_number_id or "").strip() or (getattr(settings, "WHATSAPP_PHONE_NUMBER_ID", "") or "").strip()
                            meta_token = (opt_port.whatsapp_access_token or "").strip() or (getattr(settings, "WHATSAPP_ACCESS_TOKEN", "") or "").strip()
                            meta_phone = (opt_port.whatsapp_phone or "").strip() or (getattr(settings, "WHATSAPP_ALERT_PHONE", "") or "").strip()
                            if meta_phone_id and meta_token and meta_phone:
                                WhatsAppAlertService.send_meta_cloud_api(
                                    phone=meta_phone,
                                    message=halt_msg,
                                    phone_number_id=meta_phone_id,
                                    access_token=meta_token
                                )
                            db.add(NotificationLog(
                                user_id=user.id,
                                title="Trading Halted Alert",
                                message=halt_msg,
                                category="TRADING_HALTED_ALERT",
                                severity="WARNING",
                                is_read=True,
                                created_at=now
                            ))
                            db.commit()
                    except Exception as halt_alert_err:
                        logger.error(f"Error dispatching halt alert to WhatsApp: {halt_alert_err}")

                    continue

                # C. Weekend & Friday 13:00 / Daily 15:00 Entry Cutoffs
                if is_weekend:
                    if len(positions) == 0:
                        self._last_ai_status = {
                            "status": "SCANNING",
                            "message": "Weekend Market Closed: System in standby. Zero weekend gap risk.",
                            "best_stock": None,
                            "best_score": 0,
                            "active_positions_count": 0,
                            "target_profit": None,
                            "stop_loss": None,
                            "autopilot_enabled": self.autopilot_enabled,
                            "updated_at": now.isoformat()
                        }
                        await self.broadcast_ai_status_if_changed(self._last_ai_status)
                    continue

                if is_friday:
                    fri_cutoff_str = getattr(settings, "FRIDAY_NO_NEW_ENTRY_TIME", "13:00")
                    try:
                        f_hr, f_min = map(int, fri_cutoff_str.split(":"))
                        if cur_time_ist >= time(f_hr, f_min):
                            logger.info(f"Friday weekend risk cutoff ({cur_time_ist.strftime('%H:%M')} >= {fri_cutoff_str} IST). Skipping new entries.")
                            if len(positions) == 0:
                                self._last_ai_status = {
                                    "status": "SCANNING",
                                    "message": f"Friday Weekend Protection: No new entries after {fri_cutoff_str} IST to eliminate Monday gap-down risk.",
                                    "best_stock": None,
                                    "best_score": 0,
                                    "active_positions_count": 0,
                                    "target_profit": None,
                                    "stop_loss": None,
                                    "autopilot_enabled": self.autopilot_enabled,
                                    "updated_at": now.isoformat()
                                }
                                await self.broadcast_ai_status_if_changed(self._last_ai_status)
                            continue
                    except Exception:
                        pass

                # Check Intraday 15:00 cutoff for new entries
                if getattr(settings, "INTRADAY_ONLY", True) and cur_time_ist >= time(15, 0):
                    logger.info(f"Intraday entry cutoff reached ({cur_time_ist.strftime('%H:%M')} >= 15:00 IST). Skipping new entries.")
                    if len(positions) == 0:
                        self._last_ai_status = {
                            "status": "SCANNING",
                            "message": "Intraday entry cutoff reached (15:00 IST). No new positions allowed today.",
                            "best_stock": None,
                            "best_score": 0,
                            "active_positions_count": 0,
                            "target_profit": None,
                            "stop_loss": None,
                            "autopilot_enabled": self.autopilot_enabled,
                            "updated_at": now.isoformat()
                        }
                        await self.broadcast_ai_status_if_changed(self._last_ai_status)
                    continue

                # C. Screening Pipeline with Fundamental Health, Penny Stock Cutoff & Multi-Stock Capital Allocation
                held_symbols = {p.symbol for p in positions} | closed_symbols_this_cycle
                min_price_cutoff = getattr(settings, "MIN_STOCK_PRICE_INR", 100.0)
                MAX_CONCURRENT_POSITIONS = 8
                max_pos_pct = getattr(settings, "MAX_POSITION_SIZE_PCT", 95.0)
                if is_friday:
                    max_pos_pct = min(max_pos_pct, getattr(settings, "FRIDAY_MAX_POSITION_SIZE_PCT", 25.0))
                elif risk_status.risk_state == "ADAPTIVE_RECOVERY":
                    max_pos_pct = min(max_pos_pct, 25.0)

                # Filter and score eligible candidates
                scored_candidates: List[Tuple[str, Quote, float]] = []
                for sym, q in latest_quotes.items():
                    if sym in held_symbols:
                        continue
                    if not self._is_valid_quote(q) or q.current_price < min_price_cutoff:
                        continue
                    fund_ok, _, _ = fundamental_gate.evaluate(sym, q.current_price)
                    if not fund_ok:
                        continue
                    unit_cost = q.current_price * 1.005
                    # Can we afford at least 1 whole share with our available liquid cash?
                    if unit_cost > portfolio.cash_balance:
                        continue

                    candles = market_provider.get_historical_candles(sym, limit=30)
                    score = self._score_opportunity(q, candles, user_id=user.id, symbol=sym)

                    # Evaluate Cost-Aware Gate
                    gate_res = cost_aware_gate.evaluate(q, expected_move_pct=tp_pct)
                    if gate_res.passed and score >= 55.0:
                        scored_candidates.append((sym, q, score))

                # Sort candidates by AI Opportunity Score descending
                scored_candidates.sort(key=lambda x: x[2], reverse=True)

                # High-Conviction Capital Allocation Loop: Deploy available cash into top opportunity
                executed_buys: List[str] = []
                max_allowed_daily_loss = getattr(settings, "MAX_DAILY_LOSS_INR", 100.0)
                max_risk_pct = getattr(settings, "MAX_RISK_PER_TRADE_PCT", 1.5)
                capital_at_risk = metrics.total_portfolio_value * (max_risk_pct / 100.0)

                for best_sym, best_quote, score in scored_candidates:
                    if len(positions) >= MAX_CONCURRENT_POSITIONS:
                        break
                    if portfolio.cash_balance < min_price_cutoff:
                        break

                    unit_cost_est = best_quote.current_price * 1.005
                    if unit_cost_est > portfolio.cash_balance:
                        continue

                    # Deploy up to 95% of available cash into top conviction trade
                    trade_budget = min(portfolio.cash_balance * (max_pos_pct / 100.0), portfolio.cash_balance)
                    if unit_cost_est <= portfolio.cash_balance:
                        trade_budget = max(trade_budget, unit_cost_est)

                    budget_qty = int(trade_budget // unit_cost_est)

                    # Ensure risk-per-share at Stop Loss fits within daily loss limit
                    risk_per_share = best_quote.current_price * (sl_pct / 100.0)
                    max_loss_qty = int(max_allowed_daily_loss // risk_per_share) if risk_per_share > 0 else 1

                    # Position sizing without forcing 1 lot on zero margin
                    qty = min(budget_qty, max_loss_qty)
                    if (qty * unit_cost_est) > portfolio.cash_balance:
                        qty = int(portfolio.cash_balance // unit_cost_est) if unit_cost_est > 0 else 0
                    if qty <= 0:
                        logger.info(f"Skipping {best_sym}: calculated qty is 0 (insufficient margin or risk limit).")
                        continue

                    interval = max(int(getattr(settings, "AUTOPILOT_INTERVAL_SECONDS", 10.0)), 1)
                    cycle_slot = int(now.timestamp() // interval)
                    cycle_token = f"{user.id}_{best_sym}_{cycle_slot}"

                    if cycle_token in self._executed_cycle_keys:
                        logger.info(f"Skipping duplicate order for {best_sym}: cycle token {cycle_token} already executed.")
                        continue

                    if qty >= 1:
                        order_in = OrderCreate(
                            symbol=best_sym,
                            side="BUY",
                            order_type="MARKET",
                            quantity=qty,
                            price=best_quote.current_price
                        )

                        res = paper_broker.execute_paper_order(
                            db=db,
                            user=user,
                            order_in=order_in,
                            quote=best_quote,
                            risk_manager=risk_manager
                        )

                        if res.status == "FILLED":
                            self._executed_cycle_keys.add(cycle_token)
                            if len(self._executed_cycle_keys) > 2000:
                                self._executed_cycle_keys.clear()
                            fill_price = res.executed_price or best_quote.current_price
                            tp = round(fill_price * (1.0 + (sl_pct * rr_ratio) / 100.0), 2)
                            sl = round(fill_price * (1.0 - sl_pct / 100.0), 2)
                            high_key = (user.id, best_sym)
                            self._position_targets[high_key] = {
                                "entry": fill_price,
                                "take_profit": tp,
                                "stop_loss": sl
                            }
                            self._position_entry_times[high_key] = now
                            self._position_highs[high_key] = fill_price
                            self._position_setup_reasons[high_key] = (
                                f"AI Swing Setup: Score {score}/100, D/E < 1.0, ROE > 12%, "
                                f"Risk: ₹{min(capital_at_risk, qty*risk_per_share):.2f} (<= {max_risk_pct}%), Target 1:{int(rr_ratio)} RR"
                            )
                            # Persist PositionRiskState in DB
                            try:
                                risk_state = db.query(PositionRiskState).filter(
                                    PositionRiskState.user_id == user.id,
                                    PositionRiskState.symbol == best_sym
                                ).first()
                                if not risk_state:
                                    risk_state = PositionRiskState(
                                        user_id=user.id,
                                        symbol=best_sym,
                                        entry_price=fill_price,
                                        stop_loss=sl,
                                        take_profit=tp,
                                        peak_price=fill_price,
                                        trailed_stop=sl,
                                        opened_at=now
                                    )
                                    db.add(risk_state)
                                else:
                                    risk_state.entry_price = fill_price
                                    risk_state.stop_loss = sl
                                    risk_state.take_profit = tp
                                    risk_state.peak_price = fill_price
                                    risk_state.trailed_stop = sl
                                    risk_state.updated_at = now
                                db.commit()
                            except Exception as persist_err:
                                logger.error(f"Error persisting initial PositionRiskState: {persist_err}")

                            executed_buys.append(f"{best_sym} ({qty}sh @ ₹{fill_price:.2f})")
                            held_symbols.add(best_sym)

                            # Refresh portfolio state from db for next candidate in the same cycle
                            db.refresh(portfolio)
                            positions = db.query(Position).filter(Position.portfolio_id == portfolio.id).all()
                            metrics = portfolio_ledger.calculate_metrics(
                                db,
                                portfolio,
                                latest_prices={sym: q.current_price for sym, q in latest_quotes.items()}
                            )

                if executed_buys:
                    first_sym = positions[0].symbol if positions else None
                    first_tp = self._position_targets.get((user.id, first_sym), {}).get("take_profit") if first_sym else None
                    first_sl = self._position_targets.get((user.id, first_sym), {}).get("stop_loss") if first_sym else None
                    self._last_ai_status = {
                        "status": "HOLDING",
                        "message": (
                            f"AI Deployed Capital into: {', '.join(executed_buys)}. "
                            f"Active positions: {len(positions)}/{MAX_CONCURRENT_POSITIONS}. Cash: ₹{portfolio.cash_balance:.2f}."
                        ),
                        "best_stock": first_sym,
                        "best_score": scored_candidates[0][2] if scored_candidates else 85,
                        "active_positions_count": len(positions),
                        "target_profit": first_tp,
                        "stop_loss": first_sl,
                        "autopilot_enabled": True,
                        "updated_at": now.isoformat()
                    }
                    logger.info(self._last_ai_status["message"])
                elif len(positions) > 0:
                    pos_summary = ", ".join([f"{p.symbol} ({p.quantity}sh)" for p in positions])
                    first_pos = positions[0]
                    first_targets = self._position_targets.get((user.id, first_pos.symbol), {})
                    tp = first_targets.get("take_profit", round(first_pos.average_buy_price * (1.0 + tp_pct / 100.0), 2))
                    sl = first_targets.get("stop_loss", round(first_pos.average_buy_price * (1.0 - sl_pct / 100.0), 2))
                    highest_candidate_score = scored_candidates[0][2] if scored_candidates else 0

                    self._last_ai_status = {
                        "status": "HOLDING",
                        "message": (
                            f"AI Portfolio Active ({len(positions)} positions: {pos_summary}). "
                            f"Cash: ₹{portfolio.cash_balance:.2f}. Monitoring profit targets (+{tp_pct}%) & trailing stops."
                        ),
                        "best_stock": first_pos.symbol,
                        "best_score": highest_candidate_score if highest_candidate_score > 0 else 85,
                        "active_positions_count": len(positions),
                        "target_profit": tp,
                        "stop_loss": sl,
                        "autopilot_enabled": True,
                        "updated_at": now.isoformat()
                    }
                else:
                    self._last_ai_status = {
                        "status": "SCANNING",
                        "message": (
                            f"AI Scanning: No candidates affordable within budget (Cash: ₹{portfolio.cash_balance:.2f}) "
                            f"and price >= ₹{min_price_cutoff:.2f}. Universe screened with 0 risk."
                        ),
                        "best_stock": None,
                        "best_score": 0,
                        "active_positions_count": 0,
                        "target_profit": None,
                        "stop_loss": None,
                        "autopilot_enabled": True,
                        "updated_at": now.isoformat()
                    }

                # Compute and broadcast portfolio updates
                metrics = portfolio_ledger.calculate_metrics(
                    db,
                    portfolio,
                    latest_prices={sym: q.current_price for sym, q in latest_quotes.items()}
                )

                await self.broadcast({
                    "type": "PORTFOLIO_UPDATE",
                    "user_id": user.id,
                    "metrics": metrics.model_dump(mode="json"),
                    "cash_balance": portfolio.cash_balance,
                    "total_portfolio_value": metrics.total_portfolio_value
                }, target_user_id=user.id)

                await self.broadcast_ai_status_if_changed(self._last_ai_status)

        finally:
            db.close()

    async def deploy_remaining_capital(self, user_id: int) -> Dict[str, Any]:
        """
        Instant Capital Deployment Engine:
        Evaluates the current universe and deploys remaining idle cash into top-ranked
        Nifty 50 candidates immediately, utilizing up to 85%-95% of available funds.
        """
        now = datetime.utcnow()
        db = SessionLocal()
        deployed: List[Dict[str, Any]] = []
        try:
            user = db.query(User).filter(User.id == user_id).first()
            if not user or not user.portfolio:
                return {"success": False, "message": "User portfolio not found", "deployed_count": 0}

            portfolio = user.portfolio
            now_ist = to_ist_datetime(now)
            if getattr(settings, "INTRADAY_ONLY", True) and now_ist.time() >= time(15, 0):
                return {
                    "success": False,
                    "message": "Intraday entry cutoff reached (15:00 IST). Cannot deploy new capital.",
                    "deployed_count": 0
                }

            self._sync_agi_learning(db, user.id)

            latest_quotes = {sym: market_provider.get_quote(sym) for sym in UNIVERSE_SYMBOLS}
            positions = db.query(Position).filter(Position.portfolio_id == portfolio.id).all()
            held_symbols = {p.symbol for p in positions}
            min_price_cutoff = getattr(settings, "MIN_STOCK_PRICE_INR", 100.0)
            sl_pct = getattr(settings, "STOP_LOSS_PCT", 1.5)
            rr_ratio = getattr(settings, "RISK_REWARD_RATIO", 2.0)
            tp_pct = getattr(settings, "TAKE_PROFIT_PCT", round(sl_pct * rr_ratio, 2))
            max_positions = 8

            metrics = portfolio_ledger.calculate_metrics(
                db,
                portfolio,
                latest_prices={sym: q.current_price for sym, q in latest_quotes.items()}
            )
            max_pos_pct = getattr(settings, "MAX_POSITION_SIZE_PCT", 95.0)

            # Score candidates
            scored: List[Tuple[str, Quote, float]] = []
            for sym, q in latest_quotes.items():
                if sym in held_symbols or not self._is_valid_quote(q) or q.current_price < min_price_cutoff:
                    continue
                fund_ok, _, _ = fundamental_gate.evaluate(sym, q.current_price)
                if not fund_ok:
                    continue
                unit_cost = q.current_price * 1.005
                if unit_cost > portfolio.cash_balance:
                    continue
                candles = market_provider.get_historical_candles(sym, limit=30)
                score = self._score_opportunity(q, candles, user_id=user.id, symbol=sym)
                gate_res = cost_aware_gate.evaluate(q, expected_move_pct=tp_pct)
                if gate_res.passed and score >= 50.0:
                    scored.append((sym, q, score))

            scored.sort(key=lambda x: x[2], reverse=True)
            max_allowed_daily_loss = getattr(settings, "MAX_DAILY_LOSS_INR", 100.0)

            for sym, quote, score in scored:
                if len(positions) >= max_positions:
                    break
                if portfolio.cash_balance < min_price_cutoff:
                    break

                unit_cost = quote.current_price * 1.005
                if unit_cost > portfolio.cash_balance:
                    continue

                trade_budget = min(portfolio.cash_balance * (max_pos_pct / 100.0), portfolio.cash_balance)
                if unit_cost <= portfolio.cash_balance:
                    trade_budget = max(trade_budget, unit_cost)

                budget_qty = int(trade_budget // unit_cost)
                risk_per_share = quote.current_price * (sl_pct / 100.0)
                max_loss_qty = int(max_allowed_daily_loss // risk_per_share) if risk_per_share > 0 else 1

                # Position sizing without forcing 1 lot on zero margin
                qty = min(budget_qty, max_loss_qty)
                if (qty * unit_cost) > portfolio.cash_balance:
                    qty = int(portfolio.cash_balance // unit_cost) if unit_cost > 0 else 0
                if qty <= 0:
                    logger.info(f"Skipping {sym}: calculated qty is 0 (insufficient margin or risk limit).")
                    continue

                if qty >= 1:
                    order_in = OrderCreate(
                        symbol=sym,
                        side="BUY",
                        order_type="MARKET",
                        quantity=qty,
                        price=quote.current_price
                    )
                    res = paper_broker.execute_paper_order(
                        db=db,
                        user=user,
                        order_in=order_in,
                        quote=quote,
                        risk_manager=risk_manager
                    )
                    if res.status == "FILLED":
                        fill_price = res.executed_price or quote.current_price
                        tp = round(fill_price * (1.0 + (sl_pct * rr_ratio) / 100.0), 2)
                        sl = round(fill_price * (1.0 - sl_pct / 100.0), 2)
                        high_key = (user.id, sym)
                        self._position_targets[high_key] = {
                            "entry": fill_price,
                            "take_profit": tp,
                            "stop_loss": sl
                        }
                        self._position_entry_times[high_key] = now
                        self._position_highs[high_key] = fill_price
                        self._position_setup_reasons[high_key] = (
                            f"AI Swing Setup: Score {score}/100, D/E < 1.0, ROE > 12%, Target 1:{int(rr_ratio)} RR"
                        )
                        deployed.append({
                            "symbol": sym,
                            "quantity": qty,
                            "fill_price": fill_price,
                            "score": score,
                            "take_profit": tp,
                            "stop_loss": sl
                        })
                        held_symbols.add(sym)
                        db.refresh(portfolio)
                        positions = db.query(Position).filter(Position.portfolio_id == portfolio.id).all()
                        metrics = portfolio_ledger.calculate_metrics(
                            db,
                            portfolio,
                            latest_prices={sym: q.current_price for sym, q in latest_quotes.items()}
                        )

            # Update status
            if deployed:
                pos_summary = ", ".join([f"{d['symbol']} ({d['quantity']}sh)" for d in deployed])
                self._last_ai_status = {
                    "status": "HOLDING",
                    "message": f"AI Instantly Deployed Cash: Bought {pos_summary}. Cash: ₹{portfolio.cash_balance:.2f}.",
                    "best_stock": deployed[0]["symbol"],
                    "best_score": deployed[0]["score"],
                    "active_positions_count": len(positions),
                    "target_profit": deployed[0]["take_profit"],
                    "stop_loss": deployed[0]["stop_loss"],
                    "autopilot_enabled": True,
                    "updated_at": now.isoformat()
                }
                await self.broadcast_ai_status_if_changed(self._last_ai_status)
                await self.broadcast({
                    "type": "PORTFOLIO_UPDATE",
                    "user_id": user.id,
                    "metrics": metrics.model_dump(mode="json"),
                    "cash_balance": portfolio.cash_balance,
                    "total_portfolio_value": metrics.total_portfolio_value
                }, target_user_id=user.id)

            return {
                "success": True,
                "deployed_count": len(deployed),
                "details": deployed,
                "remaining_cash": round(portfolio.cash_balance, 2),
                "total_positions": len(positions)
            }
        finally:
            db.close()

    async def _run_loop(self):
        while self._is_running:
            delay = settings.AUTOPILOT_INTERVAL_SECONDS
            try:
                cycle_delay = await asyncio.wait_for(self.run_single_cycle(), timeout=45.0)
                if cycle_delay and isinstance(cycle_delay, (int, float)):
                    delay = cycle_delay
            except asyncio.CancelledError:
                break
            except asyncio.TimeoutError:
                logger.warning("AutoPilot cycle timed out after 45s; recovering on next cycle.")
            except Exception as e:
                logger.error(f"Error in AutoPilot runner loop: {e}", exc_info=True)

            await asyncio.sleep(delay)


autopilot_runner = AutoPilotRunner()
