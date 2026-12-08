"""Unit and integration tests for Options Trading Desk."""
import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.options_engine import (
    OptionsEngine,
    black_scholes_price,
    calculate_greeks,
    SUPPORTED_UNDERLYINGS
)
from backend.app.models.options_models import OptionsPortfolio, OptionPosition, OptionTrade
from backend.app.models.user import User


def test_black_scholes_and_greeks():
    """Verify Black-Scholes price and Greeks for Call and Put."""
    spot = 24000.0
    strike = 24000.0
    t_years = 4 / 365.0
    r = 0.07
    sigma = 0.14

    # ATM Call & Put prices should be positive and reasonable (~₹60-120)
    ce_price = black_scholes_price(spot, strike, t_years, r, sigma, "CE")
    pe_price = black_scholes_price(spot, strike, t_years, r, sigma, "PE")

    assert ce_price > 10.0
    assert pe_price > 10.0

    # Greeks
    ce_greeks = calculate_greeks(spot, strike, t_years, r, sigma, "CE")
    pe_greeks = calculate_greeks(spot, strike, t_years, r, sigma, "PE")

    # ATM Call delta should be around ~0.5, Put delta around ~ -0.5
    assert 0.40 <= ce_greeks["delta"] <= 0.60
    assert -0.60 <= pe_greeks["delta"] <= -0.40

    # Theta should be negative (decaying with time)
    assert ce_greeks["theta"] < 0
    assert pe_greeks["theta"] < 0


def test_option_chain_structure_and_multi_underlyings():
    """Verify option chain generates spot, ATM strike, and 11 strike rungs across NIFTY and stocks."""
    # NIFTY Index
    chain_nifty = OptionsEngine.get_option_chain("NIFTY")
    assert chain_nifty["underlying"] == "NIFTY"
    assert chain_nifty["spot_price"] > 10000
    assert chain_nifty["lot_size"] == 25
    assert len(chain_nifty["strikes"]) == 11

    # Stock option (e.g. RELIANCE)
    chain_rel = OptionsEngine.get_option_chain("RELIANCE")
    assert chain_rel["underlying"] == "RELIANCE"
    assert chain_rel["lot_size"] == 250
    assert len(chain_rel["strikes"]) == 11
    assert chain_rel["strikes"][5]["is_atm"] is True


def test_options_portfolio_and_order_execution(db, test_user):
    """Verify order execution, margin check, and risk stops."""
    OptionsEngine._prescan_cache = None
    OptionsEngine._prescan_ts = 0.0
    portfolio = OptionsEngine.get_or_create_portfolio(db, test_user.id)
    assert portfolio.cash_balance == 5000.00
    assert portfolio.is_autopilot_enabled is True

    chain = OptionsEngine.get_option_chain("NIFTY")
    strike_item = next(s for s in chain["strikes"] if s["ce"]["margin_required"] <= 4500.0)
    strike = strike_item["strike"]
    expiry = chain["expiry_date"]
    ce_sym = strike_item["ce"]["symbol"]

    # 1. Place valid order
    res = OptionsEngine.place_order(
        db=db,
        user_id=test_user.id,
        symbol=ce_sym,
        strike_price=strike,
        option_type="CE",
        expiry_date=expiry,
        quantity=25,
        underlying="NIFTY"
    )

    assert res["status"] == "SUCCESS"
    pos_data = res["position"]
    assert pos_data["stop_loss_premium"] < pos_data["entry_premium"]
    assert pos_data["target_premium"] > pos_data["entry_premium"]

    # 2. Portfolio balance should be deducted (margin + statutory fees)
    db.refresh(portfolio)
    assert portfolio.cash_balance < 5000.00
    assert portfolio.total_fees >= 20.0

    # 3. Reject second concurrent position (strict 1-position discipline)
    with pytest.raises(ValueError, match="Active option position already open"):
        OptionsEngine.place_order(
            db=db,
            user_id=test_user.id,
            symbol=ce_sym,
            strike_price=strike,
            option_type="CE",
            expiry_date=expiry,
            quantity=25,
            underlying="NIFTY"
        )

    # 4. Square off position
    pos_id = pos_data["id"]
    exit_res = OptionsEngine.square_off_position(db, pos_id, exit_reason="MANUAL_EXIT")
    assert exit_res["status"] == "SUCCESS"
    assert "MANUAL_EXIT" in exit_res["exit_reason"]

    # Check position is closed and trade recorded
    db.expire_all()
    db.refresh(portfolio)
    trades = db.query(OptionTrade).filter(OptionTrade.portfolio_id == portfolio.id).all()
    assert len(trades) >= 1
    assert any(t.symbol == pos_data["symbol"] for t in trades)
    assert portfolio.total_fees >= 40.0  # entry + exit brokerage + statutory levies


