"""Tests for Reflect-style Per-Trade Notes, Daily Reflections, Backlinks, and Strict User Isolation."""
from fastapi.testclient import TestClient

from backend.app.auth.security import create_access_token, get_password_hash
from backend.app.main import app
from backend.app.models.user import User


def _make_user_and_headers(db, email: str):
    user = User(
        email=email,
        hashed_password=get_password_hash("secret123"),
        full_name=email.split("@")[0],
        is_active=True,
    )
    db.add(user)
    db.flush()
    token = create_access_token(user.id)
    return user, {"Authorization": f"Bearer {token}"}


def test_trade_notes_strict_user_isolation(db, test_user, auth_headers):
    """User B must never read, overwrite, or delete User A's trade notes."""
    client = TestClient(app)
    _, user_b_headers = _make_user_and_headers(db, "isolated_b@test.com")

    # User A creates a trade note
    res_a = client.put(
        "/api/notes/trades/OPTIONS/101",
        headers=auth_headers,
        json={
            "symbol": "NIFTY25800PE",
            "note_text": "Bought dip near day low [[2026-12-07]] #dip-buy #disciplined",
            "emotion_tag": "DISCIPLINED",
        },
    )
    assert res_a.status_code == 200
    note_a = res_a.json()
    assert note_a["symbol"] == "NIFTY25800PE"
    assert "#dip-buy" in note_a["tags"]
    assert "2026-12-07" in note_a["links"]

    # User B lists trade notes -> must be empty
    list_b = client.get("/api/notes/trades", headers=user_b_headers)
    assert list_b.status_code == 200
    assert list_b.json()["notes"] == []
    assert list_b.json()["notes_map"] == {}

    # User B attempts to delete User A's note -> must 404
    del_b = client.delete(f"/api/notes/trades/{note_a['id']}", headers=user_b_headers)
    assert del_b.status_code == 404

    # User A still has their note
    list_a = client.get("/api/notes/trades", headers=auth_headers)
    assert list_a.status_code == 200
    assert "OPTIONS:101" in list_a.json()["notes_map"]


def test_daily_reflections_backlinks_and_isolation(db, test_user, auth_headers):
    """Daily reflections extract #tags & [[links]], compute backlinks, and isolate per user."""
    client = TestClient(app)
    _, user_b_headers = _make_user_and_headers(db, "isolated_ref_b@test.com")

    # User A adds a trade note referencing [[2026-12-07]] and #dip-buy
    client.put(
        "/api/notes/trades/OPTIONS/202",
        headers=auth_headers,
        json={
            "symbol": "BANKNIFTY52000CE",
            "note_text": "Clean bounce on [[NIFTY]] strength [[2026-12-07]] #dip-buy",
            "emotion_tag": "PATIENT",
        },
    )

    # User A creates a daily reflection on 2026-12-07
    put_ref = client.put(
        "/api/notes/reflections/2026-12-07",
        headers=auth_headers,
        json={
            "title": "Market Review — NIFTY Range Day",
            "content": "Stuck to rules on [[NIFTY]] and [[BANKNIFTY52000CE]]. #dip-buy #1510-exit",
            "mood_or_discipline_tag": "Disciplined",
        },
    )
    assert put_ref.status_code == 200
    ref_data = put_ref.json()["reflection"]
    assert "#dip-buy" in ref_data["tags"]
    assert "#1510-exit" in ref_data["tags"]
    assert "NIFTY" in ref_data["links"]

    # Fetch 2026-12-07 reflection -> backlinks must include trade note 202
    get_ref = client.get("/api/notes/reflections/2026-12-07", headers=auth_headers)
    assert get_ref.status_code == 200
    body = get_ref.json()
    assert body["reflection"]["title"] == "Market Review — NIFTY Range Day"
    assert any(n["trade_ref_id"] == "202" for n in body["backlinks"]["trade_notes"])

    # /api/notes/backlinks?target=NIFTY returns both trade note and reflection
    bl_nifty = client.get("/api/notes/backlinks?target=NIFTY", headers=auth_headers)
    assert bl_nifty.status_code == 200
    assert len(bl_nifty.json()["trade_notes"]) >= 1
    assert len(bl_nifty.json()["reflections"]) >= 1

    # /api/notes/backlinks?target=%23dip-buy returns #dip-buy matches
    bl_tag = client.get("/api/notes/backlinks?target=%23dip-buy", headers=auth_headers)
    assert bl_tag.status_code == 200
    assert len(bl_tag.json()["trade_notes"]) >= 1
    assert len(bl_tag.json()["reflections"]) >= 1

    # User B must not see User A's reflection or backlinks
    get_ref_b = client.get("/api/notes/reflections/2026-12-07", headers=user_b_headers)
    assert get_ref_b.status_code == 200
    assert get_ref_b.json()["reflection"] is None
    assert get_ref_b.json()["backlinks"]["trade_notes"] == []
    assert client.get("/api/notes/backlinks?target=NIFTY", headers=user_b_headers).json()["reflections"] == []

    # Analytics endpoint works & isolates per user
    an_a = client.get("/api/notes/analytics", headers=auth_headers)
    assert an_a.status_code == 200
    assert an_a.json()["total_notes"] >= 1
    assert any(row["tag"] == "#dip-buy" for row in an_a.json()["by_tag"])
    assert any(row["emotion"] == "PATIENT" for row in an_a.json()["by_emotion"])

    an_b = client.get("/api/notes/analytics", headers=user_b_headers)
    assert an_b.status_code == 200
    assert an_b.json()["total_notes"] == 0


def test_demo_login_and_learning_state_require_auth():
    """Passwordless /demo-login is disabled (403) and /learning-state requires JWT (401)."""
    client = TestClient(app)
    res_demo = client.post("/api/auth/demo-login")
    assert res_demo.status_code == 403
    res_learn = client.get("/api/autopilot/learning-state")
    assert res_learn.status_code == 401
