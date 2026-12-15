import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  ShieldCheck,
  CheckCircle2,
  LogOut,
  Cpu,
  Bell,
  Lock,
  Sparkles,
  Sliders,
  RotateCcw,
  PlusCircle,
  Key,
  IndianRupee,
  Zap
} from 'lucide-react';
import { GmailAuthPanel } from './GmailAuthPanel';
import { useAuth } from '../../context/AuthContext';
import { useTrading } from '../../context/TradingContext';
import { useLanguage } from '../../context/LanguageContext';
import { formatINR } from '../../utils/currency';
import { api, authFetch } from '../../services/api';
import type { OptionsPortfolio } from '../../types';
import { BrokerBridgeModal } from '../options/BrokerBridgeModal';
import { WhatsAppSettingsModal } from '../options/WhatsAppSettingsModal';
import { CapitalVaultManager } from '../options/CapitalVaultManager';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'PROFILE' | 'ACCOUNTS';
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'PROFILE'
}) => {
  const { user, login, register, logout, isLoading } = useAuth();
  const { portfolio, refreshPortfolio, depositCapital, resetCapital } = useTrading();
  const { language, toggleLanguage } = useLanguage();

  const [activeTab, setActiveTab] = useState<'PROFILE' | 'ACCOUNTS'>(initialTab);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [optionsPortfolio, setOptionsPortfolio] = useState<OptionsPortfolio | null>(null);
  const [vaultLocked, setVaultLocked] = useState<number>(0);
  const [togglingAutopilot, setTogglingAutopilot] = useState<boolean>(false);
  const [sensitiveUnlocked, setSensitiveUnlocked] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>('');
  const [verifyingPin, setVerifyingPin] = useState<boolean>(false);
  const [showBrokerModal, setShowBrokerModal] = useState<boolean>(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState<boolean>(false);
  const [showVaultPanel, setShowVaultPanel] = useState<boolean>(false);

  const isGuestAccount = Boolean(user?.email && user.email.startsWith('trader_'));

  const refreshProfileOptionsData = () => {
    Promise.allSettled([api.getOptionsPortfolio(), api.getVaultStatus()]).then(([optRes, vaultRes]) => {
      if (optRes.status === 'fulfilled') {
        setOptionsPortfolio(optRes.value);
      }
      if (vaultRes.status === 'fulfilled') {
        setVaultLocked(vaultRes.value.profit_vault_locked ?? 0);
      }
    });
  };

  useEffect(() => {
    if (!isOpen || !user) return;
    let cancelled = false;
    Promise.allSettled([api.getOptionsPortfolio(), api.getVaultStatus()]).then(([optRes, vaultRes]) => {
      if (cancelled) return;
      if (optRes.status === 'fulfilled') {
        setOptionsPortfolio(optRes.value);
      }
      if (vaultRes.status === 'fulfilled') {
        setVaultLocked(vaultRes.value.profit_vault_locked ?? 0);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleVerifyOwnerPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    setVerifyingPin(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/options/vault/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinInput.trim() }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Invalid Security PIN');
      }
      setSensitiveUnlocked(true);
      setPinInput('');
      setFeedback({ type: 'success', message: 'Owner sensitive settings unlocked!' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'PIN verification failed' });
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleToggleAutopilot = async () => {
    setTogglingAutopilot(true);
    setFeedback(null);
    try {
      const res = await api.toggleOptionsAutopilot();
      setOptionsPortfolio((prev) => (prev ? { ...prev, is_autopilot_enabled: res.is_autopilot_enabled } : prev));
      setFeedback({
        type: 'success',
        message: res.message || `AutoPilot ${res.is_autopilot_enabled ? 'ON' : 'OFF'}`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to toggle AutoPilot',
      });
    } finally {
      setTogglingAutopilot(false);
    }
  };

  // Switch to Email/Password Login form (credentials required)
  const handleSelectPrimaryProfile = () => {
    setFeedback({
      type: 'success',
      message: 'Please enter your Email & Password credentials in the Sign In form.',
    });
    setActiveTab('ACCOUNTS');
  };

  // Generate Isolated Guest Profile with Clean ₹5,000
  const handleCreateIsolatedProfile = async () => {
    setFeedback(null);
    try {
      const randomId = Math.floor(1000 + Math.random() * 9000);
      const guestEmail = `trader_${randomId}@autopilot.ai`;
      const guestPass = `Ap!${Math.random().toString(36).slice(2, 10)}9`;
      const guestName = `Guest Trader #${randomId}`;
      await register(guestEmail, guestPass, guestName);
      await refreshPortfolio();
      setFeedback({ type: 'success', message: `Generated new isolated profile with clean ₹5,000 cash!` });
      setTimeout(() => {
        setFeedback(null);
        onClose();
      }, 900);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Profile generation failed' });
    }
  };

  const handleQuickDeposit = async (amt: number) => {
    try {
      await depositCapital(amt, 'Sandbox Top-up via User Profile Settings');
      setFeedback({ type: 'success', message: `Added ${formatINR(amt)} to sandbox balance!` });
      setTimeout(() => setFeedback(null), 1500);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Deposit failed' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 font-bold">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                User Profile & Settings
              </h3>
              <span className="text-[10px] text-slate-400 font-mono">AutoPilot AI Trading Platform</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white bg-slate-800/80 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-4 pt-3 pb-1 bg-slate-900">
          <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('PROFILE')}
              className={`flex-1 py-1.5 rounded-lg text-center transition-all cursor-pointer ${
                activeTab === 'PROFILE'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              👤 Profile & Settings
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ACCOUNTS')}
              className={`flex-1 py-1.5 rounded-lg text-center transition-all cursor-pointer ${
                activeTab === 'ACCOUNTS'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              🔄 Account Switcher
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-4 overflow-y-auto space-y-4">

          {/* Feedback Alert */}
          {feedback && (
            <div
              className={`text-xs p-2.5 rounded-xl border flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.message}</span>
            </div>
          )}

          {/* TAB 1: PROFILE & SETTINGS */}
          {activeTab === 'PROFILE' && (
            <div className="space-y-3.5">
              
              {/* Active User Card */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-slate-950 to-slate-900 border border-slate-800 shadow-md">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center font-bold text-white text-sm shadow-md shadow-cyan-500/20">
                      {user?.full_name ? user.full_name.slice(0, 2).toUpperCase() : 'PT'}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">
                        {user?.full_name || 'Pro Trader (Primary Desk)'}
                      </div>
                      <div className="text-[11px] font-mono text-cyan-400">
                        {user?.email || 'demo@autopilot.ai'}
                      </div>
                    </div>
                  </div>
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono font-bold">
                    ACTIVE
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-3 text-xs">
                  <div className="bg-slate-950/60 p-2.5 rounded-xl border border-white/5">
                    <span className="text-slate-500 text-[10px] block">Equity Available Cash</span>
                    <span className="text-sm font-mono font-bold text-white">
                      {formatINR(portfolio?.cash_balance ?? 0)}
                    </span>
                  </div>
                  <div className="bg-slate-950/60 p-2.5 rounded-xl border border-white/5">
                    <span className="text-slate-500 text-[10px] block">Equity Net P&L</span>
                    <span className={`text-sm font-mono font-bold ${(portfolio?.metrics?.net_pnl ?? portfolio?.realized_pnl ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {(portfolio?.metrics?.net_pnl ?? portfolio?.realized_pnl ?? 0) >= 0 ? '+' : ''}
                      {formatINR(portfolio?.metrics?.net_pnl ?? portfolio?.realized_pnl ?? 0)}
                    </span>
                  </div>
                </div>
              </div>

              {/* F&O Virtual Desk & Money Summary */}
              <div className="bg-gradient-to-br from-indigo-950/60 via-slate-900/90 to-slate-950 p-3.5 rounded-xl border border-indigo-500/25 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                      <IndianRupee className="w-4 h-4 text-amber-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold tracking-wide text-white flex items-center gap-1.5">
                        <span>F&O VIRTUAL DESK</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        ₹5,000 Virtual Capital · 1-LOT (-20% SL)
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleAutopilot}
                    disabled={togglingAutopilot}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                      optionsPortfolio?.is_autopilot_enabled
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                        : 'bg-slate-800 text-slate-300 border-white/10 hover:bg-slate-700'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    AutoPilot: {optionsPortfolio?.is_autopilot_enabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="bg-slate-950/70 p-2 rounded-lg border border-white/5">
                    <span className="text-slate-500 text-[10px] block">F&O Cash (₹)</span>
                    <span className="text-xs font-mono font-bold text-white">
                      {formatINR(optionsPortfolio?.cash_balance ?? 0)}
                    </span>
                  </div>
                  <div className="bg-slate-950/70 p-2 rounded-lg border border-white/5">
                    <span className="text-slate-500 text-[10px] block">Safety Vault (₹)</span>
                    <span className="text-xs font-mono font-bold text-amber-400">
                      {sensitiveUnlocked && !isGuestAccount ? formatINR(vaultLocked) : '••••••'}
                    </span>
                  </div>
                  <div className="bg-slate-950/70 p-2 rounded-lg border border-white/5">
                    <span className="text-slate-500 text-[10px] block">F&O P&L</span>
                    <span className={`text-xs font-mono font-bold ${(optionsPortfolio?.realized_pnl ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {(optionsPortfolio?.realized_pnl ?? 0) >= 0 ? '+' : ''}
                      {formatINR(optionsPortfolio?.realized_pnl ?? 0)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Owner Sensitive Controls Shield */}
              {!isGuestAccount && (
                <div className="p-3 rounded-2xl bg-slate-950/90 border border-amber-500/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-white">
                          {sensitiveUnlocked ? 'Owner Sensitive Settings (Unlocked)' : 'Sensitive Data Protected'}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {sensitiveUnlocked
                            ? 'Angel One Broker, WhatsApp Alerts & Safety Vault active'
                            : 'Hidden from Demo & Email logins — Enter PIN to unlock'}
                        </div>
                      </div>
                    </div>
                    {sensitiveUnlocked && (
                      <button
                        type="button"
                        onClick={() => {
                          setSensitiveUnlocked(false);
                          setShowVaultPanel(false);
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold border border-slate-700"
                      >
                        Lock
                      </button>
                    )}
                  </div>

                  {!sensitiveUnlocked ? (
                    <form onSubmit={handleVerifyOwnerPin} className="flex gap-2">
                      <input
                        type="password"
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value)}
                        placeholder="Enter Owner PIN"
                        maxLength={10}
                        className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white font-mono outline-none focus:border-amber-400"
                      />
                      <button
                        type="submit"
                        disabled={verifyingPin || !pinInput.trim()}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition cursor-pointer"
                      >
                        {verifyingPin ? '...' : 'Unlock'}
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setShowBrokerModal(true)}
                          className="p-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-bold flex flex-col items-center gap-1 cursor-pointer"
                        >
                          <Cpu className="w-4 h-4" />
                          <span>Broker Link</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowWhatsAppModal(true)}
                          className="p-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold flex flex-col items-center gap-1 cursor-pointer"
                        >
                          <Bell className="w-4 h-4" />
                          <span>WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowVaultPanel((v) => !v)}
                          className="p-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[11px] font-bold flex flex-col items-center gap-1 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>Safety Vault</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          setFeedback(null);
                          try {
                            const res = await authFetch('/api/options/backup-telegram', { method: 'POST' });
                            const data = await res.json().catch(() => ({}));
                            if (!res.ok) throw new Error(data.detail || 'Backup failed');
                            setFeedback({ type: 'success', message: '☁️ Backup JSON sent to your Telegram Bot!' });
                          } catch (err: any) {
                            setFeedback({ type: 'error', message: err?.message || 'Backup failed' });
                          }
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>☁️ Backup All Trades &amp; Vault to Telegram Now</span>
                      </button>
                      {showVaultPanel && (
                        <div className="pt-2 border-t border-slate-800">
                          <CapitalVaultManager onTransferComplete={refreshProfileOptionsData} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Core System Settings */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                  System & Risk Settings
                </span>

                <div className="rounded-2xl bg-slate-950/80 border border-slate-800 divide-y divide-slate-800/60 text-xs">
                  
                  {/* Broker Bridge */}
                  <div className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Cpu className="w-4 h-4 text-cyan-400" />
                      <div>
                        <div className="font-semibold text-white">Broker Bridge Gateway</div>
                        <div className="text-[10px] text-slate-400">Paper Sandbox (Angel One & Zerodha Ready)</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                      SANDBOX
                    </span>
                  </div>

                  {/* Risk Parameters */}
                  <div className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <div>
                        <div className="font-semibold text-white">Autonomous Risk Limits</div>
                        <div className="text-[10px] text-slate-400">-20% Stop Loss • +40% Target • 15:10 IST EOD</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                      ENFORCED
                    </span>
                  </div>

                  {/* App Security */}
                  <div className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Lock className="w-4 h-4 text-amber-400" />
                      <div>
                        <div className="font-semibold text-white">Biometric & Phone App Lock</div>
                        <div className="text-[10px] text-slate-400">Pre-armed for live Demat order authorization</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                      STANDBY
                    </span>
                  </div>

                  {/* Language Setting */}
                  <div className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Sliders className="w-4 h-4 text-indigo-400" />
                      <div>
                        <div className="font-semibold text-white">Language / భాష</div>
                        <div className="text-[10px] text-slate-400">Current: {language === 'te' ? 'తెలుగు' : 'English'}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={toggleLanguage}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition cursor-pointer"
                    >
                      {language === 'te' ? 'Switch to EN' : 'తెలుగు లోకి మార్చు'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Capital Management */}
              <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Sandbox Capital Top-up
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickDeposit(5000)}
                    className="flex-1 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 text-xs font-bold border border-cyan-500/30 transition cursor-pointer"
                  >
                    +₹5,000 Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickDeposit(10000)}
                    className="flex-1 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs font-bold border border-indigo-500/30 transition cursor-pointer"
                  >
                    +₹10,000 Cash
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setFeedback(null);
                      try {
                        await resetCapital(5000);
                        await refreshPortfolio();
                        setFeedback({ type: 'success', message: 'Main Desk reset to clean ₹5,000!' });
                      } catch (err: any) {
                        setFeedback({ type: 'error', message: err?.message || 'Reset failed' });
                      }
                    }}
                    className="py-1.5 px-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 text-xs font-bold border border-rose-500/30 transition cursor-pointer flex items-center gap-1"
                    title="Reset Main Desk to ₹5,000"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset ₹5k
                  </button>
                </div>
              </div>

              {/* Platform PPT Guide PDF Download */}
              <a
                href="/AutoPilot_AI_Trading_Guide.pdf"
                download="AutoPilot_AI_Trading_Guide.pdf"
                className="w-full py-2.5 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-200 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <span>📘 Download Complete Platform Guide (PPT PDF)</span>
              </a>

              {/* Sign out */}
              <div className="pt-1 flex justify-between items-center">
                <span className="text-[11px] text-slate-500 font-mono">Logged in as {user?.email}</span>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    onClose();
                  }}
                  className="text-xs text-rose-400 hover:text-rose-300 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>

            </div>
          )}

          {/* TAB 2: ACCOUNT SWITCHER */}
          {activeTab === 'ACCOUNTS' && (
            <div className="space-y-3.5">

              {/* Profile Option 1: Shared Gmail Sign-In / Create Gmail Account */}
              <GmailAuthPanel
                isActive={isOpen && activeTab === 'ACCOUNTS'}
                onSuccess={async (msg) => {
                  await refreshPortfolio();
                  setFeedback({ type: 'success', message: msg });
                  setTimeout(() => {
                    setFeedback(null);
                    onClose();
                  }, 800);
                }}
                onError={(msg) => setFeedback({ type: 'error', message: msg })}
              />

              {/* Profile Option 2: Primary Trading Desk */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-950/60 to-slate-900 border border-indigo-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-base">⭐</span>
                    <span className="text-xs font-bold text-white">Primary Trading Profile</span>
                  </div>
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-mono font-bold">
                    VERIFIED
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/80 border border-white/5 font-mono text-[11px] text-slate-300 space-y-0.5">
                  <div>Sign in with your verified credentials via Email &amp; Password.</div>
                  <div className="text-[10px] text-emerald-400 pt-0.5">
                    ✓ Credentials required — strict per-user JWT isolation.
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleSelectPrimaryProfile}
                  className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  Sign In with Credentials
                </button>
              </div>

              {/* Profile Option 3: Quick Guest Profile */}
              <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                    <span className="text-xs font-bold text-white">Quick Guest Sandbox</span>
                  </div>
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-mono font-bold">
                    1-CLICK
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleCreateIsolatedProfile}
                  className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-200 font-bold text-xs transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 border border-slate-700"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>{isLoading ? 'Creating...' : 'Create Instant Guest Desk (₹5,000)'}</span>
                </button>
              </div>

            </div>
          )}

        </div>

      </div>

      <BrokerBridgeModal
        isOpen={showBrokerModal}
        onClose={() => setShowBrokerModal(false)}
        onConfigSaved={refreshProfileOptionsData}
      />
      <WhatsAppSettingsModal
        isOpen={showWhatsAppModal}
        onClose={() => setShowWhatsAppModal(false)}
        onConfigSaved={refreshProfileOptionsData}
      />
    </div>
  );
};
