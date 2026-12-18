import React, { useEffect, useState } from 'react';
import {
  Settings,
  Globe,
  ShieldCheck,
  RotateCcw,
  Sliders,
  CheckCircle2,
  Lock,
  Cpu,
  Key,
  Eye,
  EyeOff,
  Sparkles,
  Check,
  Activity,
  Receipt,
  Download,
  MessageCircle
} from 'lucide-react';
import { useTrading } from '../../context/TradingContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { formatINR } from '../../utils/currency';
import { api } from '../../services/api';
import { OptionsPortfolio } from '../../types';
import { BrokerBridgeModal } from '../options/BrokerBridgeModal';
import { WhatsAppSettingsModal } from '../options/WhatsAppSettingsModal';
import { TaxAndChargesModal } from '../options/TaxAndChargesModal';
import { CapitalVaultManager } from '../options/CapitalVaultManager';
import { exportTradeLogPdf } from '../../utils/pdfReport';

export const SettingsView: React.FC = () => {
  const { portfolio, resetCapital } = useTrading();
  const { user } = useAuth();
  const isOwnerDemo = user?.email === 'demo@autopilot.ai';
  const { language, setLanguage } = useLanguage();
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [optPortfolio, setOptPortfolio] = useState<OptionsPortfolio | null>(null);
  const [optLoading, setOptLoading] = useState(false);
  const [showBrokerModal, setShowBrokerModal] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [showTaxModal, setShowTaxModal] = useState(false);
  const [showVaultPanel, setShowVaultPanel] = useState(false);

  // Risk Protection Mode (PIN-locked)
  const [riskMode, setRiskMode] = useState<string>('SAFE_GUARD');
  const [riskPresets, setRiskPresets] = useState<any[]>([]);
  const [riskPin, setRiskPin] = useState<string>('');
  const [riskStatus, setRiskStatus] = useState<string | null>(null);

  // Support Access (15-min consent code)
  const [supportStatus, setSupportStatus] = useState<{ active: boolean; code: string | null; expires_at: string | null }>({
    active: false,
    code: null,
    expires_at: null,
  });
  const [supportCodeInput, setSupportCodeInput] = useState('');
  const [supportMsg, setSupportMsg] = useState<string | null>(null);
  const [weeklyPdfBusy, setWeeklyPdfBusy] = useState(false);
  const [weeklyPdfMsg, setWeeklyPdfMsg] = useState<string | null>(null);
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [readiness, setReadiness] = useState<any>(null);
  const [readinessLoading, setReadinessLoading] = useState(false);
  const [brokerPin, setBrokerPin] = useState('');
  const [brokerAck, setBrokerAck] = useState(false);
  const [brokerSwitchMsg, setBrokerSwitchMsg] = useState<string | null>(null);

  // Per-Client Telegram Auto-Link
  const [tgLinkInfo, setTgLinkInfo] = useState<any>(null);
  const [tgSyncBusy, setTgSyncBusy] = useState(false);
  const [tgSyncMsg, setTgSyncMsg] = useState<string | null>(null);

  // 30-Day Real Candle Options Backtest
  const [btSymbol, setBtSymbol] = useState('NIFTY');
  const [btMode, setBtMode] = useState('SAFE_GUARD');
  const [btBusy, setBtBusy] = useState(false);
  const [btResult, setBtResult] = useState<any>(null);
  const [btError, setBtError] = useState<string | null>(null);

  const loadTgLinkInfo = async () => {
    try {
      const info = await api.getTelegramLinkInfo();
      setTgLinkInfo(info);
    } catch {
      // ignore
    }
  };

  const handleSyncTelegramLink = async () => {
    setTgSyncBusy(true);
    setTgSyncMsg(null);
    try {
      const res = await api.syncTelegramClientLink();
      setTgSyncMsg(res.message || 'Linked!');
      await loadTgLinkInfo();
    } catch (err: any) {
      setTgSyncMsg(err?.message || 'Link verification failed');
    } finally {
      setTgSyncBusy(false);
    }
  };

  const handleRunBacktest = async () => {
    setBtBusy(true);
    setBtError(null);
    try {
      const res = await api.runOptionsBacktest(btSymbol, 30, btMode);
      setBtResult(res);
    } catch (err: any) {
      setBtError(err?.message || 'Backtest failed');
    } finally {
      setBtBusy(false);
    }
  };

  const handleUpgradeUserPlan = async (targetId: number, tier: 'PRO' | 'TRIAL', days: number) => {
    try {
      await api.updateUserPlan(targetId, tier, days);
      await loadAdminUsers();
    } catch {
      // ignore
    }
  };

  const loadBrokerReadiness = async () => {
    if (!isOwnerDemo) return;
    setReadinessLoading(true);
    try {
      const res = await api.getBrokerReadiness();
      setReadiness(res);
    } catch {
      // ignore
    } finally {
      setReadinessLoading(false);
    }
  };

  const handleSwitchBrokerMode = async (goLive: boolean) => {
    if (!brokerPin.trim()) {
      setBrokerSwitchMsg('Enter Vault PIN first to switch execution mode.');
      return;
    }
    setBrokerSwitchMsg(null);
    try {
      const res = await api.switchBrokerMode({
        is_live_broker_routing: goLive,
        pin: brokerPin.trim(),
        acknowledged_risks: brokerAck,
      });
      setBrokerPin('');
      setBrokerSwitchMsg(res.message || 'Mode updated');
      await Promise.all([loadOptionsPortfolio(), loadBrokerReadiness()]);
    } catch (err: any) {
      setBrokerSwitchMsg(err?.message || 'Could not switch mode');
    }
  };

  const loadAdminUsers = async () => {
    if (!isOwnerDemo) return;
    setUsersLoading(true);
    try {
      const res = await api.getAdminUsersDirectory();
      setAdminUsers(res.users || []);
    } catch {
      // ignore
    } finally {
      setUsersLoading(false);
    }
  };

  const handleRestoreBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreBusy(true);
    setRestoreMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.restoreTelegramBackup(parsed);
      setRestoreMsg(
        `Restored ${res.restored_trades} trades (skipped ${res.skipped_duplicates} existing). Options Cash: ${formatINR(res.options_cash_balance)}`
      );
      await loadOptionsPortfolio();
    } catch (err: any) {
      setRestoreMsg(`Restore failed: ${err?.message || 'Invalid backup JSON'}`);
    } finally {
      setRestoreBusy(false);
      e.target.value = '';
    }
  };

  const loadOptionsPortfolio = async () => {
    try {
      const [p, rm, sa] = await Promise.all([
        api.getOptionsPortfolio(),
        api.getOptionsRiskMode().catch(() => null),
        api.getSupportAccessStatus().catch(() => null),
      ]);
      setOptPortfolio(p);
      if (rm) {
        setRiskMode(rm.risk_mode || 'SAFE_GUARD');
        setRiskPresets(rm.presets || []);
      }
      if (sa) setSupportStatus(sa);
    } catch {
      // ignore if unauthenticated
    }
  };

  const handleChangeRiskMode = async (mode: string) => {
    if (!riskPin.trim()) {
      setRiskStatus('Enter Vault PIN first to change Risk Mode.');
      return;
    }
    setRiskStatus(null);
    try {
      const res = await api.updateOptionsRiskMode(mode, riskPin.trim());
      setRiskMode(res.risk_mode);
      setRiskPin('');
      setRiskStatus(res.message || 'Risk Mode updated!');
    } catch (e: any) {
      setRiskStatus(e?.message || 'Failed to update Risk Mode');
    }
  };

  const handleGenerateSupportCode = async () => {
    setSupportMsg(null);
    try {
      const res = await api.generateSupportAccess();
      setSupportStatus({ active: true, code: res.code, expires_at: res.expires_at });
      setSupportMsg(res.message);
    } catch (e: any) {
      setSupportMsg(e?.message || 'Could not generate code');
    }
  };

  const handleRevokeSupportCode = async () => {
    setSupportMsg(null);
    try {
      const res = await api.revokeSupportAccess();
      setSupportStatus({ active: false, code: null, expires_at: null });
      setSupportMsg(res.message);
    } catch (e: any) {
      setSupportMsg(e?.message || 'Could not revoke code');
    }
  };

  const handleEnterSupportCode = async () => {
    if (!supportCodeInput.trim()) return;
    setSupportMsg(null);
    try {
      const res = await api.enterSupportCode(supportCodeInput.trim());
      localStorage.setItem('autopilot_token', res.access_token);
      localStorage.setItem('autopilot_user_cache', JSON.stringify(res.user));
      window.location.reload();
    } catch (e: any) {
      setSupportMsg(e?.message || 'Invalid or expired support code');
    }
  };

  const handleSendWeeklyPdf = async () => {
    setWeeklyPdfBusy(true);
    setWeeklyPdfMsg(null);
    try {
      const res = await api.sendWeeklyPdfToTelegram(7);
      setWeeklyPdfMsg(`Sent ${res.filename} to Telegram (${res.trades_count} trades, ${res.sessions_count} sessions).`);
    } catch (e: any) {
      setWeeklyPdfMsg(e?.message || 'Failed to send Weekly PDF');
    } finally {
      setWeeklyPdfBusy(false);
    }
  };

  useEffect(() => {
    loadOptionsPortfolio();
    loadTgLinkInfo();
    if (isOwnerDemo) {
      loadAdminUsers();
      loadBrokerReadiness();
    }
  }, [isOwnerDemo]);

  const handleToggleOptAutopilot = async () => {
    if (!optPortfolio) return;
    setOptLoading(true);
    try {
      const res = await api.toggleOptionsAutopilot();
      setOptPortfolio((prev) => (prev ? { ...prev, is_autopilot_enabled: res.is_autopilot_enabled } : prev));
    } catch (e) {
      console.error('Failed to toggle Options AutoPilot:', e);
    } finally {
      setOptLoading(false);
    }
  };

  // Gemini API Key state
  const [geminiKey, setGeminiKey] = useState<string>(() => localStorage.getItem('gemini_api_key') || '');
  const [showKey, setShowKey] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  const handleSaveGeminiKey = () => {
    if (geminiKey.trim()) {
      localStorage.setItem('gemini_api_key', geminiKey.trim());
    } else {
      localStorage.removeItem('gemini_api_key');
    }
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleTestGemini = async () => {
    setTestingKey(true);
    setTestResult(null);
    try {
      const res = await api.chatWithAi([
        { role: 'user', content: 'హలో, కనెక్షన్ టెస్ట్. AutoPilot AI ఎలా పనిచేస్తుంది?' }
      ]);
      setTestResult(res?.reply ? '✅ Gemini / Copilot AI కనెక్ట్ అయింది! స్పందన లభించింది.' : 'Connected');
    } catch (err: any) {
      setTestResult(`⚠️ టెస్ట్ విఫలమైంది: ${err.message || 'Error'}`);
    } finally {
      setTestingKey(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-fade-in pb-12">
      {/* Header */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-white/10 shadow-2xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-slate-800 text-cyan-400 border border-white/10">
            <Settings className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-wide">
              Platform Settings & Preferences
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              UI language, Gemini AI API integration, risk guardrails, simulated capital reset
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {/* F&O Virtual Desk & Account Controls (Owner Only) */}
        {isOwnerDemo && (
        <div className="p-5 rounded-2xl bg-slate-900/85 border border-cyan-500/25 space-y-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                F&amp;O VIRTUAL DESK
              </span>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/[0.04] text-slate-200 border border-white/10">
                ₹5,000 Virtual Capital
              </span>
              <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-white/[0.04] text-slate-300 border border-white/10">
                1-LOT (-20% SL)
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleOptAutopilot}
              disabled={optLoading || !optPortfolio}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 border cursor-pointer transition ${
                optPortfolio?.is_autopilot_enabled
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                  : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${optPortfolio?.is_autopilot_enabled ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
              <span>AutoPilot: {optPortfolio?.is_autopilot_enabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShowBrokerModal(true)}
              className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-white/10 flex items-center justify-center gap-1.5 font-semibold text-slate-200 cursor-pointer"
            >
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              <span>{optPortfolio?.broker_name || 'PAPER'} ({optPortfolio?.is_live_broker_routing ? 'LIVE' : 'SANDBOX'})</span>
            </button>

            <button
              type="button"
              onClick={() => setShowWhatsAppModal(true)}
              className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-white/10 flex items-center justify-center gap-1.5 font-semibold text-emerald-300 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Alerts</span>
            </button>

            <button
              type="button"
              onClick={() => setShowVaultPanel((prev) => !prev)}
              className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-amber-500/30 flex items-center justify-center gap-1.5 font-semibold text-amber-300 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Safety Vault &amp; PIN</span>
            </button>

            <button
              type="button"
              onClick={() => setShowTaxModal(true)}
              className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-white/10 flex items-center justify-center gap-1.5 font-semibold text-slate-200 cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5 text-amber-400" />
              <span>Taxes &amp; Charges</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportTradeLogPdf({
                  accountEmail: user?.email || 'trader',
                  cashBalance: optPortfolio?.cash_balance ?? 0,
                  realizedPnl: optPortfolio?.realized_pnl ?? 0,
                  winRatePct: optPortfolio?.win_rate_pct ?? 0,
                  totalFees: optPortfolio?.total_fees ?? 0,
                  trades: optPortfolio?.recent_trades ?? [],
                })
              }
              className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-white/10 flex items-center justify-center gap-1.5 font-semibold text-indigo-300 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>📄 Log PDF</span>
            </button>
          </div>

          {showVaultPanel && (
            <div className="pt-2 border-t border-white/10">
              <CapitalVaultManager onTransferComplete={loadOptionsPortfolio} />
            </div>
          )}
        </div>
        )}

        {/* Gemini AI API Key Integration (Owner Only) */}
        {isOwnerDemo && (
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 text-indigo-400 border border-indigo-500/30 mt-0.5">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-white">Google Gemini AI Engine (Optional API Key)</h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    Bilingual Voice & Chat
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Provide your personal Google Gemini API key (Gemini 1.5/2.0 Flash) for 100% fluent generative conversational chat in Telugu & English.
                  If empty, AutoPilot uses its built-in quantitative financial reasoning & error diagnostics engine.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="AIzaSy... (Paste Gemini API Key here)"
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono tracking-wider pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <button
                onClick={handleSaveGeminiKey}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 transition-all cursor-pointer shadow-lg shadow-indigo-950/40"
              >
                {saveSuccess ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span>Saved!</span>
                  </>
                ) : (
                  <>
                    <Key className="w-4 h-4" />
                    <span>Save Key</span>
                  </>
                )}
              </button>

              <button
                onClick={handleTestGemini}
                disabled={testingKey}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-white/10 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Activity className="w-3.5 h-3.5 text-cyan-400" />
                <span>{testingKey ? 'Testing...' : 'Test AI'}</span>
              </button>
            </div>

            {testResult && (
              <div className="p-2.5 rounded-xl bg-slate-950/80 border border-indigo-500/20 text-xs text-slate-300">
                {testResult}
              </div>
            )}
          </div>
        </div>
        )}

        {/* Language Selection */}
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Globe className="w-5 h-5 text-cyan-400" />
            <div>
              <h3 className="text-sm font-bold text-white">Default Advisory Language</h3>
              <p className="text-xs text-slate-400">Select language for AI copilot insights and market commentary</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setLanguage('en')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                language === 'en'
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'bg-slate-950 text-slate-400 border-white/5'
              }`}
            >
              English
            </button>
            <button
              onClick={() => setLanguage('te')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                language === 'te'
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'bg-slate-950 text-slate-400 border-white/5'
              }`}
            >
              తెలుగు (Telugu)
            </button>
          </div>
        </div>

        {/* Profile & Account Identity Header */}
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center font-black text-cyan-300 text-xs">
              {user?.public_user_id || `AP-${1000 + (user?.id || 0)}`}
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
                {user?.full_name || 'AutoPilot Trader'}
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  ID: {user?.public_user_id || `AP-${1000 + (user?.id || 0)}`}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
                  {isOwnerDemo
                    ? 'OWNER'
                    : `${(user?.plan_tier || 'TRIAL').toUpperCase()} • ${user?.plan_days_left ?? 7}d left`}
                </span>
              </h3>
              <p className="text-xs text-slate-400">{user?.email || 'Isolated Paper Account'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void api.downloadWeeklyPdf(7)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 cursor-pointer flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              Weekly PDF
            </button>
            {isOwnerDemo && (
            <button
              onClick={handleSendWeeklyPdf}
              disabled={weeklyPdfBusy}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {weeklyPdfBusy ? 'Sending...' : 'Send PDF to Telegram'}
            </button>
            )}
          </div>
          {weeklyPdfMsg && <p className="w-full text-xs text-emerald-400">{weeklyPdfMsg}</p>}
        </div>

        {/* 1-Click Per-Client Telegram Auto-Linking */}
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-sky-500/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                Personal Telegram Alerts (@{tgLinkInfo?.bot_username || 'UltronTrading_bot'})
                {tgLinkInfo?.linked && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    LINKED ({tgLinkInfo.masked_chat_id})
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-400">
                100% Free unlimited trade, Stop-Loss &amp; Weekly PDF alerts straight to your own Telegram
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={tgLinkInfo?.deep_link || `https://t.me/UltronTrading_bot?start=${user?.public_user_id || ''}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40"
              >
                1. Open Bot &amp; Tap Start
              </a>
              <button
                onClick={handleSyncTelegramLink}
                disabled={tgSyncBusy}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 cursor-pointer disabled:opacity-50"
              >
                {tgSyncBusy ? 'Checking...' : '2. Verify & Link'}
              </button>
            </div>
          </div>
          {tgSyncMsg && <p className="text-xs text-sky-300">{tgSyncMsg}</p>}
        </div>

        {/* 30-Day Real NSE Candle Options Backtest Simulator */}
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-purple-500/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">30-Day Real NSE Candle Backtest Simulator</h3>
              <p className="text-xs text-slate-400">
                Test how each Risk Mode performed over the last 30 trading sessions on real NSE historical candles
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={btSymbol}
                onChange={(e) => setBtSymbol(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-white/10 text-white"
              >
                <option value="NIFTY">NIFTY</option>
                <option value="BANKNIFTY">BANKNIFTY</option>
                <option value="FINNIFTY">FINNIFTY</option>
                <option value="RELIANCE">RELIANCE</option>
                <option value="TCS">TCS</option>
                <option value="INFY">INFY</option>
              </select>
              <select
                value={btMode}
                onChange={(e) => setBtMode(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-white/10 text-white"
              >
                <option value="SAFE_GUARD">Safe Guard (-12% SL)</option>
                <option value="BALANCED">Balanced (-15% SL)</option>
                <option value="AGGRESSIVE">Aggressive (-20% SL)</option>
              </select>
              <button
                onClick={handleRunBacktest}
                disabled={btBusy}
                className="px-3 py-1.5 rounded-xl font-bold bg-purple-500/25 hover:bg-purple-500/35 text-purple-200 border border-purple-500/40 cursor-pointer disabled:opacity-50"
              >
                {btBusy ? 'Running...' : 'Run 30-Day Test'}
              </button>
            </div>
          </div>
          {btError && <p className="text-xs text-rose-400">{btError}</p>}
          {btResult && (
            <div className="space-y-2 pt-1">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10">
                  <span className="text-[10px] text-slate-400 block">Net P&amp;L (₹20k Start)</span>
                  <span className={`font-bold ${btResult.net_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {btResult.net_pnl >= 0 ? '+' : ''}
                    {formatINR(btResult.net_pnl)} ({btResult.return_pct}%)
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10">
                  <span className="text-[10px] text-slate-400 block">Win Rate</span>
                  <span className="font-bold text-cyan-300">
                    {btResult.win_rate_pct}% ({btResult.wins}W / {btResult.losses}L)
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10">
                  <span className="text-[10px] text-slate-400 block">Total Trades</span>
                  <span className="font-bold text-white">{btResult.total_trades}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10">
                  <span className="text-[10px] text-slate-400 block">Max Drawdown</span>
                  <span className="font-bold text-amber-300">{btResult.max_drawdown_pct}%</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10">
                  <span className="text-[10px] text-slate-400 block">Profit Factor</span>
                  <span className="font-bold text-emerald-300">{btResult.profit_factor}x</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Safety & Execution Mode (Owner PIN-Protected Presets) */}
        {isOwnerDemo && (
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <Lock className="w-5 h-5 text-emerald-400" />
              <div>
                <h3 className="text-sm font-bold text-white">Options Risk Protection Mode (PIN-Locked)</h3>
                <p className="text-xs text-slate-400">Safe preset prevents accidental changes; Vault PIN required to switch</p>
              </div>
            </div>
            <input
              type="password"
              value={riskPin}
              onChange={(e) => setRiskPin(e.target.value)}
              placeholder="Vault PIN"
              className="w-28 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/10 text-xs text-white"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(riskPresets.length > 0
              ? riskPresets
              : [
                  { mode: 'SAFE_GUARD', label: 'Safe Guard (Recommended)', description: '-12% SL | +15% Trail | 40% Cap' },
                  { mode: 'BALANCED', label: 'Balanced', description: '-15% SL | +12% Trail | 60% Cap' },
                  { mode: 'AGGRESSIVE', label: 'Aggressive', description: '-20% SL | +10% Trail | 100% Cap' },
                ]
            ).map((preset) => (
              <button
                key={preset.mode}
                onClick={() => handleChangeRiskMode(preset.mode)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  riskMode === preset.mode
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-white'
                    : 'bg-slate-950/60 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <div className="text-xs font-bold flex items-center justify-between">
                  <span>{preset.label}</span>
                  {riskMode === preset.mode && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{preset.description}</p>
              </button>
            ))}
          </div>
          {riskStatus && <p className="text-xs text-amber-300">{riskStatus}</p>}
        </div>
        )}

        {/* Consent-Based Support Access (Privacy Guard) */}
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-cyan-400" />
              <div>
                <h3 className="text-sm font-bold text-white">Support Access (User Permission Required)</h3>
                <p className="text-xs text-slate-400">Your data stays private. Grant temporary 15-minute support access only when you share a code.</p>
              </div>
            </div>
            {supportStatus.active ? (
              <button
                onClick={handleRevokeSupportCode}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 cursor-pointer"
              >
                Revoke ({supportStatus.code})
              </button>
            ) : (
              <button
                onClick={handleGenerateSupportCode}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 cursor-pointer"
              >
                Grant 15m Access Code
              </button>
            )}
          </div>
          {supportStatus.active && (
            <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-xs text-cyan-200 flex items-center justify-between">
              <span>Active Support Code: <strong className="font-mono text-white">{supportStatus.code}</strong></span>
              <span>Expires: {supportStatus.expires_at}</span>
            </div>
          )}
          {isOwnerDemo && (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={supportCodeInput}
              onChange={(e) => setSupportCodeInput(e.target.value)}
              placeholder="Support Team: Enter SUP-XXXX code"
              className="flex-1 px-3 py-1.5 rounded-xl bg-slate-950 border border-white/10 text-xs text-white"
            />
            <button
              onClick={handleEnterSupportCode}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 cursor-pointer"
            >
              Connect
            </button>
          </div>
          )}
          {supportMsg && <p className="text-xs text-cyan-300">{supportMsg}</p>}
        </div>

        {/* Owner-Only: 1-Click Backup Restore & User Activity Directory */}
        {isOwnerDemo && (
          <div className="space-y-4">
            {/* 1-Click Restore from Telegram Backup JSON */}
            <div className="p-5 rounded-2xl bg-slate-900/80 border border-indigo-500/25 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">1-Click Restore from Telegram Backup (.json)</h3>
                  <p className="text-xs text-slate-400">
                    Upload your daily Telegram JSON backup to restore balances &amp; missing trades without duplicates
                  </p>
                </div>
                <label className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 cursor-pointer">
                  {restoreBusy ? 'Restoring...' : 'Upload Backup JSON'}
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleRestoreBackupFile}
                    disabled={restoreBusy}
                    className="hidden"
                  />
                </label>
              </div>
              {restoreMsg && <p className="text-xs text-emerald-300">{restoreMsg}</p>}
            </div>

            {/* Owner-Only User Activity & Session Directory (AP-XXXX) */}
            <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Registered Users &amp; Session Activity ({adminUsers.length})</h3>
                  <p className="text-xs text-slate-400">
                    Privacy-safe overview: User ID, online status, last IST login/logout &amp; trade counts
                  </p>
                </div>
                <button
                  onClick={loadAdminUsers}
                  disabled={usersLoading}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 cursor-pointer disabled:opacity-50"
                >
                  {usersLoading ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-white/10">
                      <th className="py-2 pr-3">User ID</th>
                      <th className="py-2 pr-3">Account</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Last Seen (IST)</th>
                      <th className="py-2 pr-3">Plan</th>
                      <th className="py-2 pr-3 text-right">F&amp;O / Equity Trades</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {adminUsers.map((u) => (
                      <tr key={u.id} className="text-slate-200">
                        <td className="py-2 pr-3 font-mono font-bold text-cyan-300">{u.public_user_id}</td>
                        <td className="py-2 pr-3">
                          <div className="font-semibold">{u.full_name}</div>
                          <div className="text-[11px] text-slate-400">{u.email}</div>
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              u.is_online
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-slate-800 text-slate-400 border border-white/10'
                            }`}
                          >
                            {u.is_online ? 'ONLINE' : u.last_event || 'OFFLINE'}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-slate-300">
                          {u.last_seen_ist}
                          {u.last_duration_minutes != null ? ` (${u.last_duration_minutes}m)` : ''}
                        </td>
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                              {u.plan_tier || 'TRIAL'} ({u.plan_days_left ?? 7}d)
                            </span>
                            {u.plan_tier !== 'OWNER' && (
                              <button
                                onClick={() => handleUpgradeUserPlan(u.id, u.plan_tier === 'PRO' ? 'TRIAL' : 'PRO', u.plan_tier === 'PRO' ? 7 : 30)}
                                className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 cursor-pointer"
                              >
                                {u.plan_tier === 'PRO' ? 'Set Trial' : 'Upgrade PRO'}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono">
                          {u.options_trades_count} / {u.equity_trades_count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Angel One Live Trading Readiness & PIN-Locked Paper <-> Live Switch */}
            <div className="p-5 rounded-2xl bg-slate-900/80 border border-amber-500/25 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    Angel One Live Trading Readiness &amp; Pre-Check
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        readiness?.is_live_broker_routing
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      }`}
                    >
                      {readiness?.is_live_broker_routing ? 'LIVE ORDERS' : 'PAPER SANDBOX'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Verify Angel One TOTP health, NSE lot sizes, and Vault PIN before Paper ↔ Live switch
                  </p>
                </div>
                <button
                  onClick={loadBrokerReadiness}
                  disabled={readinessLoading}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 cursor-pointer disabled:opacity-50"
                >
                  {readinessLoading ? 'Checking...' : 'Run Pre-Check'}
                </button>
              </div>

              {readiness?.checks && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {readiness.checks.map((c: any) => (
                    <div
                      key={c.key}
                      className={`p-3 rounded-xl border text-xs ${
                        c.ok
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                      }`}
                    >
                      <div className="font-bold flex items-center justify-between">
                        <span>{c.label}</span>
                        <span>{c.ok ? 'READY' : 'PENDING'}</span>
                      </div>
                      <div className="text-[11px] text-slate-300 mt-1">{c.detail}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={brokerAck}
                    onChange={(e) => setBrokerAck(e.target.checked)}
                    className="rounded border-white/20"
                  />
                  <span>I verified TOTP, NSE lot sizes &amp; risk limits</span>
                </label>
                <input
                  type="password"
                  value={brokerPin}
                  onChange={(e) => setBrokerPin(e.target.value)}
                  placeholder="Vault PIN"
                  className="w-28 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/10 text-xs text-white"
                />
                <button
                  onClick={() => handleSwitchBrokerMode(!readiness?.is_live_broker_routing)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    readiness?.is_live_broker_routing
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  }`}
                >
                  {readiness?.is_live_broker_routing ? 'Switch to PAPER' : 'Switch to LIVE'}
                </button>
              </div>
              {brokerSwitchMsg && <p className="text-xs text-amber-300">{brokerSwitchMsg}</p>}
            </div>
          </div>
        )}

        {/* Reset Capital Option */}
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Reset Virtual Paper Capital</h3>
            <p className="text-xs text-slate-400">
              Clear paper trades and reset ledger balance to starting cash ({formatINR(portfolio?.initial_cash || 5000)})
            </p>
          </div>
          <button
            onClick={() => {
              const initial = portfolio?.initial_cash || 5000.00;
              if (window.confirm(`Reset virtual portfolio to initial cash of INR ${initial.toFixed(2)}?`)) {
                resetCapital(initial);
              }
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-white/10 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Balance</span>
          </button>
        </div>
      </div>

      <BrokerBridgeModal
        isOpen={showBrokerModal}
        onClose={() => setShowBrokerModal(false)}
        onConfigSaved={loadOptionsPortfolio}
      />
      <WhatsAppSettingsModal isOpen={showWhatsAppModal} onClose={() => setShowWhatsAppModal(false)} />
      <TaxAndChargesModal isOpen={showTaxModal} onClose={() => setShowTaxModal(false)} />
    </div>
  );
};
