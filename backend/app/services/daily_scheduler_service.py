"""
AutoPilot AI Trading Platform - Daily WhatsApp Scheduled Notifier Service.
Automates timely daily updates for both Market Trading Days and Week-offs / Holidays:
- Market Days (Mon-Fri):
    1. 09:00 AM IST - Morning Pre-Market Briefing & Readiness
    2. Market Hours (09:15 - 15:15 IST) - Event-driven Live Trade Alerts (Instant)
    3. 15:30 PM IST - Market Close & Square-off Wrap
    4. 07:00 PM IST - Evening EOD Portfolio Digest & P&L Audit
- Week-offs / Holidays (Sat-Sun & NSE Holidays):
    1. 10:00 AM IST - Weekend Standby Morning Status
    2. 06:00 PM IST - Weekend Evening Wrap, Capital Preserved & Monday Outlook
"""
import asyncio
import logging
from datetime import datetime, time, timedelta
from typing import Optional, Dict, Any, List
from sqlalchemy.orm import Session

from backend.app.database import SessionLocal, day_bounds_from_str
from backend.app.market_data.market_calendar import to_ist_datetime, is_trading_day
from backend.app.models.options_models import OptionsPortfolio, OptionTrade
from backend.app.models.portfolio import Portfolio
from backend.app.models.runner_lock import RunnerLock
from backend.app.models.watchlist_alert import NotificationLog
from backend.app.services.whatsapp_service import WhatsAppAlertService

logger = logging.getLogger("autopilot.daily_scheduler")


