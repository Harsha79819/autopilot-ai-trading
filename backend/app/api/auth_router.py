"""Authentication API Router."""
import json
import secrets
import urllib.error
import urllib.parse
import urllib.request
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.portfolio import Portfolio
from backend.app.schemas.auth import UserRegister, UserLogin, GoogleLoginRequest, UserResponse, Token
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


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
def register(user_in: UserRegister, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == user_in.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email already exists."
        )

    user = User(
        email=user_in.email.lower(),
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
