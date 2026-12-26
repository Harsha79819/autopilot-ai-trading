"""Pure-Python Weekly Activity & Trade Audit PDF Report Generator + Telegram Dispatcher."""
from datetime import datetime, timedelta
from typing import Any, Dict, List
import logging

from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.models.user import User, UserSessionLog
from backend.app.models.portfolio import Portfolio
from backend.app.models.options_models import OptionsPortfolio, OptionTrade
from backend.app.utils.crypto import decrypt_secret
from backend.app.market_data.market_calendar import to_ist_datetime

logger = logging.getLogger("autopilot.weekly_pdf")


def _pdf_escape(text: str) -> str:
    """Escape PDF literal string characters and strip non-ASCII so Helvetica renders cleanly."""
    ascii_text = text.encode("ascii", "replace").decode("ascii")
    return ascii_text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_simple_pdf(lines: List[str], title: str = "AutoPilot AI Weekly Report") -> bytes:
    """
    Build a valid multi-page PDF 1.4 document using standard Helvetica & Courier fonts.
    Zero external dependencies required.
    """
    lines_per_page = 52
    pages_lines: List[List[str]] = [
        lines[i : i + lines_per_page] for i in range(0, max(len(lines), 1), lines_per_page)
    ]

    objects: List[bytes] = []

    def add_obj(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    # 1: Catalog, 2: Pages (placeholder), 3: Helvetica, 4: Courier
    add_obj(b"<< /Type /Catalog /Pages 2 0 R >>")
    add_obj(b"")  # Placeholder for /Pages
    add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>")

    page_ids: List[int] = []
    total_pages = len(pages_lines)

    for page_idx, page_lines in enumerate(pages_lines, start=1):
        stream_cmds = [
            "BT",
            "/F1 13 Tf",
            "40 805 Td",
            f"({_pdf_escape(title)}  [Page {page_idx}/{total_pages}]) Tj",
            "/F2 8.5 Tf",
            "0 -22 Td",
        ]
        for ln in page_lines:
            stream_cmds.append(f"({_pdf_escape(ln[:105])}) Tj")
            stream_cmds.append("0 -13.5 Td")
        stream_cmds.append("ET")
        stream_bytes = "\n".join(stream_cmds).encode("latin-1", "replace")

        content_id = add_obj(
            f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream"
        )
        page_id = add_obj(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> "
            f"/Contents {content_id} 0 R >>".encode("ascii")
        )
        page_ids.append(page_id)

    kids_str = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[1] = f"<< /Type /Pages /Kids [{kids_str}] /Count {len(page_ids)} >>".encode("ascii")

    # Assemble PDF with accurate byte offsets
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets: List[int] = [0]
    for idx, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out.extend(f"{idx} 0 obj\n".encode("ascii"))
        out.extend(obj)
        out.extend(b"\nendobj\n")

    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))

    out.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(out)