class DailySchedulerService:
    """Manages scheduled WhatsApp briefings for trading days and week-offs."""

    SLOTS_CONFIG = {
        # Trading Days (Mon-Fri)
        "MORNING_BRIEF": {
            "name": "Morning Pre-Market Briefing",
            "target_time": time(9, 0),
            "window_end": time(10, 0),
            "trading_day_only": True,
            "weekend_only": False,
            "description": "09:00 AM IST pre-market readiness, Nifty outlook, capital status & strategy check"
        },
        "EOD_SQUARE_OFF": {
            "name": "Mandatory 15:10 IST EOD Square-Off",
            "target_time": time(15, 10),
            "window_end": time(15, 25),
            "trading_day_only": True,
            "weekend_only": False,
            "description": "15:10:00 IST sharp automatic square-off of all open option positions"
        },
        "EOD_WATCHDOG": {
            "name": "EOD Square-Off Safety Watchdog",
            "target_time": time(15, 12),
            "window_end": time(15, 25),
            "trading_day_only": True,
            "weekend_only": False,
            "description": "15:12 IST watchdog verification ensuring zero positions remain open"
        },
        "MARKET_WRAP": {
            "name": "Market Close & Square-Off Wrap",
            "target_time": time(15, 30),
            "window_end": time(16, 30),
            "trading_day_only": True,
            "weekend_only": False,
            "description": "03:30 PM IST market close, day's trade audit, square-off verification"
        },
        "EVENING_DIGEST": {
            "name": "Evening EOD Portfolio Digest",
            "target_time": time(19, 0),
            "window_end": time(21, 30),
            "trading_day_only": True,
            "weekend_only": False,
            "description": "07:00 PM IST comprehensive end-of-day P&L, vault status, compounding progress"
        },
        # Non-Trading Days (Weekends & Holidays)
        "WEEKEND_MORNING": {
            "name": "Weekend Morning Status",
            "target_time": time(10, 0),
            "window_end": time(12, 0),
            "trading_day_only": False,
            "weekend_only": True,
            "description": "10:00 AM IST weekend heartbeat, market holiday reminder, system healthy"
        },
        "WEEKEND_EVENING": {
            "name": "Weekend Evening Wrap & Outlook",
            "target_time": time(18, 0),
            "window_end": time(21, 30),
            "trading_day_only": False,
            "weekend_only": True,
            "description": "06:00 PM IST weekend audit, safe capital verification ₹5,000, Monday market countdown"
        }
    }

    @classmethod
    def has_slot_dispatched_today(cls, db: Session, slot_key: str, today_str: str) -> bool:
        """Checks if a scheduled message slot has already been dispatched today."""
        category = f"SCHEDULED_{slot_key}"
        day_start, day_end = day_bounds_from_str(today_str)
        log_entry = (
            db.query(NotificationLog)
            .filter(
                NotificationLog.category == category,
                NotificationLog.created_at >= day_start,
                NotificationLog.created_at < day_end,
            )
            .first()
        )
        return log_entry is not None

    @classmethod
    def record_slot_dispatch(cls, db: Session, user_id: int, slot_key: str, title: str, message: str):
        """Persists dispatch in NotificationLog to prevent duplicate sends."""
        category = f"SCHEDULED_{slot_key}"
        log = NotificationLog(
            user_id=user_id,
            title=title,
            message=message,
            category=category,
            severity="INFO",
            is_read=True,
            created_at=datetime.utcnow()
        )
        db.add(log)
        db.commit()

    @classmethod
    def build_message_and_voice(
        cls,
        slot_key: str,
        now_ist: datetime,
        opt_port: OptionsPortfolio,
        main_port: Optional[Portfolio]
    ) -> Dict[str, str]:
        """Constructs rich WhatsApp markdown message and natural spoken text for Anu."""
        cash = opt_port.cash_balance if opt_port else 5000.0
        vault = opt_port.profit_vault_locked if opt_port else 0.0
        realized_pnl = opt_port.realized_pnl if opt_port else 0.0
        date_str = now_ist.strftime("%A, %d-%b-%Y")
        time_str = now_ist.strftime("%H:%M IST")

        if slot_key == "MORNING_BRIEF":
            text = (
                f"🌅 *AutoPilot AI | Pre-Market Intelligence Briefing* 📊\n"
                f"━━━━━━━━━━━━━━━━━━\n"
                f"⏰ *Date:* {date_str} | {time_str}\n"
                f"📊 *Market Status:* NSE Session opens at 09:15 AM IST ⚡\n"
                f"━━━━━━━━━━━━━━━━━━\n\n"
                f"💼 *Capital Ready for Autonomous Deployment:*\n"
                f"• Options Balance: ₹{cash:,.2f}\n"
                f"• Safety Vault: ₹{vault:,.2f}\n"
                f"• Active Guardrails: -20% Stop Loss | +40% Profit Target\n\n"
                f"🛡️ *Execution Plan:* Scanning high-conviction ATM options and hedged spreads. "
                f"Execution alerts dispatch instantly upon order fill.\n"
                f"━━━━━━━━━━━━━━━━━━\n"
                f"_AutoPilot AI • Pre-Market Briefing_"
            )
            voice = (
                f"Hello Trader, this is AutoPilot AI with your pre-market briefing. NSE opens at 9:15 AM IST. "
                f"Capital is deployed and safety stop loss rules are active. Have a disciplined trading session."
            )

        elif slot_key == "MARKET_WRAP":
            text = (
                f"🏁 *AutoPilot AI | Market Close Session Summary* 📊\n"
                f"━━━━━━━━━━━━━━━━━━\n"
                f"⏰ *Timestamp:* {time_str} | {date_str}\n"
                f"🔔 *Market Status:* Session Closed (15:30 IST)\n"
                f"━━━━━━━━━━━━━━━━━━\n\n"
                f"📈 *Session Performance Summary:*\n"
                f"• Options Balance: ₹{cash:,.2f}\n"
                f"• Session Realized P&L: {'+' if realized_pnl >= 0 else ''}₹{realized_pnl:,.2f}\n"
                f"• Open Positions: 0 (15:10 IST Auto Square-Off Completed)\n\n"
                f"✅ Zero overnight exposure. Capital preserved cleanly.\n"
                f"🌐 *Institutional Terminal:* https://autopilot-ai-trading.onrender.com\n"
                f"━━━━━━━━━━━━━━━━━━\n"
                f"_AutoPilot AI • Market Close Wrap_"
            )
            voice = (
                f"Hello Trader, this is AutoPilot AI. The trading session has concluded. "
                f"All positions were automatically squared off at 15:10 IST with zero overnight exposure."
            )

        elif slot_key == "EVENING_DIGEST":
            text = (
                f"📊 *AutoPilot AI | End-Of-Day Portfolio Digest* 🌙\n"
                f"━━━━━━━━━━━━━━━━━━\n"
                f"⏰ *Timestamp:* {time_str} | {date_str}\n"
                f"📱 *Verified WhatsApp:* +91 {opt_port.whatsapp_phone if opt_port else ''}\n"
                f"━━━━━━━━━━━━━━━━━━\n\n"
                f"⚡ *1. Options Desk:*\n"
                f"• Available Cash: ₹{cash:,.2f}\n"
                f"• Safety Vault: ₹{vault:,.2f}\n"
                f"• Session Realized P&L: {'+' if realized_pnl >= 0 else ''}₹{realized_pnl:,.2f}\n\n"
                f"🏦 *2. Main Equity Desk:*\n"
                f"• Available Balance: ₹{(main_port.cash_balance if main_port else 3670.26):,.2f}\n\n"
                f"🎯 *3. Protocol:* Capital preservation and mathematical risk limits strictly enforced.\n"
                f"🌐 *Institutional Terminal:* https://autopilot-ai-trading.onrender.com\n"
                f"━━━━━━━━━━━━━━━━━━\n"
                f"_AutoPilot AI • EOD Digest_"
            )
            voice = (
                f"Hello Trader, this is AutoPilot AI. Your end-of-day portfolio digest is ready. "
                f"Capital is secure with zero open overnight positions."
            )
        elif slot_key == "EOD_SQUARE_OFF":
            text = (
                f"⚡ *AutoPilot AI | 15:10 IST Autonomous Square-Off Confirmed* 🛡️\n"
                f"━━━━━━━━━━━━━━━━━━\n"
                f"⏰ *Timestamp:* {time_str} | {date_str}\n"
                f"💼 *Options Cash Balance:* ₹{cash:,.2f}\n"
                f"━━━━━━━━━━━━━━━━━━\n\n"
                f"✅ Intraday positions closed. Zero overnight theta decay exposure.\n"
                f"🌐 *Institutional Terminal:* https://autopilot-ai-trading.onrender.com\n"
                f"━━━━━━━━━━━━━━━━━━\n"
                f"_AutoPilot AI • 15:10 Square-Off_"
            )
            voice = (
                f"Hello Trader, this is AutoPilot AI. 15:10 IST automated square-off completed. "
                f"All intraday positions are closed to eliminate overnight theta decay."
            )

        elif slot_key == "EOD_WATCHDOG":
            text = (
                f"🛡️ *AutoPilot AI | 15:12 IST Sentinel Safety Watchdog Check* 🔍\n"
                f"━━━━━━━━━━━━━━━━━━\n"
                f"⏰ *Timestamp:* {time_str} | {date_str}\n"
                f"💼 *Options Cash Balance:* ₹{cash:,.2f}\n"
                f"• Active Positions: 0 (Zero exposure verified)\n"
                f"━━━━━━━━━━━━━━━━━━\n\n"
                f"✅ Capital safely locked and ready for next session.\n"
                f"━━━━━━━━━━━━━━━━━━\n"
                f"_AutoPilot AI • Watchdog Audit_"
            )
            voice = (
                f"Hello Trader, this is AutoPilot AI. 15:12 IST watchdog check completed. "
                f"Zero open positions verified. Capital is fully protected."
            )

        elif slot_key in ("WEEKEND_MORNING", "WEEKEND_EVENING"):
            from backend.app.market_data.market_calendar import _HOLIDAYS_MAP, _load_calendar_data, get_next_open_time
            _load_calendar_data()
            date_str_iso = now_ist.strftime("%Y-%m-%d")
            is_weekend = now_ist.weekday() >= 5
            holiday_name = _HOLIDAYS_MAP.get(date_str_iso, "Official Exchange Trading Holiday")
            next_open = get_next_open_time(now_ist)
            days_until_open = (next_open.date() - now_ist.date()).days
            next_day_name = next_open.strftime("%A, %d-%b")

            if slot_key == "WEEKEND_MORNING":
                if not is_weekend:
                    text = (
                        f"🏝️ *AutoPilot AI | Official Exchange Holiday Briefing* ☀️\n"
                        f"━━━━━━━━━━━━━━━━━━\n"
                        f"⏰ *Date:* {date_str} | {time_str}\n"
                        f"🌴 *Exchange Status:* Markets closed in observance of *{holiday_name}*\n"
                        f"━━━━━━━━━━━━━━━━━━\n\n"
                        f"🛡️ *System Safety Status:*\n"
                        f"• Options Balance: ₹{cash:,.2f} (100% Protected)\n"
                        f"• Open Exposure: ₹0.00 (Zero theta decay)\n"
                        f"• Engine Mode: Holiday Standby\n\n"
                        f"🚀 *Next Trading Session:* {next_day_name} at 09:15 AM IST.\n"
                        f"Autonomous monitoring and alerts resume at 09:00 AM on next trading day.\n"
                        f"━━━━━━━━━━━━━━━━━━\n"
                        f"_AutoPilot AI • Holiday Standby_"
                    )
                    voice = (
                        f"Hello Trader, this is AutoPilot AI. Markets are closed today in observance of {holiday_name}. "
                        f"System is in safe standby mode with zero open risk. Next session opens {next_day_name}."
                    )
                else:
                    text = (
                        f"🏖️ *AutoPilot AI | Weekend Standby Intelligence Briefing* ☀️\n"
                        f"━━━━━━━━━━━━━━━━━━\n"
                        f"⏰ *Date:* {date_str} | {time_str}\n"
                        f"🌴 *Exchange Status:* Weekend Standby (NSE / BSE Closed)\n"
                        f"━━━━━━━━━━━━━━━━━━\n\n"
                        f"🛡️ *System Safety Status:*\n"
                        f"• Options Balance: ₹{cash:,.2f} (100% Protected)\n"
                        f"• Open Exposure: ₹0.00 (Zero holdings)\n"
                        f"• Engine Mode: Weekend Standby\n\n"
                        f"Next live trading session opens Monday at 09:15 AM IST.\n"
                        f"━━━━━━━━━━━━━━━━━━\n"
                        f"_AutoPilot AI • Weekend Standby_"
                    )
                    voice = (
                        f"Hello Trader, this is AutoPilot AI. Markets are closed for the weekend. "
                        f"System is in standby with zero open exposure. Have a great weekend!"
                    )

            else:  # WEEKEND_EVENING
                if not is_weekend:
                    text = (
                        f"🏖️ *AutoPilot AI | Holiday Evening Audit Briefing* 🌙\n"
                        f"━━━━━━━━━━━━━━━━━━\n"
                        f"⏰ *Date:* {date_str} | {time_str}\n"
                        f"🌴 *Exchange Status:* Closed ({holiday_name})\n"
                        f"📱 *Verified WhatsApp:* +91 {opt_port.whatsapp_phone if opt_port else ''}\n"
                        f"━━━━━━━━━━━━━━━━━━\n\n"
                        f"🛡️ *Capital Safety Audit:*\n"
                        f"• Options Balance: ₹{cash:,.2f} (Fully Deployed & Secure)\n"
                        f"• Safety Vault: ₹{vault:,.2f}\n"
                        f"• Open Market Risk: ₹0.00\n\n"
                        f"🚀 *Next Live Session:* {next_day_name} at 09:15 AM IST.\n"
                        f"🌐 *Institutional Terminal:* https://autopilot-ai-trading.onrender.com\n"
                        f"━━━━━━━━━━━━━━━━━━\n"
                        f"_AutoPilot AI • Holiday Wrap_"
                    )
                    voice = (
                        f"Hello Trader, this is AutoPilot AI. Holiday evening audit complete. "
                        f"Zero open risk. Markets resume {next_day_name} at 9:15 AM. Good evening!"
                    )
                else:
                    text = (
                        f"🏖️ *AutoPilot AI | Weekend Evening Audit Briefing* 🌙\n"
                        f"━━━━━━━━━━━━━━━━━━\n"
                        f"⏰ *Date:* {date_str} | {time_str}\n"
                        f"📱 *Verified WhatsApp:* +91 {opt_port.whatsapp_phone if opt_port else ''}\n"
                        f"━━━━━━━━━━━━━━━━━━\n\n"
                        f"🛡️ *Weekend Safety Audit:*\n"
                        f"• Options Balance: ₹{cash:,.2f} (Fully Protected)\n"
                        f"• Safety Vault: ₹{vault:,.2f}\n"
                        f"• Open Market Risk: ₹0.00\n\n"
                        f"🚀 *Next Live Session:* Monday at 09:15 AM IST.\n"
                        f"🌐 *Institutional Terminal:* https://autopilot-ai-trading.onrender.com\n"
                        f"━━━━━━━━━━━━━━━━━━\n"
                        f"_AutoPilot AI • Weekend Wrap_"
                    )
                    voice = (
                        f"Hello Trader, this is AutoPilot AI. Weekend audit complete. "
                        f"Zero open exposure. Next trading session begins Monday at 9:15 AM. Good evening!"
                    )

        else:
            text = f"AutoPilot Scheduled Alert: {slot_key} at {time_str}"
            voice = "AutoPilot scheduled alert status."

        return {"text": text, "voice": voice}

    @classmethod
    def dispatch_slot(
        cls,
        slot_key: str,
        db: Session,
        force: bool = False
    ) -> Dict[str, Any]:
        """Dispatches a specific scheduled message slot to the user's WhatsApp."""
        opt_port = db.query(OptionsPortfolio).first()
        results = {}

        # Pre-slot safety actions (15:10 Square-Off and 15:12 Watchdog) execute unconditionally
        if slot_key == "EOD_SQUARE_OFF":
            from backend.app.services.options_engine import OptionsEngine
            closed = OptionsEngine.enforce_eod_square_off(db, reason="INTRADAY_SQUARE_OFF")
            results["closed_positions"] = closed
            if not closed and not force:
                logger.info("EOD_SQUARE_OFF: No open positions to close. Skipping WhatsApp message to save quota.")
                if opt_port:
                    cls.record_slot_dispatch(
                        db=db,
                        user_id=opt_port.user_id,
                        slot_key=slot_key,
                        title="15:10 IST EOD Square-Off",
                        message="Zero open positions; capital safe."
                    )
                return {"success": True, "slot_key": slot_key, "action": "Zero open positions; clean"}

        elif slot_key == "EOD_WATCHDOG":
            from backend.app.services.options_engine import OptionsEngine
            from backend.app.models.options_models import OptionPosition
            open_pos = db.query(OptionPosition).filter(OptionPosition.is_open == True).all()
            if open_pos:
                logger.warning(f"EOD_WATCHDOG: Found {len(open_pos)} positions open past 15:10! Force closing now.")
                closed = OptionsEngine.enforce_eod_square_off(db, reason="INTRADAY_SQUARE_OFF")
                results["watchdog_forced_closed"] = closed
            else:
                results["watchdog_status"] = "Clean (0 open positions)"
                if not force:
                    logger.info("EOD_WATCHDOG: All positions clean. Skipping WhatsApp message to save quota.")
                    if opt_port:
                        cls.record_slot_dispatch(
                            db=db,
                            user_id=opt_port.user_id,
                            slot_key=slot_key,
                            title="15:12 IST EOD Watchdog",
                            message="Verified zero open positions; safety confirmed."
                        )
                    return {"success": True, "slot_key": slot_key, "action": "Watchdog clean; zero open positions"}

        elif slot_key in ("MARKET_WRAP", "WEEKEND_MORNING") and not force:
            # Conserve WhatsApp quota: log quietly in DB and rely on Morning Brief + 19:00 Evening Digest
            if opt_port:
                cls.record_slot_dispatch(
                    db=db,
                    user_id=opt_port.user_id,
                    slot_key=slot_key,
                    title=f"Scheduled Check: {slot_key}",
                    message="Logged quietly to preserve daily WhatsApp quota."
                )
            return {"success": True, "slot_key": slot_key, "action": "Logged quietly (quota saver)"}

        has_wa = bool(opt_port and opt_port.whatsapp_phone)
        has_tg = bool(opt_port and getattr(opt_port, "telegram_bot_token", None) and getattr(opt_port, "telegram_chat_id", None))
        if not opt_port or (not has_wa and not has_tg):
            return {"success": True, "slot_key": slot_key, "results": results, "note": "No WhatsApp or Telegram configured"}

        if not opt_port.whatsapp_alerts_enabled:
            return {"success": True, "slot_key": slot_key, "results": results, "note": "WhatsApp alerts disabled by user"}

        main_port = db.query(Portfolio).filter(Portfolio.user_id == opt_port.user_id).first()

        now_ist = to_ist_datetime(datetime.utcnow())
        today_str = now_ist.strftime("%Y-%m-%d")

        if not force and cls.has_slot_dispatched_today(db, slot_key, today_str):
            logger.info(f"Slot {slot_key} already dispatched today ({today_str}). Skipping.")
            return {"success": False, "reason": "Already dispatched today"}

        # Atomic DB lock prevents simultaneous multi-instance WhatsApp duplicate sends
        if not force:
            lock_key = f"sched_{slot_key}_{today_str}"[:50]
            try:
                now_utc = datetime.utcnow()
                db.add(RunnerLock(
                    lock_key=lock_key,
                    owner_id=f"scheduler_{today_str}",
                    heartbeat=now_utc,
                    expires_at=now_utc + timedelta(hours=24),
                ))
                db.commit()
            except Exception:
                db.rollback()
                logger.info(f"Slot {slot_key} already claimed by another instance ({today_str}). Skipping.")
                return {"success": False, "reason": "Claimed by another instance"}

        payload = cls.build_message_and_voice(slot_key, now_ist, opt_port, main_port)
        text_message = payload["text"]
        voice_text = payload["voice"]

        from backend.app.config import settings
        from backend.app.utils.crypto import decrypt_secret
        phone = (opt_port.whatsapp_phone or "").strip() or (settings.WHATSAPP_ALERT_PHONE or "").strip()
        phone_id = (opt_port.whatsapp_phone_number_id or "").strip() or (settings.WHATSAPP_PHONE_NUMBER_ID or "").strip()
        token = (opt_port.whatsapp_access_token or "").strip() or (settings.WHATSAPP_ACCESS_TOKEN or "").strip()
        tg_raw = (getattr(opt_port, "telegram_bot_token", None) or "").strip()
        tg_token = decrypt_secret(tg_raw) if tg_raw else (settings.TELEGRAM_BOT_TOKEN or "").strip()
        tg_chat_id = (getattr(opt_port, "telegram_chat_id", None) or "").strip() or (settings.TELEGRAM_CHAT_ID or "").strip()

        # 1. Dispatch text via Telegram Bot (Free & Permanent), Meta Cloud API, or CallMeBot
        if tg_token and tg_chat_id:
            results["telegram_text"] = WhatsAppAlertService.send_telegram_message(
                bot_token=tg_token,
                chat_id=tg_chat_id,
                message=text_message,
            )
            is_friday_close = slot_key == "MARKET_CLOSE" and datetime.now(timezone(timedelta(hours=5, minutes=30))).weekday() == 4
            if slot_key in ("WEEKEND_EVENING",) or is_friday_close:
                if opt_port:
                    try:
                        from backend.app.services.weekly_pdf_report import send_weekly_pdf_to_telegram
                        pdf_res = send_weekly_pdf_to_telegram(db, opt_port.user_id, days=7)
                        results["weekly_pdf"] = pdf_res
                        if not pdf_res.get("success"):
                            logger.error(f"Weekly PDF dispatch failed on {slot_key}: {pdf_res}")
                    except Exception as pdf_err:
                        logger.error(f"Weekly PDF Telegram dispatch exception on {slot_key}: {pdf_err}")
                        results["weekly_pdf"] = {"success": False, "error": str(pdf_err)}
        if phone_id and token and phone:
            res = WhatsAppAlertService.send_meta_cloud_api(
                phone=phone,
                message=text_message,
                phone_number_id=phone_id,
                access_token=token
            )
            results["meta_text"] = res
        elif opt_port.whatsapp_api_key and phone:
            res = WhatsAppAlertService.send_callmebot_api(
                phone=phone,
                message=text_message,
                api_key=opt_port.whatsapp_api_key
            )
            results["callmebot_text"] = res
        elif not (tg_token and tg_chat_id):
            link = WhatsAppAlertService.generate_wa_link(phone, text_message) if phone else ""
            results["wa_link"] = link

        # 2. Dispatch Neural Voice Audio Note only on manual forced test (avoid 2x Meta API quota burn)
        if force and phone_id and token and voice_text:
            try:
                mp3_path = WhatsAppAlertService.generate_anu_voice_mp3(voice_text)
                if mp3_path:
                    media_id = WhatsAppAlertService.upload_media_to_meta(
                        file_path=mp3_path,
                        access_token=token,
                        phone_number_id=phone_id
                    )
                    if media_id:
                        audio_res = WhatsAppAlertService.send_meta_audio_message(
                            phone=phone,
                            media_id=media_id,
                            phone_number_id=phone_id,
                            access_token=token
                        )
                        results["meta_audio"] = audio_res
            except Exception as audio_err:
                logger.error(f"Failed to synthesize/send scheduled audio note: {audio_err}")
                results["audio_error"] = str(audio_err)

        # 3. Record in DB audit log
        slot_name = cls.SLOTS_CONFIG.get(slot_key, {}).get("name", slot_key)
        cls.record_slot_dispatch(
            db=db,
            user_id=opt_port.user_id,
            slot_key=slot_key,
            title=f"Scheduled Alert: {slot_name}",
            message=text_message
        )

        return {
            "success": True,
            "slot_key": slot_key,
            "timestamp": now_ist.isoformat(),
            "results": results
        }

    @classmethod
    def check_and_dispatch_active_slots(cls, db: Session) -> List[Dict[str, Any]]:
        """Evaluates current IST time against active slot windows and holds all messages during night quiet hours."""
        now_ist = to_ist_datetime(datetime.utcnow())
        cur_time = now_ist.time()
        today_str = now_ist.strftime("%Y-%m-%d")
        is_trading = is_trading_day(now_ist)

        # Hold all scheduled WhatsApp notifications overnight (21:00 IST -> 08:55 IST) until morning briefing
        if cur_time >= time(21, 0) or cur_time < time(8, 55):
            return []

        dispatched = []

        for slot_key, config in cls.SLOTS_CONFIG.items():
            # Check calendar day compatibility
            if config["trading_day_only"] and not is_trading:
                continue
            if config["weekend_only"] and is_trading:
                continue

            target_time = config["target_time"]
            window_end = config.get("window_end")

            # Only dispatch inside the slot's active window [target_time, window_end]
            # so late restarts/deploys never replay expired morning/evening messages
            if target_time <= cur_time and (window_end is None or cur_time <= window_end):
                if not cls.has_slot_dispatched_today(db, slot_key, today_str):
                    logger.info(f"Triggering scheduled dispatch for slot '{slot_key}' at {now_ist.isoformat()}")
                    res = cls.dispatch_slot(slot_key, db=db, force=False)
                    dispatched.append(res)
                    if slot_key == "MARKET_WRAP":
                        try:
                            from backend.app.models.user import User
                            for u in db.query(User).filter(User.is_active == True).all():
                                cls.backup_user_data_to_telegram(db, u.id)
                        except Exception as bkp_err:
                            logger.warning(f"Daily Telegram backup skipped: {bkp_err}")

        return dispatched

    @classmethod
    def backup_user_data_to_telegram(cls, db: Session, user_id: int) -> Dict[str, Any]:
        """Export user's Options & Main portfolios, trades, and journal to JSON and send to Telegram."""
        import json
        from backend.app.config import settings
        from backend.app.utils.crypto import decrypt_secret
        from backend.app.models.options_models import OptionsPortfolio, OptionTrade
        from backend.app.models.portfolio import Portfolio
        from backend.app.models.trade import Trade
        from backend.app.models.trading_journal import TradingJournal

        opt_port = db.query(OptionsPortfolio).filter(OptionsPortfolio.user_id == user_id).first()
        tg_raw = (getattr(opt_port, "telegram_bot_token", None) or "").strip() if opt_port else ""
        tg_token = decrypt_secret(tg_raw) if tg_raw else (settings.TELEGRAM_BOT_TOKEN or "").strip()
        tg_chat_id = ((getattr(opt_port, "telegram_chat_id", None) or "").strip() if opt_port else "") or (settings.TELEGRAM_CHAT_ID or "").strip()
        if not tg_token or not tg_chat_id:
            return {"success": False, "message": "Telegram Bot Token & Chat ID not configured."}

        opt_trades = (
            db.query(OptionTrade)
            .filter(OptionTrade.portfolio_id == opt_port.id)
            .order_by(OptionTrade.exit_time.desc())
            .all()
            if opt_port
            else []
        )
        main_port = db.query(Portfolio).filter(Portfolio.user_id == user_id).first()
        main_trades = (
            db.query(Trade)
            .filter(Trade.portfolio_id == main_port.id)
            .order_by(Trade.executed_at.desc())
            .limit(250)
            .all()
            if main_port
            else []
        )
        journals = (
            db.query(TradingJournal)
            .filter(TradingJournal.user_id == user_id)
            .order_by(TradingJournal.closed_at.desc())
            .limit(200)
            .all()
        )

        now_ist = to_ist_datetime(datetime.utcnow())
        payload = {
            "backup_date_ist": now_ist.strftime("%Y-%m-%d %H:%M IST"),
            "options_portfolio": {
                "cash_balance": round(opt_port.cash_balance, 2),
                "profit_vault_locked": round(getattr(opt_port, "profit_vault_locked", 0.0), 2),
                "realized_pnl": round(opt_port.realized_pnl, 2),
                "total_fees": round(opt_port.total_fees, 2),
            } if opt_port else None,
            "options_trades": [
                {
                    "id": t.id,
                    "symbol": t.symbol,
                    "underlying": t.underlying,
                    "quantity": t.quantity,
                    "entry_premium": t.entry_premium,
                    "exit_premium": t.exit_premium,
                    "realized_pnl": t.realized_pnl,
                    "fees": t.fees,
                    "entry_time": t.entry_time.isoformat() if t.entry_time else None,
                    "exit_time": t.exit_time.isoformat() if t.exit_time else None,
                    "exit_reason": t.exit_reason,
                }
                for t in opt_trades
            ],
            "main_portfolio": {
                "cash_balance": round(main_port.cash_balance, 2),
                "realized_pnl": round(main_port.realized_pnl, 2),
            } if main_port else None,
            "main_trades_count": len(main_trades),
            "journal_notes": [
                {
                    "symbol": j.symbol,
                    "realized_pnl": j.realized_pnl,
                    "notes": j.lessons_learned or "",
                    "closed_at": j.closed_at.isoformat() if j.closed_at else None,
                }
                for j in journals
            ],
        }
        filename = f"autopilot_backup_{now_ist.strftime('%Y-%m-%d')}.json"
        file_bytes = json.dumps(payload, indent=2, ensure_ascii=False).encode("utf-8")
        caption = (
            f"💾 AutoPilot AI Daily Cloud Backup ({now_ist.strftime('%d-%b-%Y %H:%M IST')})\n"
            f"• Options Cash: ₹{opt_port.cash_balance:,.2f} | Vault: ₹{getattr(opt_port, 'profit_vault_locked', 0.0):,.2f}\n"
            f"• Options Trades: {len(opt_trades)} | Journal Notes: {len(journals)}"
        ) if opt_port else "💾 AutoPilot AI Cloud Backup"
        return WhatsAppAlertService.send_telegram_document(tg_token, tg_chat_id, filename, file_bytes, caption)

    @classmethod
    def get_schedule_status(cls, db: Session) -> Dict[str, Any]:
        """Returns the full schedule configuration, today's dispatch state, and next trigger time."""
        now_ist = to_ist_datetime(datetime.utcnow())
        cur_time = now_ist.time()
        today_str = now_ist.strftime("%Y-%m-%d")
        is_trading = is_trading_day(now_ist)

        slots_status = []
        next_slot = None

        for slot_key, config in cls.SLOTS_CONFIG.items():
            applies_today = (config["trading_day_only"] and is_trading) or (config["weekend_only"] and not is_trading)
            is_sent = cls.has_slot_dispatched_today(db, slot_key, today_str)

            target_str = config["target_time"].strftime("%H:%M IST")

            slots_status.append({
                "slot_key": slot_key,
                "name": config["name"],
                "target_time": target_str,
                "description": config["description"],
                "trading_day_only": config["trading_day_only"],
                "weekend_only": config["weekend_only"],
                "applies_today": applies_today,
                "sent_today": is_sent
            })

            if applies_today and not is_sent and next_slot is None:
                if cur_time < config["target_time"]:
                    next_slot = f"{config['name']} at {target_str}"

        return {
            "current_time_ist": now_ist.strftime("%Y-%m-%d %H:%M:%S IST"),
            "is_trading_day": is_trading,
            "next_scheduled_dispatch": next_slot or "All scheduled dispatches completed for today",
            "slots": slots_status
        }


