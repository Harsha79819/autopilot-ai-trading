"""Authentication API Router."""
from datetime import datetime, timedelta
import json
import logging
import secrets
import smtplib
import threading
from email.message import EmailMessage
import urllib.error
import urllib.parse
import urllib.request
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from backend.app.database import get_db
from backend.app.models.user import User, EmailOTP, UserSessionLog
from backend.app.models.portfolio import Portfolio
from backend.app.models.audit_log import AuditLog
from backend.app.schemas.auth import (
    UserRegister, SendOTPRequest, UserLogin, GoogleLoginRequest,
    UserResponse, Token, SupportAccessEnterRequest, PlanUpdateRequest,
)
from backend.app.auth.security import verify_password, get_password_hash, create_access_token
from backend.app.auth.dependencies import get_current_user
from backend.app.config import settings
from backend.app.market_data.market_calendar import to_ist_datetime

logger = logging.getLogger("autopilot.auth")

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _send_telegram_bg(bot_token: str, chat_id: str, text: str) -> None:
    """Fire-and-forget Telegram notification so auth endpoints stay fast."""
    def _post():
        try:
            url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
            payload = json.dumps({"chat_id": chat_id, "text": text, "parse_mode": "HTML"}).encode("utf-8")
            req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
            urllib.request.urlopen(req, timeout=5)
        except Exception as e:
            logger.debug(f"Auth Telegram notify skipped: {e}")

    threading.Thread(target=_post, daemon=True).start()


def _resolve_admin_telegram(db: Session, user_id: int) -> tuple[str, str]:
    """Find Telegram bot token + chat_id from env settings or user/demo OptionsPortfolio."""
    tok = (getattr(settings, "TELEGRAM_BOT_TOKEN", None) or "").strip()
    cid = (getattr(settings, "TELEGRAM_CHAT_ID", None) or "").strip()
    if tok and cid:
        return tok, cid
    try:
        from backend.app.models.options_models import OptionsPortfolio
        from backend.app.utils.crypto import decrypt_secret
        opt = (
            db.query(OptionsPortfolio)
            .filter(OptionsPortfolio.telegram_chat_id != "", OptionsPortfolio.telegram_chat_id.isnot(None))
            .order_by((OptionsPortfolio.user_id == user_id).desc(), OptionsPortfolio.id.asc())
            .first()
        )
        if opt:
            raw_tok = (opt.telegram_bot_token or "").strip()
            resolved_tok = decrypt_secret(raw_tok) if raw_tok else tok
            resolved_cid = (opt.telegram_chat_id or "").strip() or cid
            if resolved_tok and resolved_cid:
                return resolved_tok, resolved_cid
    except Exception:
        pass
    return "", ""