def test_autonomous_options_cycle(db, test_user):
    """Verify autonomous options scanning and execution."""
    OptionsEngine._prescan_cache = None
    OptionsEngine._prescan_ts = 0.0
    portfolio = OptionsEngine.get_or_create_portfolio(db, test_user.id)
    assert portfolio.is_autopilot_enabled is True

    # Run single cycle
    res = OptionsEngine.autonomous_options_cycle(db, test_user.id)
    assert "status" in res
    assert res["status"] in ("ENTERED", "NO_SETUP", "POSITION_HELD", "CUTOFF_PASSED")


def test_options_api_endpoints(auth_headers):
    """Verify options REST API routes with test client."""
    client = TestClient(app)

    # 1. Underlyings list endpoint
    res_under = client.get("/api/options/underlyings")
    assert res_under.status_code == 200
    under_list = res_under.json()
    assert len(under_list) >= 8
    symbols = [u["symbol"] for u in under_list]
    assert "NIFTY" in symbols
    assert "RELIANCE" in symbols
    assert "TCS" in symbols
    assert "ITC" not in symbols

    # 2. Option Chain endpoint with underlying
    res_chain = client.get("/api/options/chain?underlying=RELIANCE")
    assert res_chain.status_code == 200
    chain_json = res_chain.json()
    assert chain_json["underlying"] == "RELIANCE"
    assert "strikes" in chain_json

    # 3. Options Signal endpoint
    res_sig = client.get("/api/options/signal?underlying=NIFTY")
    assert res_sig.status_code == 200
    assert "bias" in res_sig.json()

    # 4. Portfolio endpoint
    res_port = client.get("/api/options/portfolio", headers=auth_headers)
    assert res_port.status_code == 200
    port_json = res_port.json()
    assert port_json["initial_capital"] == 5000.00
    assert port_json["is_autopilot_enabled"] is True

    # 5. Autopilot toggle endpoint
    res_toggle = client.post("/api/options/autopilot/toggle", headers=auth_headers)
    assert res_toggle.status_code == 200
    assert res_toggle.json()["is_autopilot_enabled"] is False

    # 6. Comparison endpoint
    res_comp = client.get("/api/options/comparison", headers=auth_headers)
    assert res_comp.status_code == 200
    comp_json = res_comp.json()
    assert "equity" in comp_json
    assert "options" in comp_json
    assert "ai_insight_telugu" in comp_json


def test_pcr_and_max_pain():
    """Verify PCR calculation and Institutional Max Pain strike."""
    res = OptionsEngine.calculate_pcr_and_max_pain("NIFTY")
    assert res["underlying"] == "NIFTY"
    assert res["spot_price"] > 10000
    assert res["pcr"] > 0
    assert res["pcr_sentiment"] in ("BULLISH", "BEARISH", "NEUTRAL")
    assert res["max_pain_strike"] > 0
    assert len(res["pain_levels"]) == 11
    assert any(p["is_max_pain"] for p in res["pain_levels"])
    assert "మ్యాక్స్ పెయిన్" in res["ai_interpretation_telugu"]


def test_hedged_spread_execution(db, test_user):
    """Verify 1-Click Hedged Spreads (Bull Call Spread & Bear Put Spread)."""
    # 1. Bull Call Spread
    res = OptionsEngine.execute_hedged_spread(
        db=db,
        user_id=test_user.id,
        underlying="NIFTY",
        spread_type="BULL_CALL_SPREAD"
    )
    assert res["status"] == "SUCCESS"
    assert res["strategy"] == "BULL_CALL_SPREAD"
    assert "BULL CALL SPREAD" in res["position"]["symbol"]
    assert res["position"]["paired_strike"] is not None

    # Verify active position exists and second spread is rejected
    with pytest.raises(ValueError, match="Active position already open"):
        OptionsEngine.execute_hedged_spread(
            db=db,
            user_id=test_user.id,
            underlying="NIFTY",
            spread_type="BEAR_PUT_SPREAD"
        )

    # Clean up position
    OptionsEngine.square_off_position(db, res["position"]["id"], exit_reason="MANUAL_EXIT")