def generate_weekly_pdf_bytes(db: Session, user_id: int, days: int = 7) -> tuple[bytes, str, Dict[str, Any]]:
    """Collect last N days of session logs + options/equity trades for a user and build a PDF."""
    now_utc = datetime.utcnow()
    since_utc = now_utc - timedelta(days=days)
    now_ist = to_ist_datetime(now_utc)
    iso_year, iso_week, _ = now_ist.isocalendar()
    filename = f"AutoPilot_Weekly_Report_{iso_year}_W{iso_week:02d}.pdf"

    user = db.query(User).filter(User.id == user_id).first()
    pub_id = user.public_user_id if user else f"AP-{1000 + user_id}"
    email = user.email if user else "unknown"

    sessions = (
        db.query(UserSessionLog)
        .filter(UserSessionLog.user_id == user_id, UserSessionLog.created_at >= since_utc)
        .order_by(UserSessionLog.created_at.desc())
        .limit(60)
        .all()
    )

    opt_port = db.query(OptionsPortfolio).filter(OptionsPortfolio.user_id == user_id).first()
    eq_port = db.query(Portfolio).filter(Portfolio.user_id == user_id).first()

    opt_trades: List[OptionTrade] = []
    if opt_port:
        opt_trades = (
            db.query(OptionTrade)
            .filter(OptionTrade.portfolio_id == opt_port.id, OptionTrade.exit_time >= since_utc)
            .order_by(OptionTrade.exit_time.desc())
            .limit(80)
            .all()
        )

    wins = sum(1 for t in opt_trades if (t.realized_pnl or 0.0) > 0)
    losses = sum(1 for t in opt_trades if (t.realized_pnl or 0.0) <= 0)
    total_pnl = round(sum(float(t.realized_pnl or 0.0) for t in opt_trades), 2)
    total_fees = round(sum(float(t.fees or 0.0) for t in opt_trades), 2)
    win_rate = round((wins / len(opt_trades)) * 100.0, 1) if opt_trades else 0.0

    lines: List[str] = [
        f"Generated : {now_ist.strftime('%d-%b-%Y %I:%M %p IST')}   |   Window: Last {days} Days",
        f"User ID   : {pub_id}   |   Account: {email}",
        "=" * 96,
        "",
        "1. PORTFOLIOS SNAPSHOT",
        "-" * 96,
    ]
    if opt_port:
        lines.append(
            f"Options Desk : Cash Rs.{opt_port.cash_balance:,.2f} | "
            f"Realized PnL Rs.{opt_port.realized_pnl:+,.2f} | "
            f"Vault Rs.{getattr(opt_port, 'profit_vault_locked', 0.0):,.2f} | "
            f"Risk: {getattr(opt_port, 'risk_mode', 'SAFE_GUARD')}"
        )
    if eq_port:
        lines.append(
            f"Main Equity  : Cash Rs.{eq_port.cash_balance:,.2f} | "
            f"Realized PnL Rs.{eq_port.realized_pnl:+,.2f} | "
            f"Fees Rs.{eq_port.total_fees_paid:,.2f}"
        )

    lines.extend([
        "",
        f"2. OPTIONS WEEKLY SUMMARY ({len(opt_trades)} Trades | Wins: {wins} | Losses: {losses} | WinRate: {win_rate}%)",
        f"   Weekly Realized PnL: Rs.{total_pnl:+,.2f}   |   Total Brokerage & Taxes: Rs.{total_fees:,.2f}",
        "-" * 96,
        f"{'Exit Time (IST)':<19} | {'Symbol':<18} | {'Entry':>7} | {'Exit':>7} | {'Net PnL':>10} | {'Reason'}",
        "-" * 96,
    ])

    if not opt_trades:
        lines.append("No closed option trades in this 7-day window.")
    else:
        for t in opt_trades:
            ex_ist = to_ist_datetime(t.exit_time).strftime("%d-%b %I:%M %p") if t.exit_time else "-"
            lines.append(
                f"{ex_ist:<19} | {str(t.symbol)[:18]:<18} | "
                f"{float(t.entry_premium or 0):>7.2f} | {float(t.exit_premium or 0):>7.2f} | "
                f"{float(t.realized_pnl or 0):>+10.2f} | {str(t.exit_reason or '')[:22]}"
            )

    lines.extend([
        "",
        f"3. USER ACTIVITY & LOGIN/LOGOUT LOGS ({len(sessions)} Events)",
        "-" * 96,
        f"{'Time (IST)':<21} | {'User ID':<8} | {'Event':<15} | {'Dur(m)':>6} | {'Details'}",
        "-" * 96,
    ])

    if not sessions:
        lines.append("No login/logout session events recorded in this 7-day window.")
    else:
        for s in sessions:
            t_ist = to_ist_datetime(s.created_at).strftime("%d-%b %I:%M:%S %p") if s.created_at else "-"
            dur = str(s.duration_minutes) if s.duration_minutes is not None else "-"
            lines.append(
                f"{t_ist:<21} | {str(s.public_user_id)[:8]:<8} | "
                f"{str(s.event_type)[:15]:<15} | {dur:>6} | {str(s.details or '')[:30]}"
            )

    pdf_bytes = build_simple_pdf(lines, title=f"AutoPilot AI Weekly Audit ({pub_id})")
    summary = {
        "public_user_id": pub_id,
        "filename": filename,
        "trades_count": len(opt_trades),
        "sessions_count": len(sessions),
        "weekly_pnl": total_pnl,
        "win_rate": win_rate,
    }
    return pdf_bytes, filename, summary


def send_weekly_pdf_to_telegram(db: Session, user_id: int, days: int = 7) -> Dict[str, Any]:
    """Generate the Weekly PDF report and send it to the user's/admin Telegram Bot."""
    from backend.app.services.whatsapp_service import WhatsAppAlertService

    opt_port = db.query(OptionsPortfolio).filter(OptionsPortfolio.user_id == user_id).first()
    raw_tok = (getattr(opt_port, "telegram_bot_token", None) or "").strip() if opt_port else ""
    tg_token = decrypt_secret(raw_tok) if raw_tok else (settings.TELEGRAM_BOT_TOKEN or "").strip()
    tg_chat_id = (
        ((getattr(opt_port, "telegram_chat_id", None) or "").strip() if opt_port else "")
        or (settings.TELEGRAM_CHAT_ID or "").strip()
    )

    if not tg_token or not tg_chat_id:
        return {"success": False, "error": "Telegram Bot Token or Chat ID is not configured."}

    pdf_bytes, filename, summary = generate_weekly_pdf_bytes(db, user_id, days=days)
    caption = (
        f"📄 Weekly Audit PDF ({summary['public_user_id']}) | PnL Rs.{summary['weekly_pnl']:+,.2f}\n"
        f"Trades: {summary['trades_count']} | Win Rate: {summary['win_rate']}% | Logs: {summary['sessions_count']}"
    )
    res = WhatsAppAlertService.send_telegram_document(
        bot_token=tg_token,
        chat_id=tg_chat_id,
        filename=filename,
        file_bytes=pdf_bytes,
        caption=caption,
    )
    if not res.get("success"):
        logger.error(f"Weekly PDF Telegram send FAILED for user {user_id}: {res}")
    else:
        logger.info(f"Weekly PDF Telegram send OK for user {user_id}: {filename} ({len(pdf_bytes)} bytes)")
    return {**res, **summary}