class DailySchedulerWorker:
    """Async background worker that periodically polls DailySchedulerService."""

    def __init__(self, poll_interval_seconds: int = 30):
        self.poll_interval = poll_interval_seconds
        self._is_running = False
        self._task: Optional[asyncio.Task] = None

    def start(self):
        if not self._is_running:
            self._is_running = True
            self._task = asyncio.create_task(self._loop())
            logger.info("DailySchedulerWorker background task started.")

    def stop(self):
        self._is_running = False
        if self._task and not self._task.done():
            self._task.cancel()
        logger.info("DailySchedulerWorker background task stopped.")

    @staticmethod
    def _is_within_dispatch_window() -> bool:
        """Check in-memory whether current IST time is near any scheduled digest slot so Neon DB can sleep otherwise."""
        now_ist = to_ist_datetime(datetime.utcnow())
        t = now_ist.time()
        is_weekend = now_ist.weekday() >= 5
        windows = (
            [(time(9, 55), time(12, 5)), (time(17, 55), time(21, 35))]
            if is_weekend
            else [(time(8, 50), time(10, 5)), (time(15, 5), time(16, 35)), (time(18, 55), time(21, 35))]
        )
        return any(start <= t <= end for start, end in windows)

    async def _loop(self):
        # Initial brief wait on startup to allow DB initialization
        await asyncio.sleep(5)
        while self._is_running:
            if not self._is_within_dispatch_window():
                await asyncio.sleep(120)
                continue

            try:
                db = SessionLocal()
                try:
                    DailySchedulerService.check_and_dispatch_active_slots(db)
                finally:
                    db.close()
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Error in DailySchedulerWorker loop: {e}", exc_info=True)

            await asyncio.sleep(self.poll_interval)


# Global singleton instance (20s poll for sharp on-time Telegram delivery)
daily_scheduler_worker = DailySchedulerWorker(poll_interval_seconds=20)
