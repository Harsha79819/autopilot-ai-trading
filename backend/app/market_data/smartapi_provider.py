"""Angel One SmartAPI Real-Time Live Market Data Provider with WebSocket Streaming."""
import logging
import time
import threading
from datetime import datetime
from typing import List, Dict, Optional, Any, Set
import httpx
import pyotp

from backend.app.market_data.base import MarketDataProvider
from backend.app.market_data.live_nse_provider import LiveNseMarketDataProvider
from backend.app.schemas.market import Tick, Candle, Quote
from backend.app.scanner.universe import NSE_STOCKS, UNIVERSE_SYMBOLS
from backend.app.config import settings

logger = logging.getLogger("autopilot.smartapi")

try:
    from SmartApi.smartWebSocketV2 import SmartWebSocketV2
except ImportError:
    SmartWebSocketV2 = None


class AngelOneSmartApiProvider(MarketDataProvider):
    """
    Primary Live Market Data Provider using Angel One SmartAPI.
    Authenticates securely with API_KEY, CLIENT_CODE, MPIN, and TOTP_TOKEN.
    Features SmartWebSocketV2 streaming client with in-memory caching and auto-reconnect.
    Seamlessly delegates to LiveNseMarketDataProvider if credentials are not configured
    or if API connection fails.
    """

    BASE_URL = "https://apiconnect.angelone.in"
    INDEX_TOKENS: Dict[str, tuple] = {
        "NIFTY": ("NSE", "99926000"),
        "BANKNIFTY": ("NSE", "99926009"),
        "FINNIFTY": ("NSE", "99926037"),
        "MIDCPNIFTY": ("NSE", "99926074"),
        "NIFTYNXT50": ("NSE", "99926013"),
        "SENSEX": ("BSE", "99919000"),
    }

    def __init__(self):
        self.provider_name = "Angel One SmartAPI"
        self._fallback_provider = LiveNseMarketDataProvider()
        self._api_key = settings.ANGEL_ONE_API_KEY.strip()
        self._client_code = settings.ANGEL_ONE_CLIENT_CODE.strip()
        self._mpin = settings.ANGEL_ONE_MPIN.strip()
        self._totp_token = settings.ANGEL_ONE_TOTP_TOKEN.strip()

        self._jwt_token: Optional[str] = None
        self._feed_token: Optional[str] = None
        self._token_expiry_time: float = 0.0
        self._is_active: bool = False
        self._last_error: Optional[str] = None

        # In-memory quote streaming dictionary: {symbol: Quote}
        self._stream_quotes: Dict[str, Quote] = {}
        self._stream_quotes_lock = threading.Lock()
        self._token_to_symbol: Dict[str, str] = {
            meta["smartapi_token"]: sym
            for sym, meta in NSE_STOCKS.items()
            if "smartapi_token" in meta and meta["smartapi_token"]
        }

        # WebSocket streaming state
        self._sws: Optional[Any] = None
        self._ws_thread: Optional[threading.Thread] = None
        self._stop_ws = False
        self._subscribed_tokens: Set[str] = set()

        missing = [
            name
            for name, val in [
                ("ANGEL_ONE_API_KEY", self._api_key),
                ("ANGEL_ONE_CLIENT_CODE", self._client_code),
                ("ANGEL_ONE_MPIN", self._mpin),
                ("ANGEL_ONE_TOTP_TOKEN", self._totp_token),
            ]
            if not val
        ]
        if not missing:
            def _bg_connect():
                if self._try_login():
                    self._start_streaming_worker()
            threading.Thread(target=_bg_connect, daemon=True, name="SmartAPI-Init").start()
        else:
            self._last_error = f"missing_env_vars: {', '.join(missing)}"
            logger.info("Angel One SmartAPI credentials not provided in .env. Using fallback live NSE feed.")

    def _try_login(self) -> bool:
        """Attempt login using official SmartConnect / loginByPassword with TOTP and MPIN."""
        try:
            totp_code = pyotp.TOTP(self._totp_token).now()
            try:
                from SmartApi import SmartConnect
                sc = SmartConnect(api_key=self._api_key)
                data = sc.generateSession(self._client_code, self._mpin, totp_code)
                if isinstance(data, dict) and data.get("status") is True and "data" in data:
                    raw_jwt = data["data"].get("jwtToken") or ""
                    self._jwt_token = raw_jwt.replace("Bearer ", "") if raw_jwt.startswith("Bearer ") else raw_jwt
                    self._feed_token = data["data"].get("feedToken")
                    self._token_expiry_time = time.time() + 3600 * 8
                    self._is_active = True
                    self._last_error = None
                    logger.info(f"Successfully authenticated with Angel One SmartAPI for user {self._client_code}.")
                    return True
                elif isinstance(data, dict):
                    self._last_error = f"smartconnect_error: {data.get('message') or data.get('errorcode') or 'unknown'}"
            except Exception as sc_err:
                self._last_error = f"smartconnect_exc: {sc_err}"

            headers = {
                "Content-Type": "application/json",
                "Accept": "application/json",
                "X-UserType": "USER",
                "X-SourceID": "WEB",
                "X-ClientLocalIP": "127.0.0.1",
                "X-ClientPublicIP": "127.0.0.1",
                "X-MACAddress": "fe80::1",
                "X-PrivateKey": self._api_key
            }
            payload = {
                "clientcode": self._client_code,
                "password": self._mpin,
                "totp": totp_code
            }

            resp = httpx.post(
                f"{self.BASE_URL}/rest/auth/angelbroking/user/v1/loginByPassword",
                headers=headers,
                json=payload,
                timeout=10.0
            )

            data = resp.json()
            if data.get("status") is True and "data" in data:
                self._jwt_token = data["data"].get("jwtToken")
                self._feed_token = data["data"].get("feedToken")
                self._token_expiry_time = time.time() + 3600 * 8  # 8 hours
                self._is_active = True
                self._last_error = None
                logger.info(f"Successfully authenticated with Angel One SmartAPI for user {self._client_code}.")
                return True
            else:
                self._last_error = f"login_rejected: {data.get('message') or data.get('errorcode') or resp.status_code}"
                logger.warning(f"Angel One SmartAPI login returned: {data.get('message')}. Falling back to live NSE feed.")
                return False
        except Exception as e:
            self._last_error = f"login_exception: {e}"
            logger.warning(f"Angel One SmartAPI login failed: {e}. Falling back to live NSE feed.")
            return False

    def is_configured(self) -> bool:
        return self._is_active and bool(self._jwt_token)

    def _get_subscription_tokens(self) -> List[str]:
        """Collect tokens for affordable symbols + open positions (max ~50)."""
        tokens = set()
        open_syms = set()
        available_cash = 500.0
        try:
            from backend.app.database import SessionLocal
            from backend.app.models.user import User
            from backend.app.models.position import Position
            db = SessionLocal()
            user = db.query(User).filter(User.is_active == True).first()
            if user and user.portfolio:
                available_cash = user.portfolio.cash_balance
                positions = db.query(Position).filter(Position.portfolio_id == user.portfolio.id).all()
                for p in positions:
                    open_syms.add(p.symbol)
            db.close()
        except Exception:
            pass

        for sym, meta in NSE_STOCKS.items():
            tok = meta.get("smartapi_token")
            if not tok:
                continue
            base_p = meta.get("base_price", 99999.0)
            if base_p <= available_cash or sym in open_syms:
                tokens.add(tok)

        # Fallback to at least top symbols
        if not tokens:
            for s in UNIVERSE_SYMBOLS[:10]:
                tok = NSE_STOCKS.get(s, {}).get("smartapi_token")
                if tok:
                    tokens.add(tok)

        return list(tokens)[:50]

    def _start_streaming_worker(self):
        """Start WebSocket worker thread with exponential backoff auto-reconnect."""
        if not SmartWebSocketV2:
            logger.warning("smartapi-python SmartWebSocketV2 not available. Falling back to REST quotes.")
            return

        self._stop_ws = False
        self._ws_thread = threading.Thread(target=self._run_ws_loop, daemon=True)
        self._ws_thread.start()

    def _run_ws_loop(self):
        """WebSocket loop with exponential backoff."""
        backoff = 2.0
        max_backoff = 60.0

        while not self._stop_ws:
            if not self.is_configured():
                time.sleep(5)
                continue

            try:
                tokens = self._get_subscription_tokens()
                if not tokens:
                    time.sleep(5)
                    continue

                logger.info(f"Initializing SmartWebSocketV2 streaming for {len(tokens)} tokens...")
                self._sws = SmartWebSocketV2(
                    auth_token=self._jwt_token,
                    api_key=self._api_key,
                    client_code=self._client_code,
                    feed_token=self._feed_token
                )

                def on_data(wsapp, data):
                    try:
                        self._handle_ws_data(data)
                    except Exception as err:
                        logger.debug(f"Error handling SmartAPI WS data: {err}")

                def on_open(wsapp):
                    logger.info("SmartWebSocketV2 connection opened. Subscribing to tokens...")
                    token_list = [{"exchangeType": 1, "tokens": tokens}]  # 1 = NSE_CM
                    # Mode 2 = Quote
                    self._sws.subscribe("autopilot_stream", 2, token_list)
                    self._subscribed_tokens = set(tokens)

                def on_error(wsapp, error):
                    logger.warning(f"SmartWebSocketV2 error: {error}")

                def on_close(wsapp):
                    logger.info("SmartWebSocketV2 connection closed.")

                self._sws.on_data = on_data
                self._sws.on_open = on_open
                self._sws.on_error = on_error
                self._sws.on_close = on_close

                # Connect blocks until disconnection
                self._sws.connect()
                backoff = 2.0  # Reset backoff on clean run

            except Exception as e:
                logger.warning(f"SmartWebSocketV2 connection failed: {e}. Retrying in {backoff}s...")
                time.sleep(backoff)
                backoff = min(backoff * 2.0, max_backoff)

    def _handle_ws_data(self, data: dict):
        """Parse incoming quote data from SmartWebSocketV2 into internal Quote format."""
        if not isinstance(data, dict):
            return

        token = str(data.get("token", ""))
        symbol = self._token_to_symbol.get(token)
        if not symbol:
            return

        # Parse LTP & OHLC (check each field independently so rupee fields are never divided by 100)
        base_ref = float(NSE_STOCKS.get(symbol, {}).get("base_price", 100.0) or 100.0)
        paise_threshold = max(base_ref * 15.0, 1000.0)
        ltp = float(data.get("last_traded_price", 0.0))
        if ltp > paise_threshold:
            ltp = ltp / 100.0

        if ltp <= 0:
            return

        open_p = float(data.get("open_price", ltp))
        if open_p > paise_threshold:
            open_p = open_p / 100.0
        if open_p <= 0 or open_p < ltp * 0.5 or open_p > ltp * 2.0:
            open_p = ltp

        high_p = float(data.get("high_price", ltp))
        if high_p > paise_threshold:
            high_p = high_p / 100.0
        if high_p < ltp * 0.5 or high_p > ltp * 2.0:
            high_p = ltp

        low_p = float(data.get("low_price", ltp))
        if low_p > paise_threshold:
            low_p = low_p / 100.0
        if low_p <= 0 or low_p < ltp * 0.5 or low_p > ltp * 2.0:
            low_p = ltp

        prev_close = float(data.get("close_price", open_p))
        if prev_close > paise_threshold:
            prev_close = prev_close / 100.0
        if prev_close <= 0 or prev_close < ltp * 0.5 or prev_close > ltp * 2.0:
            prev_close = open_p

        volume = int(data.get("volume_trade_for_the_day", 100000))

        quote = self._fallback_provider._build_quote(
            symbol=symbol,
            price=ltp,
            open_p=open_p,
            high_p=high_p,
            low_p=low_p,
            volume=volume,
            prev_close=prev_close
        )

        with self._stream_quotes_lock:
            self._stream_quotes[symbol] = quote
            if not hasattr(self, "_ws_last_tick_ts"):
                self._ws_last_tick_ts: Dict[str, float] = {}
            self._ws_last_tick_ts[symbol] = time.time()

    def get_provider_name(self) -> str:
        if self.is_configured():
            return "Angel One SmartAPI (Live NSE Stream)"
        return self._fallback_provider.get_provider_name()

    def is_demo(self) -> bool:
        return False

    @property
    def data_delay_seconds(self) -> int:
        if self.is_configured():
            return 0
        return self._fallback_provider.data_delay_seconds

    @property
    def is_realtime(self) -> bool:
        if self.is_configured():
            return True
        return self._fallback_provider.is_realtime

    def is_market_open(self) -> bool:
        return self._fallback_provider.is_market_open()

    def get_quote(self, symbol: str) -> Quote:
        clean_sym = symbol.upper().replace(".NS", "")
        is_index = clean_sym in self.INDEX_TOKENS
        if not hasattr(self, "_index_quote_ts"):
            self._index_quote_ts: Dict[str, float] = {}
        if not hasattr(self, "_ws_last_tick_ts"):
            self._ws_last_tick_ts: Dict[str, float] = {}

        # Read from in-memory stream dictionary if fresh (indices every 3s; stocks if WS ticked within 10s or REST within 5s)
        now_t = time.time()
        with self._stream_quotes_lock:
            if clean_sym in self._stream_quotes:
                if is_index:
                    if (now_t - self._index_quote_ts.get(clean_sym, 0.0)) < 3.0:
                        return self._stream_quotes[clean_sym]
                else:
                    last_fresh = max(
                        self._ws_last_tick_ts.get(clean_sym, 0.0),
                        self._index_quote_ts.get(clean_sym, 0.0),
                    )
                    if (now_t - last_fresh) < 5.0:
                        return self._stream_quotes[clean_sym]

        if not self.is_configured():
            return self._fallback_provider.get_quote(symbol)

        exchange = "NSE"
        token = NSE_STOCKS.get(clean_sym, {}).get("smartapi_token")
        if not token and clean_sym in self.INDEX_TOKENS:
            exchange, token = self.INDEX_TOKENS[clean_sym]
        if not token:
            return self._fallback_provider.get_quote(symbol)

        # Fallback to single REST quote if not yet in streaming cache
        try:
            headers = {
                "Content-Type": "application/json",
                "Accept": "application/json",
                "X-UserType": "USER",
                "X-SourceID": "WEB",
                "X-ClientLocalIP": "127.0.0.1",
                "X-ClientPublicIP": "127.0.0.1",
                "X-MACAddress": "fe80::1",
                "X-PrivateKey": self._api_key,
                "Authorization": f"Bearer {self._jwt_token}"
            }
            payload = {
                "mode": "OHLC",
                "exchangeTokens": {
                    exchange: [token]
                }
            }
            resp = httpx.post(
                f"{self.BASE_URL}/rest/secure/angelbroking/market/v1/quote",
                headers=headers,
                json=payload,
                timeout=3.0
            )
            data = resp.json()
            if data.get("status") is True and "fetched" in data.get("data", {}):
                item = data["data"]["fetched"][0]
                ltp = float(item.get("ltp", 0.0))
                if ltp > 0:
                    q = self._fallback_provider._build_quote(
                        symbol=clean_sym,
                        price=ltp,
                        open_p=float(item.get("open", ltp)),
                        high_p=float(item.get("high", ltp)),
                        low_p=float(item.get("low", ltp)),
                        volume=int(item.get("tradeVolume", 100000)),
                        prev_close=float(item.get("close", ltp))
                    )
                    with self._stream_quotes_lock:
                        self._stream_quotes[clean_sym] = q
                        self._index_quote_ts[clean_sym] = time.time()
                    return q
        except Exception as e:
            logger.debug(f"SmartAPI REST quote failed for {symbol}: {e}")

        # Never overwrite an existing live quote with stale base_price fallback if REST momentarily fails
        with self._stream_quotes_lock:
            if clean_sym in self._stream_quotes:
                return self._stream_quotes[clean_sym]

        return self._fallback_provider.get_quote(symbol)

    def get_quotes(self, symbols: List[str]) -> Dict[str, Quote]:
        # Read from in-memory dict with zero network calls per request
        result: Dict[str, Quote] = {}
        for s in symbols:
            clean = s.upper().replace(".NS", "")
            with self._stream_quotes_lock:
                if clean in self._stream_quotes:
                    result[clean] = self._stream_quotes[clean]
                    continue
            result[clean] = self.get_quote(clean)
        return result

    def get_historical_candles(self, symbol: str, timeframe: str = "1m", limit: int = 100) -> List[Candle]:
        sym_clean = symbol.upper().replace(".NS", "")
        if self._is_active and self._jwt_token and time.time() < self._token_expiry_time:
            exchange, token = self.INDEX_TOKENS.get(sym_clean, ("", ""))
            if not token and sym_clean in NSE_STOCKS:
                token = str(NSE_STOCKS[sym_clean].get("smartapi_token") or "")
                exchange = "NSE"
            if token:
                cache_key = f"{sym_clean}:{timeframe}"
                if not hasattr(self, "_smartapi_candle_cache"):
                    self._smartapi_candle_cache: Dict[str, tuple] = {}
                cached = self._smartapi_candle_cache.get(cache_key)
                if cached and (time.time() - cached[0] < 20.0):
                    return cached[1][-limit:]

                interval_map = {"1m": "ONE_MINUTE", "5m": "FIVE_MINUTE", "15m": "FIFTEEN_MINUTE"}
                interval = interval_map.get(timeframe, "FIVE_MINUTE")
                try:
                    from datetime import timedelta
                    from backend.app.market_data.market_calendar import to_ist_datetime
                    now_ist = to_ist_datetime(datetime.utcnow())
                    from_ist = (now_ist - timedelta(days=2 if timeframe != "1m" else 1)).replace(hour=9, minute=15, second=0, microsecond=0)
                    headers = {
                        "Authorization": f"Bearer {self._jwt_token}",
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                        "X-UserType": "USER",
                        "X-SourceID": "WEB",
                        "X-ClientLocalIP": "127.0.0.1",
                        "X-ClientPublicIP": "127.0.0.1",
                        "X-MACAddress": "fe80::1",
                        "X-PrivateKey": self._api_key,
                    }
                    payload = {
                        "exchange": exchange,
                        "symboltoken": token,
                        "interval": interval,
                        "fromdate": from_ist.strftime("%Y-%m-%d %H:%M"),
                        "todate": now_ist.strftime("%Y-%m-%d %H:%M"),
                    }
                    resp = httpx.post(
                        f"{self.BASE_URL}/rest/secure/angelbroking/historical/v1/getCandleData",
                        json=payload,
                        headers=headers,
                        timeout=4.0,
                    )
                    if resp.status_code == 200:
                        body = resp.json()
                        rows = body.get("data") if isinstance(body, dict) and body.get("status") else None
                        if isinstance(rows, list) and rows:
                            candles: List[Candle] = []
                            for r in rows[-limit:]:
                                try:
                                    ts_raw = str(r[0])
                                    dt = datetime.fromisoformat(ts_raw.replace("Z", "+00:00"))
                                    candles.append(Candle(
                                        symbol=sym_clean,
                                        timeframe=timeframe,
                                        timestamp=dt,
                                        open=round(float(r[1]), 2),
                                        high=round(float(r[2]), 2),
                                        low=round(float(r[3]), 2),
                                        close=round(float(r[4]), 2),
                                        volume=int(float(r[5])) if len(r) > 5 else 0,
                                        is_demo=False,
                                    ))
                                except Exception:
                                    continue
                            if candles:
                                self._smartapi_candle_cache[cache_key] = (time.time(), candles)
                                return candles[-limit:]
                except Exception as exc:
                    logger.debug(f"SmartAPI getCandleData failed for {sym_clean}: {exc}")

        return self._fallback_provider.get_historical_candles(symbol, timeframe, limit)

    def generate_next_tick(self, symbol: str) -> Tick:
        quote = self.get_quote(symbol)
        return Tick(
            symbol=quote.symbol,
            price=quote.current_price,
            bid=quote.bid,
            ask=quote.ask,
            volume=quote.volume,
            timestamp=quote.timestamp,
            is_demo=False
        )

    # ── Live Angel One NFO Option LTP Resolver (Real Exchange Option Prices) ──
    NFO_SCRIP_MASTER_URL = "https://margincalculator.angelbroking.com/OpenAPI_File/files/OpenAPIScripMaster.json"
    _NFO_UNDERLYINGS = {
        "NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY",
        "RELIANCE", "TCS", "INFY", "HDFCBANK", "ICICIBANK",
        "SBIN", "KOTAKBANK", "AXISBANK", "BHARTIARTL", "SUNPHARMA",
        "MARUTI", "HCLTECH", "WIPRO", "POWERGRID", "ITC", "LT",
    }

    def _init_nfo_caches(self) -> None:
        if not hasattr(self, "_nfo_lock"):
            self._nfo_lock = threading.Lock()
        if not hasattr(self, "_nfo_loading"):
            self._nfo_loading = False
        if not hasattr(self, "_nfo_master_date"):
            self._nfo_master_date = ""
        if not hasattr(self, "_nfo_tokens"):
            # (underlying, expiry_DDMMMYYYY, int_strike, CE/PE) -> (token, symbol)
            self._nfo_tokens: Dict[tuple, tuple] = {}
        if not hasattr(self, "_nfo_ltp_cache"):
            # (underlying, expiry_DDMMMYYYY, int_strike, CE/PE) -> (ts, ltp)
            self._nfo_ltp_cache: Dict[tuple, tuple] = {}
        if not hasattr(self, "_nfo_last_error"):
            self._nfo_last_error = ""

    def _load_nfo_master_bg(self) -> None:
        """Download & filter Angel One OpenAPIScripMaster.json once per day into a compact NFO option token map."""
        self._init_nfo_caches()
        today_str = time.strftime("%Y-%m-%d")
        with self._nfo_lock:
            if self._nfo_loading or self._nfo_master_date == today_str:
                return
            self._nfo_loading = True

        def _worker() -> None:
            try:
                resp = httpx.get(self.NFO_SCRIP_MASTER_URL, timeout=30.0)
                if resp.status_code != 200:
                    self._nfo_last_error = f"HTTP {resp.status_code}"
                    return
                raw_items = resp.json()
                new_map: Dict[tuple, tuple] = {}
                for item in raw_items:
                    if item.get("exch_seg") != "NFO":
                        continue
                    inst = item.get("instrumenttype")
                    if inst not in ("OPTIDX", "OPTSTK"):
                        continue
                    name = str(item.get("name") or "").upper()
                    if name not in self._NFO_UNDERLYINGS:
                        continue
                    sym = str(item.get("symbol") or "").upper()
                    if sym.endswith("CE"):
                        opt_type = "CE"
                    elif sym.endswith("PE"):
                        opt_type = "PE"
                    else:
                        continue
                    expiry = str(item.get("expiry") or "").upper().replace("-", "").strip()
                    token = str(item.get("token") or "").strip()
                    if not expiry or not token:
                        continue
                    try:
                        # Angel One Scrip Master stores option strike multiplied by 100
                        strike_int = int(round(float(item.get("strike", 0)) / 100.0))
                    except Exception:
                        continue
                    new_map[(name, expiry, strike_int, opt_type)] = (token, sym)
                if new_map:
                    with self._nfo_lock:
                        self._nfo_tokens = new_map
                        self._nfo_master_date = today_str
                        self._nfo_last_error = ""
                    logger.info(f"Loaded {len(new_map)} live NFO option tokens from Angel One Scrip Master.")
            except Exception as exc:
                self._nfo_last_error = str(exc)[:200]
                logger.warning(f"NFO Scrip Master load failed: {exc}")
            finally:
                with self._nfo_lock:
                    self._nfo_loading = False

        threading.Thread(target=_worker, daemon=True, name="nfo-master-loader").start()

    def _resolve_nfo_token(self, underlying: str, strike_price: float, option_type: str, expiry_date: Optional[str] = None) -> Optional[tuple]:
        self._init_nfo_caches()
        today_str = time.strftime("%Y-%m-%d")
        if self._nfo_master_date != today_str:
            self._load_nfo_master_bg()
        with self._nfo_lock:
            if not self._nfo_tokens:
                return None
            u = underlying.upper().strip()
            ot = option_type.upper().strip()
            st = int(round(float(strike_price)))
            exp_clean = str(expiry_date or "").upper().replace("-", "").strip()
            if exp_clean and (u, exp_clean, st, ot) in self._nfo_tokens:
                return self._nfo_tokens[(u, exp_clean, st, ot)]
            # Fallback: pick nearest upcoming expiry matching (underlying, strike, CE/PE)
            from datetime import datetime as _dt
            now_d = _dt.utcnow().date()
            best_key = None
            best_exp = None
            for (k_u, k_exp, k_st, k_ot), val in self._nfo_tokens.items():
                if k_u != u or k_st != st or k_ot != ot:
                    continue
                try:
                    exp_d = _dt.strptime(k_exp, "%d%b%Y").date()
                except Exception:
                    continue
                if exp_d >= now_d and (best_exp is None or exp_d < best_exp):
                    best_exp = exp_d
                    best_key = val
            return best_key

    def get_nfo_option_ltp(
        self,
        underlying: str,
        strike_price: float,
        option_type: str,
        expiry_date: Optional[str] = None,
    ) -> Optional[float]:
        """
        Fetch REAL live NSE NFO option LTP from Angel One SmartAPI.
        Returns None cleanly if unconfigured, token not yet loaded, or API fails (safe fallback to Black-Scholes).
        """
        self._init_nfo_caches()
        if not self.is_configured():
            return None
        resolved = self._resolve_nfo_token(underlying, strike_price, option_type, expiry_date)
        if not resolved:
            return None
        token, _tr_sym = resolved
        # Key cache by unique Angel One NFO token so chart (expiry_date=None) and
        # portfolio/monitor (explicit expiry_date) ALWAYS share the exact same live LTP cache!
        cache_key = token
        now_t = time.time()
        last_good = None
        with self._nfo_lock:
            cached = self._nfo_ltp_cache.get(cache_key)
            if cached:
                last_good = cached
                if (now_t - cached[0]) < 4.0:
                    return cached[1]
        try:
            headers = {
                "Content-Type": "application/json",
                "Accept": "application/json",
                "X-UserType": "USER",
                "X-SourceID": "WEB",
                "X-ClientLocalIP": "127.0.0.1",
                "X-ClientPublicIP": "127.0.0.1",
                "X-MACAddress": "fe80::1",
                "X-PrivateKey": self._api_key,
                "Authorization": f"Bearer {self._jwt_token}",
            }
            payload = {"mode": "FULL", "exchangeTokens": {"NFO": [token]}}
            resp = httpx.post(
                f"{self.BASE_URL}/rest/secure/angelbroking/market/v1/quote",
                headers=headers,
                json=payload,
                timeout=3.0,
            )
            data = resp.json()
            fetched = (data.get("data") or {}).get("fetched") or []
            if data.get("status") is True and fetched:
                item = fetched[0]
                ltp = round(float(item.get("ltp") or 0.0), 2)
                if ltp > 0:
                    if not hasattr(self, "_nfo_meta_cache"):
                        self._nfo_meta_cache: Dict[str, tuple] = {}
                    vol = int(float(item.get("tradeVolume") or 0))
                    oi = int(float(item.get("opnInterest") or 0))
                    with self._nfo_lock:
                        self._nfo_ltp_cache[cache_key] = (now_t, ltp)
                        self._nfo_meta_cache[cache_key] = (now_t, ltp, vol, oi)
                    return ltp
        except Exception as exc:
            logger.debug(f"SmartAPI NFO quote fetch failed for {underlying} {strike_price}{option_type}: {exc}")
        # Never drop back to fake Black-Scholes on a transient timeout/rate-limit if we have a recent real NFO LTP!
        if last_good and (now_t - last_good[0]) < 600.0:
            return last_good[1]
        return None

    def get_nfo_option_meta(
        self,
        underlying: str,
        strike_price: float,
        option_type: str,
        expiry_date: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        """Return cached real Angel One NFO option LTP + volume + open interest (zero extra REST call if warm)."""
        self._init_nfo_caches()
        if not hasattr(self, "_nfo_meta_cache"):
            self._nfo_meta_cache = {}
        resolved = self._resolve_nfo_token(underlying, strike_price, option_type, expiry_date)
        if not resolved:
            return None
        token, _ = resolved
        with self._nfo_lock:
            entry = self._nfo_meta_cache.get(token)
        if entry:
            return {"ltp": entry[1], "volume": entry[2], "oi": entry[3], "age_s": round(time.time() - entry[0], 1)}
        return None

    def get_nfo_status(self) -> Dict[str, Any]:
        self._init_nfo_caches()
        return {
            "loaded_tokens": len(self._nfo_tokens),
            "master_date": self._nfo_master_date or None,
            "loading": self._nfo_loading,
            "last_error": self._nfo_last_error or None,
        }