def test_challenge_and_trade_replay(db, test_user):
    """Verify 30-Day ₹5k Compounding Challenge and Tick-by-Tick Trade Replay."""
    # 1. Challenge status
    chall = OptionsEngine.get_challenge_progress(db, test_user.id)
    assert chall["initial_capital"] == 5000.0
    assert chall["target_capital"] == 15000.0
    assert len(chall["stages"]) == 4
    assert len(chall["badges"]) == 4
    assert "₹5,000" in chall["daily_advice_telugu"]

    # 2. Replay for a trade: place an order and square it off to create a trade record
    order_res = OptionsEngine.execute_hedged_spread(
        db=db,
        user_id=test_user.id,
        underlying="NIFTY",
        spread_type="BULL_CALL_SPREAD"
    )
    pos_id = order_res["position"]["id"]
    exit_res = OptionsEngine.square_off_position(db, pos_id, exit_reason="TARGET_HIT")

    OptionsEngine._prescan_cache = None
    OptionsEngine._prescan_ts = 0.0
    portfolio = OptionsEngine.get_or_create_portfolio(db, test_user.id)
    assert len(portfolio.trades) > 0
    last_trade = portfolio.trades[-1]

    replay = OptionsEngine.get_trade_replay(db, last_trade.id)
    assert replay["trade_id"] == last_trade.id
    assert len(replay["trajectory"]) >= 10
    assert replay["trajectory"][0]["step_index"] == 1
    assert "క్రమశిక్షణ" in replay["post_mortem_telugu"] or "విజయవంతమైన" in replay["post_mortem_telugu"]


def test_advanced_api_routes(auth_headers):
    """Verify REST endpoints for PCR, WhatsApp, Broker Bridge, Challenge, and Replay."""
    client = TestClient(app)

    # 1. PCR & Max Pain route
    r_pcr = client.get("/api/options/pcr-maxpain?underlying=BANKNIFTY")
    assert r_pcr.status_code == 200
    assert r_pcr.json()["underlying"] == "BANKNIFTY"

    # 2. Challenge route
    r_chall = client.get("/api/options/challenge", headers=auth_headers)
    assert r_chall.status_code == 200
    assert r_chall.json()["target_capital"] == 15000.0

    # 3. WhatsApp config & test route
    r_wa_conf = client.post("/api/options/whatsapp/configure", json={"phone": "9876543210", "alerts_enabled": True}, headers=auth_headers)
    assert r_wa_conf.status_code == 200
    assert r_wa_conf.json()["whatsapp_phone"] == "9876543210"

    r_wa_test = client.post("/api/options/whatsapp/test", json={"phone": "9876543210"}, headers=auth_headers)
    assert r_wa_test.status_code == 200
    assert "whatsapp_link" in r_wa_test.json()

    # 4. Broker bridge route
    r_brk_conf = client.post("/api/options/broker/configure", json={
        "broker_name": "ZERODHA",
        "broker_api_key": "kite_key_12345",
        "broker_client_code": "AB1234",
        "is_live_broker_routing": False
    }, headers=auth_headers)
    assert r_brk_conf.status_code == 200
    assert r_brk_conf.json()["broker_name"] == "ZERODHA"

    r_brk_test = client.post("/api/options/broker/test-connection", json={
        "broker_name": "ZERODHA",
        "broker_api_key": "kite_key_12345",
        "broker_client_code": "AB1234",
        "is_live_broker_routing": False
    })
    assert r_brk_test.status_code == 200
    assert r_brk_test.json()["status"] == "CONNECTED"


