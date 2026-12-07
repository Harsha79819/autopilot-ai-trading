"""Test strict multi-user privacy and data isolation."""
import pytest
from backend.app.models.user import User
from backend.app.models.portfolio import Portfolio
from backend.app.models.order import Order
from backend.app.auth.security import get_password_hash


def test_user_data_isolation(db, test_user):
    """User B must not see or access User A's portfolio or order records."""
    # Create user B
    user_b = User(
        email="user_b@test.com",
        hashed_password=get_password_hash("pass1234"),
        full_name="User B",
        is_active=True
    )
    db.add(user_b)
    db.flush()

    portfolio_b = Portfolio(
        user_id=user_b.id,
        initial_cash=100.00,
        cash_balance=100.00,
        realized_pnl=0.0,
        total_fees_paid=0.0,
        peak_portfolio_value=100.00,
        is_kill_switched=False
    )
    db.add(portfolio_b)

    # Order belonging to user A
    order_a = Order(
        portfolio_id=test_user.portfolio.id,
        user_id=test_user.id,
        idempotency_key="order-user-a-1",
        symbol="SUZLON",
        side="BUY",
        order_type="MARKET",
        requested_quantity=1,
        filled_quantity=1,
        price=54.50,
        status="FILLED"
    )
    db.add(order_a)
    db.commit()

    # Query orders scoped to User B's portfolio
    user_b_orders = db.query(Order).filter(Order.portfolio_id == portfolio_b.id).all()
    assert len(user_b_orders) == 0

    # Ensure User A's order has user_id = test_user.id
    assert order_a.user_id == test_user.id
    assert order_a.user_id != user_b.id


def test_gmail_registration_and_google_oauth_isolation(db):
    """Verify Gmail register, /api/auth/google-config, /api/auth/google, and isolation from demo@autopilot.ai."""
    from unittest.mock import patch
    from fastapi.testclient import TestClient
    from backend.app.main import app
    from backend.app.config import settings

    client = TestClient(app)

    # 1. Passwordless /demo-login is disabled (403); credentials are required via /api/auth/login
    res_demo_noauth = client.post("/api/auth/demo-login")
    assert res_demo_noauth.status_code == 403

    demo_user = db.query(User).filter(User.email == "demo@autopilot.ai").first()
    if not demo_user:
        demo_user = User(
            email="demo@autopilot.ai",
            hashed_password=get_password_hash("demo1234"),
            full_name="Paper Trader Demo",
            is_active=True,
        )
        db.add(demo_user)
        db.flush()
    res_demo = client.post(
        "/api/auth/login",
        json={"email": "demo@autopilot.ai", "password": "demo1234"},
    )
    assert res_demo.status_code == 200
    demo_data = res_demo.json()
    assert demo_data["user"]["email"] == "demo@autopilot.ai"
    demo_id = demo_data["user"]["id"]

    # 2. Other user registers with Gmail + password -> isolated user_id & ₹5,000 portfolio
    res_reg = client.post(
        "/api/auth/register",
        json={"email": "friend.trader@gmail.com", "password": "secret123", "full_name": "Friend Trader"},
    )
    assert res_reg.status_code == 201
    gmail_user = res_reg.json()["user"]
    assert gmail_user["email"] == "friend.trader@gmail.com"
    assert gmail_user["id"] != demo_id

    # 3. Google config endpoint works safely
    res_cfg = client.get("/api/auth/google-config")
    assert res_cfg.status_code == 200
    assert "enabled" in res_cfg.json()

    # 4. Google OAuth endpoint provisions isolated Gmail account when GOOGLE_CLIENT_ID is configured
    import sys
    import backend.app.api.auth_router  # noqa: F401
    auth_mod = sys.modules["backend.app.api.auth_router"]
    with patch.object(settings, "GOOGLE_CLIENT_ID", "test-google-client.apps.googleusercontent.com"), \
         patch.object(auth_mod, "_verify_google_id_token", return_value={
             "aud": "test-google-client.apps.googleusercontent.com",
             "email": "oauth.user@gmail.com",
             "email_verified": "true",
             "name": "OAuth User",
         }):
        res_g = client.post("/api/auth/google", json={"id_token": "fake-valid-google-token-12345"})
        assert res_g.status_code == 200
        g_data = res_g.json()
        assert g_data["user"]["email"] == "oauth.user@gmail.com"
        assert g_data["user"]["id"] not in (demo_id, gmail_user["id"])

        # /api/auth/me returns the Gmail user, not demo
        res_me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {g_data['access_token']}"})
        assert res_me.status_code == 200
        assert res_me.json()["email"] == "oauth.user@gmail.com"


def test_email_otp_verification_flow(db):
    """Verify /api/auth/send-otp requires configured email sender and enforces 6-digit OTP on register."""
    from unittest.mock import patch
    from fastapi.testclient import TestClient
    import sys
    import backend.app.api.auth_router  # noqa: F401
    from backend.app.main import app
    from backend.app.config import settings
    from backend.app.models.user import EmailOTP

    auth_mod = sys.modules["backend.app.api.auth_router"]
    client = TestClient(app)

    # 1. Without SMTP/Resend configured, send-otp returns 503 (never silently bypasses)
    with patch.object(settings, "SMTP_USER", ""), \
         patch.object(settings, "SMTP_PASS", ""), \
         patch.object(settings, "RESEND_API_KEY", ""):
        res_unconf = client.post("/api/auth/send-otp", json={"email": "otp.tester@gmail.com"})
        assert res_unconf.status_code == 503

    # 2. With SMTP configured & mocked mailer, OTP is stored and required for registration
    with patch.object(settings, "SMTP_USER", "sender@gmail.com"), \
         patch.object(settings, "SMTP_PASS", "abcd1234efgh5678"), \
         patch.object(auth_mod, "_send_otp_email") as mock_send:
        res_send = client.post("/api/auth/send-otp", json={"email": "otp.tester@gmail.com"})
        assert res_send.status_code == 200
        assert mock_send.called
        sent_otp = mock_send.call_args[0][1]
        assert len(sent_otp) == 6

        # Wrong OTP rejected
        res_bad = client.post("/api/auth/register", json={
            "email": "otp.tester@gmail.com",
            "password": "password123",
            "full_name": "OTP Tester",
            "otp_code": "000000",
        })
        assert res_bad.status_code == 400

        # Correct OTP creates user & clears OTP row
        res_ok = client.post("/api/auth/register", json={
            "email": "otp.tester@gmail.com",
            "password": "password123",
            "full_name": "OTP Tester",
            "otp_code": sent_otp,
        })
        assert res_ok.status_code == 201
        assert res_ok.json()["user"]["email"] == "otp.tester@gmail.com"
        assert db.query(EmailOTP).filter(EmailOTP.email == "otp.tester@gmail.com").count() == 0
