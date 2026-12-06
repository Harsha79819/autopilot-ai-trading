import React, { useState } from 'react';
import {
  Bot,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Globe,
  ShieldCheck,
  Sparkles,
  Lock,
  BarChart2,
  Zap,
  TrendingUp
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { GmailAuthPanel } from './GmailAuthPanel';

/**
 * Professional Fintech Website Landing + Compact Login/Register Gate.
 * Shows platform capabilities on the left and short OTP-verified Login/Register + Live Demo on the right.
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

  const FEATURES = [
    {
      icon: TrendingUp,
      color: 'text-cyan-400',
      bg: 'bg-cyan-500/10 border-cyan-500/20',
      title: t('లైవ్ NSE & ఆప్షన్స్ చైన్', 'Live NSE & Options Chain'),
      desc: t('NIFTY, BANKNIFTY & టాప్ స్టాక్స్ రియల్-టైమ్ Greeks తో.', 'NIFTY, BANKNIFTY & top F&O stocks with live Black-Scholes Greeks.'),
    },
    {
      icon: BarChart2,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10 border-emerald-500/20',
      title: t('లీస్ట్-ప్రైస్ డిప్ స్కానర్', 'Least-Price Dip Scanner'),
      desc: t('Start → Peak → Least → Current ధరలు & 1-క్లిక్ మాన్యువల్ BUY.', 'Tracks intraday Start → Peak → Least → Current with 1-click buy.'),
    },
    {
      icon: ShieldCheck,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10 border-amber-500/20',
      title: t('-20% SL & ఆటో రిస్క్ గార్డ్', 'Strict Risk Guardrails'),
      desc: t('ఆటోమేటిక్ -20% Stop-Loss, ట్రైలింగ్ లాభాలు & 15:10 IST ఎగ్జిట్.', 'Automated -20% Hard SL, trailing profit lock & 15:10 IST exit.'),
    },
    {
      icon: Lock,
      color: 'text-indigo-400',
      bg: 'bg-indigo-500/10 border-indigo-500/20',
      title: t('సేఫ్టీ వాల్ట్ & టాక్స్ లెడ్జర్', 'Safety Vault & Tax Ledger'),
      desc: t('PIN-రక్షిత లాభాల వాల్ట్ మరియు రియల్ STT/బ్రోకరేజ్ రిపోర్ట్.', 'PIN-protected profit vault with realistic Indian F&O tax ledger.'),
    },
  ];

  return (
    <div className="min-h-screen bg-[#0A0F1D] text-slate-100 relative overflow-y-auto flex flex-col">
      <div className="liquid-mesh-overlay" />
      <div className="orb-container">
        <div className="orb-blue" />
        <div className="orb-violet" />
        <div className="orb-cyan" />
      </div>

      {/* Top Website Header */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-black text-white tracking-tight">AutoPilot AI</span>
              <span className="hidden sm:inline-block text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
                Paper Trading Platform
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={handleEnterPresentDemo}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-xs font-bold text-indigo-200 transition cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>{t('లైవ్ డెమో చూడండి', 'Live Demo')}</span>
          </button>

          <button
            type="button"
            onClick={toggleLanguage}
            className="px-2.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-[11px] font-bold text-slate-300 flex items-center gap-1.5 cursor-pointer"
            title="Switch Language (English / Telugu)"
          >
            <Globe className="w-3.5 h-3.5 text-cyan-400" />
            <span>{language === 'te' ? 'తెలుగు' : 'EN'}</span>
          </button>
        </div>
      </header>

      {/* Main Split Hero + Compact Auth Card */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-8 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left: Platform Showcase (What AutoPilot AI Does) */}
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[11px] font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('₹5,000 వర్చువల్ క్యాష్ • 100% రిస్క్-ఫ్రీ', '₹5,000 Virtual Capital • 100% Risk-Free Sandbox')}</span>
            </div>

            <div className="space-y-2.5">
              <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                {t(
                  'స్మార్ట్ AI పేపర్ ట్రేడింగ్ & ఆప్షన్స్ ఇంటెలిజెన్స్',
                  'Smart AI Paper Trading & Options Intelligence'
                )}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xl">
                {t(
                  'లైవ్ NSE డేటా, క్యాండిల్‌స్టిక్ డిప్ స్కానర్, మరియు ఆటోమేటెడ్ -20% స్టాప్-లాస్ రక్షణతో ఈక్విటీ & F&O ఆప్షన్స్ ట్రేడింగ్‌ను సురక్షితంగా ప్రాక్టీస్ చేయండి.',
                  'Practice Indian Equities & NSE F&O Options with live market feeds, AI dip-buying signals, and automated risk guardrails before risking real capital.'
                )}
              </p>
            </div>

            {/* 4 Clean Capability Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FEATURES.map((f) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.title}
                    className="p-3.5 rounded-2xl bg-slate-900/75 border border-slate-800/90 backdrop-blur-sm space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <div className={`w-7 h-7 rounded-lg border flex items-center justify-center ${f.bg}`}>
                        <Icon className={`w-4 h-4 ${f.color}`} />
                      </div>
                      <h3 className="text-xs font-bold text-white">{f.title}</h3>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{f.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Compact Login / Register Card */}
          <div className="lg:col-span-5 w-full max-w-md mx-auto space-y-3">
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

            <GmailAuthPanel
              isActive={true}
              onSuccess={(msg) => setFeedback({ type: 'success', message: msg })}
              onError={(msg) => setFeedback({ type: 'error', message: msg })}
            />

            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <div className="flex-1 h-px bg-slate-800" />
              <span>{t('లేదా', 'or')}</span>
              <div className="flex-1 h-px bg-slate-800" />
            </div>

            <button
              type="button"
              disabled={isLoading}
              onClick={handleEnterPresentDemo}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-indigo-500/35 text-xs font-bold text-indigo-200 flex items-center justify-between transition cursor-pointer disabled:opacity-50"
            >
              <span className="flex items-center gap-2">
                <span>⭐</span>
                <span>{t('లైవ్ డెమో ఖాతాలోకి వెళ్ళండి', 'Try Live Demo Account')}</span>
              </span>
              <ArrowRight className="w-4 h-4 text-indigo-400" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