def test_capital_vault_and_transfer_routes(auth_headers):
    """Verify Capital Vault status, strategy toggle (sleep/active), and transfer endpoints."""
    client = TestClient(app)
    # 1. Vault Status
    res_status = client.get("/api/options/vault/status", headers=auth_headers)
    assert res_status.status_code == 200
    status_data = res_status.json()
    assert "main_equity_cash_balance" in status_data
    assert "options_cash_balance" in status_data
    assert "strategies" in status_data
    assert status_data["strategies"]["option_1_vault"]["status"] == "ACTIVE"
    assert status_data["strategies"]["option_2_dynamic_spreads"]["status"] == "SLEEP"
    assert status_data["strategies"]["option_3_bluechip_swing"]["status"] == "SLEEP"

    # 2. Toggle Strategy (Wake up and Put to Sleep)
    res_toggle = client.post("/api/options/vault/strategy/toggle", json={
        "strategy_key": "dynamic_spreads",
        "enabled": True
    }, headers=auth_headers)
    assert res_toggle.status_code == 200
    assert res_toggle.json()["status"] == "ACTIVE"

    # Put back to sleep
    res_sleep = client.post("/api/options/vault/strategy/toggle", json={
        "strategy_key": "dynamic_spreads",
        "enabled": False
    }, headers=auth_headers)
    assert res_sleep.status_code == 200
    assert res_sleep.json()["status"] == "SLEEP"

    # 3. Vault Transfer route
    res_transfer = client.post("/api/options/vault/transfer", json={
        "amount": 500.0,
        "from_desk": "OPTIONS",
        "to_desk": "VAULT",
        "pin": "7981",
        "note": "Test Vault Sweep"
    }, headers=auth_headers)
    assert res_transfer.status_code == 200
    assert res_transfer.json()["success"] is True
    assert res_transfer.json()["transferred_amount"] == 500.0

    # 4. Vault Undo route
    res_undo = client.post("/api/options/vault/undo", headers=auth_headers)
    assert res_undo.status_code == 200
    assert res_undo.json()["success"] is True
    assert res_undo.json()["undone_amount"] == 500.0

    # 5. Indian F&O Taxes & Cutoffs Breakdown route
    res_taxes = client.get("/api/options/taxes", headers=auth_headers)
    assert res_taxes.status_code == 200
    tax_data = res_taxes.json()
    assert "summary" in tax_data
    assert "reality_check" in tax_data
    assert "trade_slips" in tax_data
    assert "total_charges_and_taxes" in tax_data["summary"]
    assert "net_take_home_profit" in tax_data["summary"]


def test_options_post_exit_cooldown_and_underlying_block(db, test_user):
    """Ensure AutoPilot waits 5 min after any exit and excludes the exited underlying for 30 min."""
    from datetime import datetime, timedelta
    from unittest.mock import patch

    OptionsEngine._prescan_cache = None
    OptionsEngine._prescan_ts = 0.0
    portfolio = OptionsEngine.get_or_create_portfolio(db, test_user.id)
    now_utc = datetime.utcnow()

    # Record a fresh MANUAL_EXIT 30 seconds ago on TCS2500PE
    trade = OptionTrade(
        portfolio_id=portfolio.id,
        symbol="TCS2500PE",
        underlying="TCS",
        strike_price=2500.0,
        option_type="PE",
        expiry_date="03-DEC-2026",
        lot_size=175,
        quantity=175,
        entry_premium=3.19,
        exit_premium=3.61,
        realized_pnl=16.0,
        return_pct=13.2,
        fees=57.5,
        entry_time=now_utc - timedelta(minutes=5),
        exit_time=now_utc - timedelta(seconds=30),
        exit_reason="MANUAL_EXIT",
        trade_notes="Test manual exit",
    )
    db.add(trade)
    db.commit()

    # Force in-market IST time (11:00 AM IST = 05:30 UTC)
    mock_now_utc = now_utc
    with patch("backend.app.services.options_engine.to_ist_datetime", return_value=datetime(2026, 12, 2, 11, 0, 0)), \
         patch("backend.app.services.options_engine.datetime") as mock_dt:
        mock_dt.utcnow.return_value = mock_now_utc
        res = OptionsEngine.autonomous_options_cycle(db, test_user.id)
    assert res["status"] == "COOLDOWN"

    # Move exit back 2 minutes (past 45s global cooldown, inside 5-min underlying block)
    trade.exit_time = now_utc - timedelta(minutes=2)
    db.commit()

    with patch("backend.app.services.options_engine.OptionsEngine.evaluate_ai_signal") as mock_sig:
        mock_sig.side_effect = lambda sym: {
            "underlying": sym,
            "spot_price": 2500.0,
            "change_pct": -1.5,
            "bias": "BEARISH",
            "confidence_pct": 85.0,
            "recommended_strike": 2500,
            "recommended_type": "PE",
            "recommended_symbol": f"{sym}2500PE",
            "reason": "Test signal",
        }
        # Direct scan excluding TCS must not pick TCS
        picked = OptionsEngine.scan_all_options_opportunities(excluded_underlyings={"TCS"})
        assert picked is not None
        assert picked["underlying"] != "TCS"

        # Cycle should also exclude TCS when scanning
        with patch("backend.app.services.options_engine.to_ist_datetime", return_value=datetime(2026, 12, 2, 11, 0, 0)), \
             patch("backend.app.services.options_engine.datetime") as mock_dt, \
             patch("backend.app.services.options_engine.OptionsEngine.place_order") as mock_place:
            mock_dt.utcnow.return_value = mock_now_utc
            mock_place.return_value = {"message": "Entered", "symbol": "RELIANCE1340PE"}
            res2 = OptionsEngine.autonomous_options_cycle(db, test_user.id)
        assert res2["status"] == "ENTERED"
        assert mock_place.call_args.kwargs["underlying"] != "TCS"