def _record_session_and_notify(db: Session, user: User, event_type: str, details: str = "") -> None:
    """Log LOGIN / LOGOUT / SUPPORT_ACCESS with IST timestamp and notify Telegram."""
    try:
        now_utc = datetime.utcnow()
        now_ist = to_ist_datetime(now_utc)
        ist_str = now_ist.strftime("%d-%b %I:%M:%S %p IST")
        pub_id = user.public_user_id
        duration_mins = None

        if event_type == "LOGOUT":
            open_sess = (
                db.query(UserSessionLog)
                .filter(
                    UserSessionLog.user_id == user.id,
                    UserSessionLog.event_type == "LOGIN",
                    UserSessionLog.logout_time.is_(None),
                )
                .order_by(UserSessionLog.login_time.desc())
                .first()
            )
            if open_sess:
                open_sess.logout_time = now_utc
                duration_mins = max(0, int((now_utc - open_sess.login_time).total_seconds() // 60))
                open_sess.duration_minutes = duration_mins

        log_row = UserSessionLog(
            user_id=user.id,
            public_user_id=pub_id,
            event_type=event_type,
            login_time=now_utc,
            logout_time=now_utc if event_type == "LOGOUT" else None,
            duration_minutes=duration_mins,
            details=details or None,
        )
        db.add(log_row)
        db.commit()

        tg_tok, tg_cid = _resolve_admin_telegram(db, user.id)
        if tg_tok and tg_cid:
            icon = {"LOGIN": "🟢", "LOGOUT": "🔴", "SUPPORT_ACCESS": "🛡️"}.get(event_type, "ℹ️")
            dur_line = f"\n⏱ <b>Active Duration:</b> {duration_mins} min(s)" if duration_mins is not None else ""
            det_line = f"\n📝 <b>Info:</b> {details}" if details else ""
            msg = (
                f"{icon} <b>USER {event_type}</b>\n"
                f"🆔 <b>User ID:</b> <code>{pub_id}</code>\n"
                f"👤 <b>Account:</b> {user.full_name or user.email} ({user.email})\n"
                f"🕒 <b>Time:</b> {ist_str}"
                f"{dur_line}{det_line}"
            )
            _send_telegram_bg(tg_tok, tg_cid, msg)
    except Exception as e:
        logger.warning(f"Session log skipped: {e}")


def _create_isolated_portfolio(db: Session, user_id: int) -> Portfolio:
    """Initialize an isolated ₹5,000 virtual portfolio for a newly registered user."""
    portfolio = Portfolio(
        user_id=user_id,
        initial_cash=settings.INITIAL_VIRTUAL_CAPITAL_INR,
        cash_balance=settings.INITIAL_VIRTUAL_CAPITAL_INR,
        realized_pnl=0.0,
        total_fees_paid=0.0,
        peak_portfolio_value=settings.INITIAL_VIRTUAL_CAPITAL_INR,
        is_kill_switched=False,
    )
    db.add(portfolio)
    return portfolio


def _verify_google_id_token(id_token: str) -> dict:
    """Verify a Google Identity Services ID token via Google's tokeninfo endpoint."""
    url = f"https://oauth2.googleapis.com/tokeninfo?{urllib.parse.urlencode({'id_token': id_token})}"
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired Google token.")
    except Exception:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Could not verify Google token right now.")

    if payload.get("aud") != settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Google token client mismatch.")
    if str(payload.get("email_verified", "")).lower() != "true" or not payload.get("email"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Google email is not verified.")
    return payload


def _is_email_otp_configured() -> bool:
    return bool(
        (settings.BREVO_API_KEY or "").strip()
        or (settings.RESEND_API_KEY or "").strip()
        or ((settings.SMTP_USER or "").strip() and (settings.SMTP_PASS or "").strip())
    )


def _send_otp_email(to_email: str, otp_code: str) -> None:
    """Send 6-digit verification OTP via Resend HTTPS API or Gmail SMTP."""
    subject = f"{otp_code} is your AutoPilot AI verification code"
    html_body = (
        f"<div style='font-family:sans-serif;padding:20px;background:#0f172a;color:#f8fafc;border-radius:12px'>"
        f"<h2 style='color:#38bdf8;margin:0 0 12px'>AutoPilot AI Trading Desk</h2>"
        f"<p>Use this 6-digit OTP to verify your email and activate your ₹5,000 paper trading desk:</p>"
        f"<div style='font-size:28px;font-weight:bold;letter-spacing:6px;color:#34d399;margin:16px 0'>{otp_code}</div>"
        f"<p style='color:#94a3b8;font-size:12px'>Expires in 10 minutes. Ignore if you did not request this.</p>"
        f"</div>"
    )

    brevo_key = (settings.BREVO_API_KEY or "").strip()
    brevo_sender = (settings.BREVO_SENDER_EMAIL or settings.SMTP_USER or "").strip()
    if brevo_key and brevo_sender:
        req = urllib.request.Request(
            "https://api.brevo.com/v3/smtp/email",
            data=json.dumps({
                "sender": {"name": "AutoPilot AI", "email": brevo_sender},
                "to": [{"email": to_email}],
                "subject": subject,
                "htmlContent": html_body,
            }).encode("utf-8"),
            headers={
                "api-key": brevo_key,
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=10):
                return
        except urllib.error.HTTPError as err:
            detail_msg = str(err)
            try:
                err_body = json.loads(err.read().decode("utf-8"))
                detail_msg = err_body.get("message") or detail_msg
            except Exception:
                pass
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Brevo email error: {detail_msg}",
            )
        except Exception as err:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to send verification email via Brevo: {err}",
            )

    smtp_user = (settings.SMTP_USER or "").strip()
    smtp_pass = (settings.SMTP_PASS or "").strip()
    if smtp_user and smtp_pass:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = smtp_user
        msg["To"] = to_email
        msg.set_content(f"Your AutoPilot AI verification code is: {otp_code} (expires in 10 minutes).")
        msg.add_alternative(html_body, subtype="html")
        try:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12) as server:
                server.starttls()
                server.login(smtp_user, smtp_pass)
                server.send_message(msg)
            return
        except Exception as err:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to send verification email via SMTP: {err}",
            )

    resend_key = (settings.RESEND_API_KEY or "").strip()
    if resend_key:
        req = urllib.request.Request(
            "https://api.resend.com/emails",
            data=json.dumps({
                "from": settings.RESEND_FROM_EMAIL,
                "to": [to_email],
                "subject": subject,
                "html": html_body,
            }).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {resend_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=10):
                return
        except urllib.error.HTTPError as err:
            detail_msg = str(err)
            try:
                err_body = json.loads(err.read().decode("utf-8"))
                detail_msg = err_body.get("message") or detail_msg
            except Exception:
                pass
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Resend error: {detail_msg}",
            )
        except Exception as err:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to send verification email via Resend: {err}",
            )

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Email OTP verification is not configured on this server yet (add SMTP_USER + SMTP_PASS or RESEND_API_KEY in Render env).",
    )


