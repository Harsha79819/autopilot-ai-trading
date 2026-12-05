import React, { useState } from 'react';
import {
  Sparkles,
  ShieldCheck,
  BarChart2,
  Lock,
  Bot,
  BookOpen,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Globe
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { GmailAuthPanel } from './GmailAuthPanel';

/**
 * Full-screen landing & login gate shown immediately when opening the link
 * before selecting either the Owner Present Demo (demo@autopilot.ai) or Gmail login.
 */
export const WelcomeLoginGate: React.FC = () => {
  const { login, isLoading } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleEnterPresentDemo = async () => {
    setFeedback(null);
    try {
      await login('demo@autopilot.ai', 'demo1234');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Demo login failed' });
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0F1D] text-slate-100 relative overflow-y-auto flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="liquid-mesh-overlay" />
      <div className="orb-container">
        <div className="orb-blue" />
        <div className="orb-violet" />
        <div className="orb-cyan" />
      </div>

      <div className="relative z-10 w-full max-w-4xl space-y-5 my-auto">
        {/* Top Brand + Language Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/85 border border-slate-800 rounded-2xl px-4 py-3 backdrop-blur-md shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black text-white tracking-tight">
                AutoPilot AI <span className="text-cyan-400">Trading Desk</span>
              </h1>
              <p className="text-[11px] text-slate-400">
                {t('100% సేఫ్ పేపర్ ట్రేడింగ్ & AI ఆప్షన్స్ గార్డియన్', '100% Paper Trading Sandbox • Live NSE/Option Analytics')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLanguage}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-cyan-400" />
            <span>{language === 'te' ? 'తెలుగు / EN' : 'EN / తెలుగు'}</span>
          </button>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
              feedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Two Main Paths: 1. Present Owner Demo vs 2. Gmail Login for Others */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column (5 cols): Present Demo + Starter Guide */}
          <div className="lg:col-span-5 space-y-4">
            {/* Present Owner Demo Card */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-950/75 via-slate-900 to-slate-900 border border-indigo-500/40 shadow-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-lg">⭐</span>
                  <h2 className="text-sm font-black text-white">
                    {t('ప్రస్తుత డెమో ఖాతా (Owner Demo)', 'Present Demo Account')}
                  </h2>
                </div>
                <span className="text-[9px] px-2 py-0.5 rounded-full bg-indigo-500/25 text-indigo-300 font-mono font-bold border border-indigo-400/30">
                  LIVE DATA
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-950/80 border border-white/5 font-mono text-[11px] text-slate-300 space-y-1">
                <div>
                  Account: <strong className="text-white">demo@autopilot.ai</strong>
                </div>
                <div className="text-[10px] text-emerald-400">
                  ✓ {t('మీ ప్రస్తుత ట్రేడ్లు, Capital Vault & హిస్టరీ అన్నీ ఇక్కడే ఉంటాయి.', 'Keeps all your existing trades, Capital Vault & P&L history.')}
                </div>
              </div>

              <button
                type="button"
                disabled={isLoading}
                onClick={handleEnterPresentDemo}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <span>{isLoading ? t('ఓపెన్ అవుతోంది...', 'Opening...') : t('ప్రస్తుత డెమో లోకి వెళ్ళండి', 'Enter Present Demo Desk')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Step-by-Step Guide Card (Specifically helpful for Gmail New Users) */}
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 shadow-xl">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-400" />
                <h3 className="text-xs font-black text-white uppercase tracking-wider">
                  {t('కొత్త యూజర్ల గైడ్ (How to Use)', 'Beginner Guide for Gmail Users')}
                </h3>
              </div>

              <div className="space-y-2.5 text-[11px] text-slate-300 leading-relaxed">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white">{t('1. ₹5,000 ఫ్రెష్ బ్యాలెన్స్:', '1. Isolated ₹5,000 Balance:')}</strong>{' '}
                    {t('మీ Gmail తో లాగిన్ అయితే మీకు ప్రత్యేక ₹5,000 వర్చువల్ క్యాష్ వస్తుంది (నిజమైన డబ్బు రిస్క్ లేదు).', 'Logging in with Gmail creates your own ₹5,000 paper account, completely separate from Owner Demo.')}
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white">{t('2. AutoPilot ON / OFF:', '2. AutoPilot Guardrails:')}</strong>{' '}
                    {t('AutoPilot ఆన్ చేస్తే రోజు కనిష్ట ధర (Dip ≤35%) వద్ద ఆప్షన్స్ కొంటుంది, -20% SL & 15:10 IST వద్ద ఆటో ఎగ్జిట్ చేస్తుంది.', 'AutoPilot scans 8 F&O stocks, buys near Day Low dips, skips Day High peaks (>75%), and guards with -20% SL.')}
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <BarChart2 className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white">{t('3. Manual Dip Scanner & Chart:', '3. Manual 1-Click Dip Buy:')}</strong>{' '}
                    {t('ప్రతి ఆప్షన్ Start → Peak → Least → Current ధరలు & క్యాండిల్ చార్ట్ చూసి 1-క్లిక్ తో మీరే BUY చేయవచ్చు.', 'Check Start → Peak → Least → Current prices & live candles before placing 1-click manual buys.')}
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white">{t('4. Capital Safety Vault:', '4. Capital Safety Vault:')}</strong>{' '}
                    {t('వచ్చిన లాభాలను PIN-protected Vault లో సేఫ్‌గా దాచుకోవచ్చు.', 'Transfer profits into your PIN-protected Vault anytime to lock gains.')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (7 cols): Gmail Login / Create Account */}
          <div className="lg:col-span-7">
            <GmailAuthPanel
              isActive={true}
              onSuccess={(msg) => setFeedback({ type: 'success', message: msg })}
              onError={(msg) => setFeedback({ type: 'error', message: msg })}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