def test_options_adaptive_sl_wait_and_chart_endpoint(db, test_user, auth_headers):
    """Verify mild SL dip waits adaptive window for bounce while deep/sustained breach exits, plus chart API."""
    from datetime import datetime
    from unittest.mock import patch

    OptionsEngine._prescan_cache = None
    OptionsEngine._prescan_ts = 0.0
    portfolio = OptionsEngine.get_or_create_portfolio(db, test_user.id)
    pos = OptionPosition(
        portfolio_id=portfolio.id,
        symbol="NIFTY25600CE",
        underlying="NIFTY",
        strike_price=25600.0,
        option_type="CE",
        expiry_date="03-DEC-2026",
        lot_size=25,
        quantity=25,
        entry_premium=100.0,
        current_premium=100.0,
        peak_premium=100.0,
        stop_loss_premium=80.0,
        target_premium=140.0,
        trailing_stop_premium=80.0,
        is_open=True,
    )
    db.add(pos)
    db.commit()
    OptionsEngine._sl_breach_state.pop(pos.id, None)

    with patch("backend.app.services.options_engine.OptionsEngine.get_underlying_spot", return_value=(25550.0, -0.3)), \
         patch("backend.app.services.options_engine.black_scholes_price", return_value=77.0), \
         patch("backend.app.services.options_engine.to_ist_datetime", return_value=datetime(2026, 12, 2, 11, 0, 0)):
        # Tick 1 & Tick 2 mild -23% breach in calm market: wait for bounce
        a1 = OptionsEngine.update_positions_and_check_risk(db, test_user.id)
        db.refresh(pos)
        assert a1 == [] and pos.is_open is True

        a2 = OptionsEngine.update_positions_and_check_risk(db, test_user.id)
        db.refresh(pos)
        assert a2 == [] and pos.is_open is True

        # Tick 3 before 180s wait elapses: still holds position
        a2_early = OptionsEngine.update_positions_and_check_risk(db, test_user.id)
        db.refresh(pos)
        assert a2_early == [] and pos.is_open is True

        # After 180s recovery window elapses with sustained breach: exit confirmed
        OptionsEngine._sl_breach_state[pos.id]["first_ts"] -= 185.0
        a3 = OptionsEngine.update_positions_and_check_risk(db, test_user.id)
        db.refresh(pos)
        assert len(a3) == 1 and a3[0]["action"] == "STOP_LOSS"
        assert pos.is_open is False

    # Verify /api/options/chart endpoint returns candles + day low/high range
    client = TestClient(app)
    res_chart = client.get("/api/options/chart?underlying=NIFTY&timeframe=5m", headers=auth_headers)
    assert res_chart.status_code == 200
    c_json = res_chart.json()
    assert c_json["underlying"] == "NIFTY"
    assert c_json["spot_day_low"] <= c_json["spot_day_high"]
    assert "ce_summary" in c_json and "pe_summary" in c_json
    assert len(c_json["candles"]) >= 8

    # Verify scan rejects low-premium (< ₹3.00) junk contracts
    with patch("backend.app.services.options_engine.OptionsEngine.evaluate_ai_signal") as mock_sig, \
         patch("backend.app.services.options_engine.black_scholes_price", return_value=1.20):
        mock_sig.return_value = {
            "underlying": "SBIN",
            "spot_price": 1130.0,
            "change_pct": -1.5,
            "bias": "BEARISH",
            "confidence_pct": 85.0,
            "recommended_strike": 1130,
            "recommended_type": "PE",
            "recommended_symbol": "SBIN1130PE",
            "reason": "Low premium test",
        }
        assert OptionsEngine.scan_all_options_opportunities() is None


