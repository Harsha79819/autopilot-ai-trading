/**
 * API Client for AutoPilot AI Trading Platform
 */
import {
  Portfolio,
  Quote,
  Candle,
  ScannerResponse,
  StrategyInfo,
  StrategySignal,
  Order,
  RiskStatus,
  AuditLog,
  BacktestResponse,
  AIStatus,
  TradingJournalEntry,
  TradingJournalSummary,
  DailyLedgerEntry,
  DailyLedgerResponse,
  OptionChainResponse,
  OptionsChartResponse,
  OptionsDipPicksResponse,
  OptionAISignal,
  OptionsPortfolio,
  OptionsComparisonResponse,
  UnderlyingInfo,
  PCRMaxPainData,
  SpreadOrderPayload,
  WhatsAppConfig,
  WhatsAppTestResponse,
  ChallengeProgress,
  TradeReplayData,
  BrokerBridgeConfig
} from '../types';

const BASE_URL = '/api';

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('autopilot_token');
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function authFetch(url: string, init?: RequestInit): Promise<Response> {
  const token = localStorage.getItem('autopilot_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return fetch(url, { ...init, headers });
}

export const api = {
  // Auth
  async login(email: string, password: string) {
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Login failed');
    }
    return res.json();
  },

  async sendRegisterOtp(email: string): Promise<{ status: string; message: string }> {
    const res = await fetch(`${BASE_URL}/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to send verification OTP');
    }
    return res.json();
  },

  async register(email: string, password: string, fullName?: string, otpCode?: string) {
    const res = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, full_name: fullName, otp_code: otpCode }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Registration failed');
    }
    return res.json();
  },

  async getMe() {
    const res = await fetch(`${BASE_URL}/auth/me`, { headers: getAuthHeaders() });
    if (!res.ok) {
      const err: any = new Error(res.status === 401 || res.status === 403 ? 'Session expired' : 'Temporary server error');
      err.status = res.status;
      throw err;
    }
    return res.json();
  },

  async getGoogleAuthConfig(): Promise<{ enabled: boolean; client_id: string }> {
    const res = await fetch(`${BASE_URL}/auth/google-config`);
    if (!res.ok) return { enabled: false, client_id: '' };
    return res.json();
  },

  async googleLogin(idToken: string) {
    const res = await fetch(`${BASE_URL}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id_token: idToken }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Google Sign-In failed');
    }
    return res.json();
  },

  // Portfolio
  async getPortfolio(): Promise<Portfolio> {
    const res = await authFetch(`${BASE_URL}/portfolio`);
    if (!res.ok) throw new Error('Failed to fetch portfolio');
    return res.json();
  },

  async resetPortfolio(capital: number = 500.00): Promise<Portfolio> {
    const res = await fetch(`${BASE_URL}/portfolio/reset`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ capital }),
    });
    if (!res.ok) throw new Error('Failed to reset portfolio');
    return res.json();
  },

  async depositVirtualFunds(amount: number, note: string = "Simulated deposit"): Promise<Portfolio> {
    const res = await fetch(`${BASE_URL}/portfolio/deposit`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ amount, note }),
    });
    if (!res.ok) throw new Error('Failed to deposit virtual funds');
    return res.json();
  },

  // Market
  async getQuotes(): Promise<Quote[]> {
    const res = await fetch(`${BASE_URL}/market/quotes`);
    if (!res.ok) throw new Error('Failed to fetch quotes');
    return res.json();
  },

  async getCandles(symbol: string, timeframe: string = '1m', limit: number = 60): Promise<Candle[]> {
    const res = await fetch(`${BASE_URL}/market/candles/${symbol}?timeframe=${timeframe}&limit=${limit}`);
    if (!res.ok) throw new Error(`Failed to fetch candles for ${symbol}`);
    return res.json();
  },

  async toggleMarketGate(): Promise<{ gate_enabled: boolean; is_market_open: boolean; session_message: string }> {
    const res = await fetch(`${BASE_URL}/market/toggle-gate`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to toggle market session gate');
    return res.json();
  },

  // Scanner
  async getScannerOpportunities(): Promise<ScannerResponse> {
    const res = await fetch(`${BASE_URL}/scanner/opportunities`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch scanner opportunities');
    return res.json();
  },

  // Strategies
  async getStrategies(): Promise<StrategyInfo[]> {
    const res = await fetch(`${BASE_URL}/strategies`);
    if (!res.ok) throw new Error('Failed to fetch strategies');
    return res.json();
  },

  async evaluateStrategy(symbol: string, strategyName?: string): Promise<StrategySignal[]> {
    const res = await fetch(`${BASE_URL}/strategies/evaluate`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ symbol, strategy_name: strategyName }),
    });
    if (!res.ok) throw new Error('Failed to evaluate strategies');
    return res.json();
  },

  // Orders
  async createOrder(order: {
    symbol: string;
    side: 'BUY' | 'SELL';
    order_type?: 'MARKET' | 'LIMIT';
    quantity: number;
    price?: number;
  }): Promise<Order> {
    const res = await fetch(`${BASE_URL}/orders`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        ...order,
        order_type: order.order_type || 'MARKET'
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to place order');
    }
    return res.json();
  },

  async getOrders(): Promise<Order[]> {
    const res = await fetch(`${BASE_URL}/orders`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch orders');
    return res.json();
  },

  // Risk
  async getRiskStatus(): Promise<RiskStatus> {
    const res = await fetch(`${BASE_URL}/risk/status`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch risk status');
    return res.json();
  },

  async triggerKillSwitch(activate: boolean, reason?: string) {
    const res = await fetch(`${BASE_URL}/risk/kill-switch`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ activate, reason }),
    });
    if (!res.ok) throw new Error('Failed to update kill switch');
    return res.json();
  },

  async getAuditLogs(limit: number = 40): Promise<AuditLog[]> {
    const res = await authFetch(`${BASE_URL}/risk/audit-logs?limit=${limit}`);
    if (!res.ok) throw new Error('Failed to fetch audit logs');
    return res.json();
  },

  // Backtest
  async runBacktest(req: {
    strategy_name: string;
    symbol: string;
    initial_capital?: number;
  }): Promise<BacktestResponse> {
    const res = await fetch(`${BASE_URL}/backtest/run`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        ...req,
        initial_capital: req.initial_capital || 100.0,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Backtest failed');
    }
    return res.json();
  },

  // AutoPilot Bot
  async getAutoPilotStatus(): Promise<AIStatus> {
    const res = await fetch(`${BASE_URL}/autopilot/status`);
    if (!res.ok) throw new Error('Failed to fetch autopilot status');
    return res.json();
  },

  async toggleAutoPilot(enabled: boolean): Promise<any> {
    const res = await fetch(`${BASE_URL}/autopilot/toggle`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ enabled }),
    });
    if (!res.ok) throw new Error('Failed to toggle autopilot');
    return res.json();
  },

  async triggerAutoPilotScan(): Promise<any> {
    const res = await fetch(`${BASE_URL}/autopilot/scan`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to trigger autopilot scan');
    return res.json();
  },

  async deployAllCapital(): Promise<any> {
    const res = await fetch(`${BASE_URL}/autopilot/deploy-all`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to deploy capital');
    return res.json();
  },

  // AI Market Copilot Chat
  async chatWithAi(messages: { role: string; content: string }[], language = 'en'): Promise<{
    reply: string;
    warnings: { level: string; code: string; message: string }[];
    portfolio_snapshot: { cash_balance: number; total_portfolio_value: number; open_positions_count: number; status: string };
    is_market_open: boolean;
    timestamp: string;
    follow_up_suggestions?: string[];
    is_pro_required?: boolean;
  }> {
    const geminiKey = localStorage.getItem('gemini_api_key') || undefined;
    const res = await authFetch(`${BASE_URL}/ai/chat`, {
      method: 'POST',
      body: JSON.stringify({ messages, include_context: true, gemini_api_key: geminiKey, language }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to communicate with AI Copilot');
    }
    return res.json();
  },

  // Trading Journal (Rule 4: Setup, Exit, 1:2 RR, Emotion & AI Critique)
  async getTradingJournal(limit = 50): Promise<TradingJournalSummary> {
    const res = await fetch(`${BASE_URL}/journal?limit=${limit}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch trading journal');
    }
    return res.json();
  },

  async updateJournalEmotion(entryId: number, emotionTag: string): Promise<TradingJournalEntry> {
    const res = await fetch(`${BASE_URL}/journal/${entryId}/emotion`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ emotion_tag: emotionTag }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to update journal emotion');
    }
    return res.json();
  },

  // Financial Planner & Calculators
  async calculateSIP(req: { monthly_investment: number; expected_annual_return_pct: number; tenure_years: number; annual_inflation_pct?: number }) {
    const res = await fetch(`${BASE_URL}/planner/calculate/sip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error('SIP calculation failed');
    return res.json();
  },

  async calculateEMI(req: { principal: number; annual_interest_rate_pct: number; tenure_months: number }) {
    const res = await fetch(`${BASE_URL}/planner/calculate/emi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error('EMI calculation failed');
    return res.json();
  },

  async getExpenses() {
    const res = await fetch(`${BASE_URL}/planner/expenses`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch expenses');
    return res.json();
  },

  async addExpense(expense: { category: string; amount: number; description?: string; is_recurring?: boolean }) {
    const res = await fetch(`${BASE_URL}/planner/expenses`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(expense),
    });
    if (!res.ok) throw new Error('Failed to add expense');
    return res.json();
  },

  async getGoals() {
    const res = await fetch(`${BASE_URL}/planner/goals`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch savings goals');
    return res.json();
  },

  async createGoal(goal: { goal_name: string; target_amount: number; current_amount?: number; monthly_contribution?: number; category?: string }) {
    const res = await fetch(`${BASE_URL}/planner/goals`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(goal),
    });
    if (!res.ok) throw new Error('Failed to create goal');
    return res.json();
  },

  // Watchlist & Alerts
  async getWatchlist() {
    const res = await fetch(`${BASE_URL}/watchlist`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch watchlist');
    return res.json();
  },

  async addToWatchlist(item: { symbol: string; target_buy_price?: number; target_sell_price?: number; notes?: string }) {
    const res = await fetch(`${BASE_URL}/watchlist`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(item),
    });
    if (!res.ok) throw new Error('Failed to add to watchlist');
    return res.json();
  },

  async removeFromWatchlist(symbol: string) {
    const res = await fetch(`${BASE_URL}/watchlist/${symbol}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to remove from watchlist');
    return res.json();
  },

  async getAlerts() {
    const res = await fetch(`${BASE_URL}/watchlist/alerts`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch alerts');
    return res.json();
  },

  async createAlert(alert: { symbol?: string; alert_type: string; threshold_value: number }) {
    const res = await fetch(`${BASE_URL}/watchlist/alerts`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(alert),
    });
    if (!res.ok) throw new Error('Failed to create alert');
    return res.json();
  },

  async deleteAlert(alertId: number) {
    const res = await fetch(`${BASE_URL}/watchlist/alerts/${alertId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to delete alert');
    return res.json();
  },

  // Market Research & News
  async getNews(symbol?: string) {
    const url = symbol ? `${BASE_URL}/research/news?symbol=${symbol}` : `${BASE_URL}/research/news`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch news');
    return res.json();
  },

  async getCompanyProfile(symbol: string) {
    const res = await fetch(`${BASE_URL}/research/company/${symbol}`);
    if (!res.ok) throw new Error('Failed to fetch company profile');
    return res.json();
  },

  async compareCompanies(symbols = 'INFY,TCS,ITC,BEL') {
    const res = await fetch(`${BASE_URL}/research/compare?symbols=${symbols}`);
    if (!res.ok) throw new Error('Failed to compare companies');
    return res.json();
  },

  // Scenario Simulator
  async simulateMarketShock(dropPct = -10.0) {
    const res = await fetch(`${BASE_URL}/scenario/market-shock`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ drop_pct: dropPct }),
    });
    if (!res.ok) throw new Error('Failed to run market shock scenario');
    return res.json();
  },

  // Document Intelligence
  async uploadDocument(file: File, docType = 'TRANSACTION_CSV') {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('doc_type', docType);
    const token = localStorage.getItem('autopilot_token');
    const headers: HeadersInit = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${BASE_URL}/documents/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!res.ok) throw new Error('Failed to upload document');
    return res.json();
  },

  async getDocuments() {
    const res = await fetch(`${BASE_URL}/documents`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch documents');
    return res.json();
  },

  async askDocument(documentId: number, question: string) {
    const res = await fetch(`${BASE_URL}/documents/ask`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ document_id: documentId, question }),
    });
    if (!res.ok) throw new Error('Failed to query document');
    return res.json();
  },

  // Reports
  async getReportSummary() {
    const res = await fetch(`${BASE_URL}/reports/summary`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch report summary');
    return res.json();
  },

  async getDailyLedger(): Promise<DailyLedgerResponse> {
    const res = await fetch(`${BASE_URL}/reports/daily-ledger`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch daily ledger');
    return res.json();
  },

  async downloadDailyLedgerCsv(): Promise<void> {
    const res = await fetch(`${BASE_URL}/reports/daily-ledger/download`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to download daily ledger CSV');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'AutoPilot_Trading_Daily_Ledger.csv';
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },

  async getCompoundingTracker(): Promise<any> {
    const res = await fetch(`${BASE_URL}/reports/compounding-tracker`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch compounding tracker');
    return res.json();
  },

  // Options Desk APIs
  async getOptionsUnderlyings(): Promise<UnderlyingInfo[]> {
    const res = await fetch(`${BASE_URL}/options/underlyings`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch options underlyings');
    return res.json();
  },

  async getOptionsChain(underlying: string = 'NIFTY'): Promise<OptionChainResponse> {
    const res = await fetch(`${BASE_URL}/options/chain?underlying=${encodeURIComponent(underlying)}`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch options chain');
    return res.json();
  },

  async getOptionsChart(
    underlying: string = 'NIFTY',
    timeframe: '1m' | '5m' | '15m' = '5m',
    strikePrice?: number
  ): Promise<OptionsChartResponse> {
    const params = new URLSearchParams({ underlying, timeframe });
    if (strikePrice && strikePrice > 0) {
      params.set('strike_price', String(Math.round(strikePrice)));
    }
    const res = await fetch(
      `${BASE_URL}/options/chart?${params.toString()}`,
      { headers: getAuthHeaders() }
    );
    if (!res.ok) throw new Error('Failed to fetch options chart');
    return res.json();
  },

  async getOptionsDipPicks(timeframe: '1m' | '5m' | '15m' = '5m'): Promise<OptionsDipPicksResponse> {
    const res = await fetch(
      `${BASE_URL}/options/dip-picks?timeframe=${timeframe}`,
      { headers: getAuthHeaders() }
    );
    if (!res.ok) throw new Error('Failed to fetch dip picks');
    return res.json();
  },

  async getOptionsSignal(underlying: string = 'NIFTY'): Promise<OptionAISignal> {
    const res = await fetch(`${BASE_URL}/options/signal?underlying=${encodeURIComponent(underlying)}`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch options signal');
    return res.json();
  },

  async getOptionsPortfolio(): Promise<OptionsPortfolio> {
    const res = await authFetch(`${BASE_URL}/options/portfolio`);
    if (!res.ok) throw new Error('Failed to fetch options portfolio');
    return res.json();
  },

  async placeOptionOrder(data: {
    symbol: string;
    strike_price: number;
    option_type: string;
    expiry_date: string;
    quantity?: number;
    underlying?: string;
  }): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/order`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to place option order');
    }
    return res.json();
  },

  async squareOffOption(positionId: number): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/square-off/${positionId}`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to square off option');
    }
    return res.json();
  },

  async holdOptionPosition(positionId: number, minutes: number = 5, extend: boolean = false): Promise<{ position_id: number; hold_until: string | null; hold_remaining_seconds: number; message: string }> {
    const res = await authFetch(`${BASE_URL}/options/positions/${positionId}/hold?minutes=${minutes}&extend=${extend ? 'true' : 'false'}`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to hold option position');
    }
    return res.json();
  },

  async getAiThinking(): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/ai-thinking`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to load AI thinking report');
    }
    return res.json();
  },

  async askAiThinking(question: string): Promise<{ answer: string; matched_trade: any }> {
    const res = await authFetch(`${BASE_URL}/options/ai-thinking/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to query AI thinking');
    }
    return res.json();
  },

  async toggleOptionsAutopilot(): Promise<{ status: string; is_autopilot_enabled: boolean; message: string }> {
    const res = await authFetch(`${BASE_URL}/options/autopilot/toggle`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to toggle options autopilot');
    }
    return res.json();
  },

  async getOptionsComparison(): Promise<OptionsComparisonResponse> {
    const res = await authFetch(`${BASE_URL}/options/comparison`);
    if (!res.ok) throw new Error('Failed to fetch options comparison');
    return res.json();
  },

  // 1. PCR & Max Pain
  async getPCRMaxPain(underlying: string = 'NIFTY'): Promise<PCRMaxPainData> {
    const res = await fetch(`${BASE_URL}/options/pcr-maxpain?underlying=${encodeURIComponent(underlying)}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch PCR & Max Pain data');
    return res.json();
  },

  // 2. 1-Click Hedged Spreads
  async placeSpreadOrder(payload: SpreadOrderPayload): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/spread/order`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to execute hedged spread');
    }
    return res.json();
  },

  // 3. 30-Day ₹5k Capital Compounding Challenge
  async getChallengeProgress(): Promise<ChallengeProgress> {
    const res = await authFetch(`${BASE_URL}/options/challenge`);
    if (!res.ok) throw new Error('Failed to fetch compounding challenge progress');
    return res.json();
  },

  // 4. Tick-by-Tick Trade Replay & Simulator
  async getTradeReplay(tradeId: number): Promise<TradeReplayData> {
    const res = await authFetch(`${BASE_URL}/options/trade-replay/${tradeId}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch trade replay');
    }
    return res.json();
  },

  // 5. WhatsApp Real-Time Notification Engine
  async getWhatsAppConfig(): Promise<WhatsAppConfig> {
    const res = await authFetch(`${BASE_URL}/options/whatsapp/config`);
    if (!res.ok) throw new Error('Failed to fetch WhatsApp config');
    return res.json();
  },

  async configureWhatsApp(data: {
    phone: string;
    alerts_enabled: boolean;
    phone_number_id?: string;
    access_token?: string;
    api_key?: string;
    telegram_bot_token?: string;
    telegram_chat_id?: string;
  }): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/whatsapp/configure`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to save WhatsApp config');
    }
    return res.json();
  },

  async testWhatsAppAlert(data: { phone: string; custom_message?: string }): Promise<WhatsAppTestResponse> {
    const res = await authFetch(`${BASE_URL}/options/whatsapp/test`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to send WhatsApp test alert');
    }
    return res.json();
  },

  async getWhatsAppSchedule(): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/whatsapp/schedule`);
    if (!res.ok) throw new Error('Failed to fetch WhatsApp schedule');
    return res.json();
  },

  async testWhatsAppScheduleSlot(slotKey: string): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/whatsapp/schedule/test-slot?slot_key=${slotKey}`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to test schedule slot');
    }
    return res.json();
  },

  // 7. Compressed Cold Storage & Audit Archive Exports
  async getOptionsAuditWeeks(): Promise<{ status: string; archives: Array<{ week: string; filename: string; trade_count: number; file_size_kb: number; modified_at: string }> }> {
    const res = await authFetch(`${BASE_URL}/options/audit/weeks`);
    if (!res.ok) throw new Error('Failed to fetch audit weeks');
    return res.json();
  },

  async downloadOptionsAuditCsv(): Promise<void> {
    const res = await authFetch(`${BASE_URL}/options/audit/download/csv`);
    if (!res.ok) throw new Error('Failed to download audit CSV');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `options_audit_ledger_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },

  async downloadOptionsAuditWeek(week: string): Promise<void> {
    const res = await authFetch(`${BASE_URL}/options/audit/download/week?week=${encodeURIComponent(week)}`);
    if (!res.ok) throw new Error(`Failed to download weekly archive ${week}`);
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `options_audit_${week.replace('-', '_')}.csv.gz`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },

  // 6. 1-Click Real Broker Bridge Gateway
  async getBrokerBridgeConfig(): Promise<BrokerBridgeConfig> {
    const res = await authFetch(`${BASE_URL}/options/broker/config`);
    if (!res.ok) throw new Error('Failed to fetch broker bridge config');
    return res.json();
  },

  async configureBrokerBridge(data: {
    broker_name: string;
    broker_api_key?: string;
    broker_client_code?: string;
    is_live_broker_routing: boolean;
  }): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/broker/configure`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to save broker configuration');
    }
    return res.json();
  },

  async testBrokerBridgeConnection(data: {
    broker_name: string;
    broker_api_key?: string;
    broker_client_code?: string;
    is_live_broker_routing?: boolean;
  }): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/broker/test-connection`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Broker connection test failed');
    }
    return res.json();
  },

  // Capital Vault & 3-Tier Allocation APIs
  async getVaultStatus(): Promise<{
    main_equity_cash_balance: number;
    options_cash_balance: number;
    options_realized_pnl: number;
    profit_vault_locked: number;
    recent_transfers?: Array<{
      id: number;
      amount: number;
      from_desk: string;
      to_desk: string;
      timestamp: string;
      reason: string;
    }>;
    strategies: {
      option_1_vault: {
        name: string;
        status: string;
        locked_amount: number;
        description: string;
      };
      option_2_dynamic_spreads: {
        name: string;
        status: string;
        description: string;
      };
      option_3_bluechip_swing: {
        name: string;
        status: string;
        description: string;
      };
    };
  }> {
    const res = await authFetch(`${BASE_URL}/options/vault/status`);
    if (!res.ok) throw new Error('Failed to fetch vault status');
    return res.json();
  },

  async transferProfitVault(
    amount: number = 100000.0,
    fromDesk: string = 'OPTIONS',
    toDesk: string = 'VAULT',
    pin?: string
  ): Promise<{
    success: boolean;
    transferred_amount: number;
    from_desk: string;
    to_desk: string;
    options_cash_balance: number;
    equity_cash_balance: number;
    vault_balance?: number;
    message: string;
    timestamp: string;
  }> {
    const res = await authFetch(`${BASE_URL}/options/vault/transfer`, {
      method: 'POST',
      body: JSON.stringify({ amount, from_desk: fromDesk, to_desk: toDesk, pin, note: 'Capital Vault Transfer' }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Vault transfer failed');
    }
    return res.json();
  },

  async updateVaultPin(currentPin: string, newPin: string): Promise<{ success: boolean; message: string }> {
    const res = await authFetch(`${BASE_URL}/options/vault/pin`, {
      method: 'POST',
      body: JSON.stringify({ current_pin: currentPin, new_pin: newPin }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to update vault PIN');
    }
    return res.json();
  },

  async undoLastVaultTransfer(): Promise<{
    success: boolean;
    undone_amount: number;
    from_desk: string;
    to_desk: string;
    options_cash_balance: number;
    equity_cash_balance: number;
    message: string;
    timestamp: string;
  }> {
    const res = await authFetch(`${BASE_URL}/options/vault/undo`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to undo last vault transfer');
    }
    return res.json();
  },

  async toggleVaultStrategy(strategyKey: string, enabled: boolean): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/vault/strategy/toggle`, {
      method: 'POST',
      body: JSON.stringify({ strategy_key: strategyKey, enabled }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to toggle strategy');
    }
    return res.json();
  },

  async transferOptionsFunds(data: {
    amount: number;
    from_desk?: string;
    note?: string;
  }): Promise<{
    success: boolean;
    transferred_amount: number;
    from_desk: string;
    to_desk: string;
    options_cash_balance: number;
    equity_cash_balance: number;
    message: string;
    timestamp: string;
  }> {
    const res = await authFetch(`${BASE_URL}/options/transfer-funds`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Fund transfer failed');
    }
    return res.json();
  },

  async getTaxAndChargesBreakdown(): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/taxes`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch tax breakdown');
    }
    return res.json();
  },

  // Reflect.app-inspired Per-Trade Notes, Daily Reflections & Backlinks
  async getTradeNotes(params?: {
    scope?: string;
    symbol?: string;
    tag?: string;
    q?: string;
  }): Promise<{ notes: any[]; notes_map: Record<string, any> }> {
    const qs = new URLSearchParams();
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.symbol) qs.set('symbol', params.symbol);
    if (params?.tag) qs.set('tag', params.tag);
    if (params?.q) qs.set('q', params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await authFetch(`${BASE_URL}/notes/trades${suffix}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch trade notes');
    }
    return res.json();
  },

  async upsertTradeNote(
    scope: string,
    refId: string | number,
    payload: {
      symbol: string;
      note_text: string;
      tags?: string[];
      emotion_tag?: string | null;
    }
  ): Promise<any> {
    const res = await authFetch(`${BASE_URL}/notes/trades/${encodeURIComponent(scope)}/${encodeURIComponent(String(refId))}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to save trade note');
    }
    return res.json();
  },

  async deleteTradeNote(noteId: number): Promise<void> {
    const res = await authFetch(`${BASE_URL}/notes/trades/${noteId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to delete trade note');
    }
  },

  async getDailyReflections(params?: {
    month?: string;
    tag?: string;
    q?: string;
  }): Promise<{ dates: string[]; reflections: any[] }> {
    const qs = new URLSearchParams();
    if (params?.month) qs.set('month', params.month);
    if (params?.tag) qs.set('tag', params.tag);
    if (params?.q) qs.set('q', params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await authFetch(`${BASE_URL}/notes/reflections${suffix}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch daily reflections');
    }
    return res.json();
  },

  async getDailyReflection(dateStr: string): Promise<any> {
    const res = await authFetch(`${BASE_URL}/notes/reflections/${encodeURIComponent(dateStr)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch daily reflection');
    }
    return res.json();
  },

  async upsertDailyReflection(
    dateStr: string,
    payload: {
      title: string;
      content: string;
      mood_or_discipline_tag: string;
      tags?: string[];
    }
  ): Promise<{ reflection: any }> {
    const res = await authFetch(`${BASE_URL}/notes/reflections/${encodeURIComponent(dateStr)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to save daily reflection');
    }
    return res.json();
  },

  async getNoteBacklinks(target: string): Promise<{ target: string; trade_notes: any[]; reflections: any[] }> {
    const res = await authFetch(`${BASE_URL}/notes/backlinks?target=${encodeURIComponent(target)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch backlinks');
    }
    return res.json();
  },

  async getNoteAnalytics(): Promise<any> {
    const res = await authFetch(`${BASE_URL}/notes/analytics`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch note analytics');
    }
    return res.json();
  },

  async logoutSession(): Promise<void> {
    try {
      await authFetch(`${BASE_URL}/auth/logout`, { method: 'POST' });
    } catch {
      // non-blocking logout audit
    }
  },

  async getSupportAccessStatus(): Promise<{ active: boolean; code: string | null; expires_at: string | null }> {
    const res = await authFetch(`${BASE_URL}/auth/support-access/status`);
    if (!res.ok) throw new Error('Failed to fetch support access status');
    return res.json();
  },

  async generateSupportAccess(): Promise<{ active: boolean; code: string; expires_at: string; message: string }> {
    const res = await authFetch(`${BASE_URL}/auth/support-access/generate`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to generate support access code');
    return res.json();
  },

  async revokeSupportAccess(): Promise<{ active: boolean; message: string }> {
    const res = await authFetch(`${BASE_URL}/auth/support-access/revoke`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to revoke support access');
    return res.json();
  },

  async enterSupportCode(code: string): Promise<{ access_token: string; user: any }> {
    const res = await fetch(`${BASE_URL}/auth/support-access/enter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Invalid or expired support code');
    }
    return res.json();
  },

  async getOptionsRiskMode(): Promise<{ risk_mode: string; active_preset: any; presets: any[] }> {
    const res = await authFetch(`${BASE_URL}/options/risk-mode`);
    if (!res.ok) throw new Error('Failed to fetch risk mode');
    return res.json();
  },

  async updateOptionsRiskMode(risk_mode: string, pin: string): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/risk-mode`, {
      method: 'POST',
      body: JSON.stringify({ risk_mode, pin }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to update risk mode');
    }
    return res.json();
  },

  async sendWeeklyPdfToTelegram(days = 7): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/audit/send-weekly-telegram?days=${days}`, { method: 'POST' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to send Weekly PDF to Telegram');
    }
    return res.json();
  },

  async downloadWeeklyPdf(days = 7): Promise<void> {
    const res = await authFetch(`${BASE_URL}/options/audit/download/weekly-pdf?days=${days}`);
    if (!res.ok) throw new Error('Failed to download Weekly PDF');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AutoPilot_Weekly_Report_${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  async restoreTelegramBackup(backupJson: any): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/audit/restore-backup`, {
      method: 'POST',
      body: JSON.stringify(backupJson),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to restore backup');
    }
    return res.json();
  },

  async getAdminUsersDirectory(): Promise<{ total_users: number; users: any[] }> {
    const res = await authFetch(`${BASE_URL}/auth/admin/users`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch user directory');
    }
    return res.json();
  },

  async getBrokerReadiness(): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/broker/readiness`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to check broker readiness');
    }
    return res.json();
  },

  async switchBrokerMode(payload: {
    is_live_broker_routing: boolean;
    pin: string;
    acknowledged_risks: boolean;
  }): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/broker/switch-mode`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to switch broker mode');
    }
    return res.json();
  },

  async updateUserPlan(targetUserId: number, plan_tier: string, days: number): Promise<any> {
    const res = await authFetch(`${BASE_URL}/auth/admin/users/${targetUserId}/plan`, {
      method: 'POST',
      body: JSON.stringify({ plan_tier, days }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to update user plan');
    }
    return res.json();
  },

  async getTelegramLinkInfo(): Promise<{
    bot_username: string;
    public_user_id: string;
    deep_link: string;
    linked: boolean;
    masked_chat_id: string;
  }> {
    const res = await authFetch(`${BASE_URL}/options/telegram/link-info`);
    if (!res.ok) throw new Error('Failed to load Telegram link info');
    return res.json();
  },

  async syncTelegramClientLink(): Promise<any> {
    const res = await authFetch(`${BASE_URL}/options/telegram/sync-link`, { method: 'POST' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to verify Telegram link');
    }
    return res.json();
  },

  async runOptionsBacktest(symbol = 'NIFTY', days = 30, riskMode = 'SAFE_GUARD'): Promise<any> {
    const res = await authFetch(
      `${BASE_URL}/options/backtest?symbol=${encodeURIComponent(symbol)}&days=${days}&risk_mode=${encodeURIComponent(riskMode)}`
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Backtest failed');
    }
    return res.json();
  },
};