@router.post("/send-otp")
def send_verification_otp(req: SendOTPRequest, db: Session = Depends(get_db)):
    """Send a 6-digit OTP to verify a user's email before account registration."""
    email = req.email.strip().lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email already exists. Please Login instead.",
        )

    if not _is_email_otp_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Email OTP verification is not configured on this server yet (add SMTP_USER + SMTP_PASS or RESEND_API_KEY in Render env).",
        )

    otp_code = f"{secrets.randbelow(900000) + 100000}"
    _send_otp_email(email, otp_code)

    db.query(EmailOTP).filter(EmailOTP.email == email).delete()
    db.add(EmailOTP(
        email=email,
        otp_code=otp_code,
        expires_at=datetime.utcnow() + timedelta(minutes=10),
    ))
    db.commit()
    return {"status": "SENT", "message": f"6-digit verification code sent to {email}"}


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
def register(user_in: UserRegister, db: Session = Depends(get_db)):
    email = user_in.email.strip().lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email already exists. Please Login instead."
        )

    if user_in.otp_code or _is_email_otp_configured():
        if not user_in.otp_code:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please enter the 6-digit verification code (OTP) sent to your email.",
            )
        otp_row = (
            db.query(EmailOTP)
            .filter(EmailOTP.email == email, EmailOTP.otp_code == user_in.otp_code.strip())
            .order_by(EmailOTP.created_at.desc())
            .first()
        )
        if not otp_row or otp_row.expires_at < datetime.utcnow():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or expired OTP verification code. Please request a new code.",
            )
        db.query(EmailOTP).filter(EmailOTP.email == email).delete()

    user = User(
        email=email,
        hashed_password=get_password_hash(user_in.password),
        full_name=user_in.full_name,
        is_active=True
    )
    db.add(user)
    db.flush()

    # Automatically initialize isolated virtual portfolio
    _create_isolated_portfolio(db, user.id)
    db.commit()
    db.refresh(user)
    _record_session_and_notify(db, user, "LOGIN", "New account registered")

    access_token = create_access_token(user.id)
    return Token(access_token=access_token, token_type="bearer", user=UserResponse.model_validate(user))


@router.post("/login", response_model=Token)
def login(login_in: UserLogin, db: Session = Depends(get_db)):
    clean_email = (login_in.email or "").strip().lower()
    try:
        user = db.query(User).filter(User.email == clean_email).first()
    except Exception as db_err:
        logger.error(f"Login DB query failed: {db_err}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Database connection error ({type(db_err).__name__}). Please try again in a moment.",
        )

    if not user or not verify_password(login_in.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled.")

    _record_session_and_notify(db, user, "LOGIN", "Email/Password login")
    access_token = create_access_token(user.id)
    return Token(access_token=access_token, token_type="bearer", user=UserResponse.model_validate(user))


@router.post("/token", response_model=Token)
def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == form_data.username.lower()).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    _record_session_and_notify(db, user, "LOGIN", "OAuth2 token login")
    access_token = create_access_token(user.id)
    return Token(access_token=access_token, token_type="bearer", user=UserResponse.model_validate(user))


@router.post("/demo-login", response_model=Token)
def demo_login():
    """Passwordless demo login is disabled; credentials are required via /api/auth/login."""
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Demo account requires email and password credentials via /api/auth/login."
    )


@router.get("/google-config")
def get_google_auth_config():
    """Return whether Google Sign-In is configured on this deployment."""
    client_id = (settings.GOOGLE_CLIENT_ID or "").strip()
    return {
        "enabled": bool(client_id),
        "client_id": client_id,
    }