def test_dip_scanner_and_peak_rejection(auth_headers):
    """Verify /api/options/dip-picks ranking and AutoPilot rejecting PEAK_CAUTION while picking LEAST_DIP_BUY."""
    from unittest.mock import patch

    client = TestClient(app)
    res_picks = client.get("/api/options/dip-picks?timeframe=5m", headers=auth_headers)
    assert res_picks.status_code == 200
    body = res_picks.json()
    assert "picks" in body and len(body["picks"]) > 0
    for p in body["picks"]:
        assert p["day_low"] <= p["current_premium"] <= p["day_high"]
        assert p["underlying"] != "ITC"
        assert 0.0 <= p["range_pct"] <= 100.0
        assert p["dip_zone"] in ("LEAST_DIP_BUY", "VALUE_PULLBACK", "MID_MOMENTUM", "PEAK_CAUTION")

    # Mock chart & signals so SBIN CE is at 95% peak (must be rejected) while INFY PE is at 15% dip + bouncing (must be picked)
    def fake_chart(sym, timeframe="5m", limit=50):
        is_sbin = sym == "SBIN"
        return {
            "underlying": sym,
            "underlying_name": sym,
            "timeframe": timeframe,
            "atm_strike": 1000,
            "spot_current": 1000.0,
            "spot_change_pct": 1.4 if is_sbin else -0.4,
            "spot_day_low": 985.0,
            "spot_day_high": 1005.0,
            "spot_range_pct": 75.0,
            "buy_zone": "MID_RANGE",
            "ce_summary": {
                "symbol": f"{sym}1000CE",
                "day_low": 3.0,
                "current": 9.5 if is_sbin else 6.0,
                "day_high": 10.0,
                "projected_max": 13.3,
                "stop_loss": 7.6,
            },
            "pe_summary": {
                "symbol": f"{sym}1000PE",
                "day_low": 3.0,
                "current": 3.8 if sym == "INFY" else 8.0,
                "day_high": 9.0,
                "projected_max": 12.6,
                "stop_loss": 3.04,
            },
            "candles": [
                {"ce_open": 6.0, "ce_close": 6.1, "pe_open": 4.2, "pe_close": 3.6},
                {"ce_open": 9.6, "ce_close": 9.5, "pe_open": 3.5, "pe_close": 3.8},
            ],
        }

    def fake_signal(sym):
        if sym == "SBIN":
            return {
                "underlying": "SBIN",
                "spot_price": 1000.0,
                "change_pct": 1.4,
                "bias": "BULLISH",
                "confidence_pct": 85.0,
                "recommended_strike": 1000,
                "recommended_type": "CE",
                "recommended_symbol": "SBIN1000CE",
                "reason": "Near peak",
            }
        return {
            "underlying": sym,
            "spot_price": 1000.0,
            "change_pct": -0.4,
            "bias": "BEARISH",
            "confidence_pct": 60.0,
            "recommended_strike": 1000,
            "recommended_type": "PE",
            "recommended_symbol": f"{sym}1000PE",
            "reason": "Dip setup",
        }

    with patch("backend.app.services.options_engine.OptionsEngine.get_options_chart_data", side_effect=fake_chart), \
         patch("backend.app.services.options_engine.OptionsEngine.evaluate_ai_signal", side_effect=fake_signal), \
         patch("backend.app.services.options_engine.black_scholes_price", return_value=5.0):
        picked = OptionsEngine.scan_all_options_opportunities()
        assert picked is not None
        assert picked["underlying"] == "INFY"
        assert picked["recommended_type"] == "PE"
        assert picked["dip_zone"] == "LEAST_DIP_BUY"







