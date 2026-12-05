"""Authentication API Router."""
from datetime import datetime, timedelta
import json
import secrets
import smtplib
from email.message import EmailMessage
import urllib.error
import urllib.parse
import urllib.request
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from backend.app.database import get_db
from backend.app.models.user import User, EmailOTP
from backend.app.models.portfolio import Portfolio
from backend.app.schemas.auth import UserRegister, SendOTPRequest, UserLogin, GoogleLoginRequest, UserResponse, Token
from backend.app.auth.security import verify_password, get_password_hash, create_access_token
from backend.app.auth.dependencies import get_current_user
from backend.app.config import settings

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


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

    access_token = create_access_token(user.id)
    return Token(access_token=access_token, token_type="bearer", user=UserResponse.model_validate(user))


@router.post("/login", response_model=Token)
def login(login_in: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == login_in.email.lower()).first()
    if not user or not verify_password(login_in.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled.")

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
    access_token = create_access_token(user.id)
    return Token(access_token=access_token, token_type="bearer", user=UserResponse.model_validate(user))


@router.post("/demo-login", response_model=Token)
def demo_login(db: Session = Depends(get_db)):
    """Instant one-click demo login for paper trading exploration."""
    user = db.query(User).filter(User.email == "demo@autopilot.ai").first()
    if not user:
        user = User(
            email="demo@autopilot.ai",
            hashed_password=get_password_hash("demo1234"),
            full_name="Paper Trader Demo",
            is_active=True
        )
        db.add(user)
        db.flush()
    if not user.portfolio:
        portfolio = Portfolio(
            user_id=user.id,
            initial_cash=settings.INITIAL_VIRTUAL_CAPITAL_INR,
            cash_balance=settings.INITIAL_VIRTUAL_CAPITAL_INR,
            realized_pnl=0.0,
            total_fees_paid=0.0,
            peak_portfolio_value=settings.INITIAL_VIRTUAL_CAPITAL_INR,
            is_kill_switched=False
        )
        db.add(portfolio)
        db.commit()
        db.refresh(user)

    access_token = create_access_token(user.id)
    return Token(access_token=access_token, token_type="bearer", user=UserResponse.model_validate(user))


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

    access_token = create_access_token(user.id)
    return Token(access_token=access_token, token_type="bearer", user=UserResponse.model_validate(user))


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)