@router.post("/google", response_model=Token)
def google_login(payload: GoogleLoginRequest, db: Session = Depends(get_db)):
    """Authenticate or auto-provision an isolated account using a verified Google/Gmail ID token."""
    if not (settings.GOOGLE_CLIENT_ID or "").strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Sign-In is not configured on this server yet (missing GOOGLE_CLIENT_ID). Please use Gmail + Password Sign Up below.",
        )

    info = _verify_google_id_token(payload.id_token)
    email = info["email"].strip().lower()
    full_name = (info.get("name") or email.split("@")[0]).strip()[:100]

    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            email=email,
            hashed_password=get_password_hash(secrets.token_urlsafe(32)),
            full_name=full_name,
            is_active=True,
        )
        db.add(user)
        db.flush()
        _create_isolated_portfolio(db, user.id)
        db.commit()
        db.refresh(user)
    else:
        if not user.is_active:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled.")
        if not user.portfolio:
            _create_isolated_portfolio(db, user.id)
            db.commit()
            db.refresh(user)

    _record_session_and_notify(db, user, "LOGIN", "Google Sign-In")
    access_token = create_access_token(user.id)
    return Token(access_token=access_token, token_type="bearer", user=UserResponse.model_validate(user))


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Record explicit logout timestamp, compute active duration, and notify Telegram."""
    _record_session_and_notify(db, current_user, "LOGOUT", "User signed out")
    return {"success": True, "public_user_id": current_user.public_user_id}


@router.get("/sessions")
def get_my_sessions(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Return the current user's recent login/logout/support session logs."""
    rows = (
        db.query(UserSessionLog)
        .filter(UserSessionLog.user_id == current_user.id)
        .order_by(UserSessionLog.created_at.desc())
        .limit(20)
        .all()
    )
    return {
        "public_user_id": current_user.public_user_id,
        "sessions": [
            {
                "id": r.id,
                "event_type": r.event_type,
                "login_time": to_ist_datetime(r.login_time).strftime("%d-%b-%Y %I:%M %p IST") if r.login_time else None,
                "logout_time": to_ist_datetime(r.logout_time).strftime("%d-%b-%Y %I:%M %p IST") if r.logout_time else None,
                "duration_minutes": r.duration_minutes,
                "details": r.details,
            }
            for r in rows
        ],
    }


@router.get("/support-access/status")
def get_support_access_status(current_user: User = Depends(get_current_user)):
    now = datetime.utcnow()
    active = bool(
        current_user.support_code
        and current_user.support_code_expires_at
        and current_user.support_code_expires_at > now
    )
    return {
        "active": active,
        "code": current_user.support_code if active else None,
        "expires_at": (
            to_ist_datetime(current_user.support_code_expires_at).strftime("%I:%M %p IST")
            if active
            else None
        ),
    }


@router.post("/support-access/generate")
def generate_support_access(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """User grants consent-based temporary 15-minute support access with a one-time code."""
    code = f"SUP-{secrets.randbelow(9000) + 1000}"
    expires = datetime.utcnow() + timedelta(minutes=15)
    current_user.support_code = code
    current_user.support_code_expires_at = expires
    db.add(
        AuditLog(
            user_id=current_user.id,
            event_type="SUPPORT_ACCESS_GRANTED",
            symbol=None,
            decision="GRANTED",
            reason=f"User {current_user.public_user_id} generated 15-min Support Access Code {code}",
        )
    )
    db.commit()
    return {
        "active": True,
        "code": code,
        "expires_at": to_ist_datetime(expires).strftime("%I:%M %p IST"),
        "message": "15-minute Support Access Code generated. Share only with trusted support.",
    }


@router.post("/support-access/revoke")
def revoke_support_access(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    current_user.support_code = None
    current_user.support_code_expires_at = None
    db.add(
        AuditLog(
            user_id=current_user.id,
            event_type="SUPPORT_ACCESS_REVOKED",
            symbol=None,
            decision="REVOKED",
            reason=f"User {current_user.public_user_id} revoked support access.",
        )
    )
    db.commit()
    return {"active": False, "message": "Support access revoked immediately."}


@router.post("/support-access/enter", response_model=Token)
def enter_via_support_code(payload: SupportAccessEnterRequest, db: Session = Depends(get_db)):
    """Authenticate into a user's isolated account for 15 minutes using their active consent code."""
    clean_code = payload.code.strip().upper()
    now = datetime.utcnow()
    target_user = (
        db.query(User)
        .filter(
            User.support_code == clean_code,
            User.support_code_expires_at.isnot(None),
            User.support_code_expires_at > now,
        )
        .first()
    )
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Support Access Code.",
        )

    target_user.support_code = None
    target_user.support_code_expires_at = None
    db.add(
        AuditLog(
            user_id=target_user.id,
            event_type="SUPPORT_ACCESS_USED",
            symbol=None,
            decision="ENTERED",
            reason=f"Support entered {target_user.public_user_id} via consent code {clean_code}",
        )
    )
    db.commit()
    _record_session_and_notify(db, target_user, "SUPPORT_ACCESS", f"Consent code {clean_code} (15m)")

    access_token = create_access_token(target_user.id, expires_delta=timedelta(minutes=15))
    return Token(access_token=access_token, token_type="bearer", user=UserResponse.model_validate(target_user))


@router.get("/admin/users")
def list_registered_users_directory(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Owner-only directory of registered users (AP-XXXX), last session IST, and trade counts."""
    if (current_user.email or "").strip().lower() != "demo@autopilot.ai":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner access required.")

    from backend.app.models.options_models import OptionsPortfolio, OptionTrade
    from backend.app.models.trade import Trade

    users = db.query(User).order_by(User.id.asc()).all()
    now_utc = datetime.utcnow()
    directory = []
    for u in users:
        last_sess = (
            db.query(UserSessionLog)
            .filter(UserSessionLog.user_id == u.id)
            .order_by(UserSessionLog.created_at.desc())
            .first()
        )
        opt_port = db.query(OptionsPortfolio).filter(OptionsPortfolio.user_id == u.id).first()
        opt_count = (
            db.query(OptionTrade).filter(OptionTrade.portfolio_id == opt_port.id).count()
            if opt_port
            else 0
        )
        eq_port = db.query(Portfolio).filter(Portfolio.user_id == u.id).first()
        eq_count = (
            db.query(Trade).filter(Trade.portfolio_id == eq_port.id).count()
            if eq_port
            else 0
        )
        is_online = bool(
            last_sess
            and last_sess.event_type == "LOGIN"
            and last_sess.logout_time is None
            and (now_utc - last_sess.created_at).total_seconds() < 7200
        )
        directory.append({
            "id": u.id,
            "public_user_id": u.public_user_id,
            "email": u.email,
            "full_name": u.full_name or u.email.split("@")[0],
            "plan_tier": "OWNER" if (u.email or "").lower() == "demo@autopilot.ai" else (u.plan_tier or "TRIAL"),
            "plan_days_left": u.plan_days_left,
            "created_at_ist": to_ist_datetime(u.created_at).strftime("%d-%b-%Y %I:%M %p IST") if u.created_at else None,
            "last_event": last_sess.event_type if last_sess else "NEVER",
            "last_seen_ist": to_ist_datetime(last_sess.created_at).strftime("%d-%b %I:%M %p IST") if last_sess and last_sess.created_at else "-",
            "last_duration_minutes": last_sess.duration_minutes if last_sess else None,
            "is_online": is_online,
            "options_trades_count": opt_count,
            "equity_trades_count": eq_count,
        })

    return {"total_users": len(directory), "users": directory}


@router.post("/admin/users/{target_user_id}/plan")
def update_user_plan(
    target_user_id: int,
    payload: PlanUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Owner-only endpoint to upgrade or extend a client's TRIAL / PRO plan."""
    if (current_user.email or "").strip().lower() != "demo@autopilot.ai":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner access required.")

    target = db.query(User).filter(User.id == target_user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    tier = payload.plan_tier.strip().upper()
    if tier not in ("TRIAL", "PRO"):
        raise HTTPException(status_code=400, detail="plan_tier must be TRIAL or PRO.")

    target.plan_tier = tier
    target.plan_expires_at = datetime.utcnow() + timedelta(days=payload.days)
    db.add(
        AuditLog(
            user_id=target.id,
            event_type="PLAN_UPDATED",
            symbol=tier,
            decision="APPROVED",
            reason=f"Owner set {target.public_user_id} to {tier} for {payload.days} days",
        )
    )
    db.commit()
    return {
        "success": True,
        "public_user_id": target.public_user_id,
        "plan_tier": target.plan_tier,
        "plan_days_left": target.plan_days_left,
    }
