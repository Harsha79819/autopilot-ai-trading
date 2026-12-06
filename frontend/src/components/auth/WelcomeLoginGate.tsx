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
 * Reflect.app-inspired Cosmic Obsidian & Violet Landing + Compact Login/Register Gate.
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
      color: 'text-purple-300',
      bg: 'bg-purple-500/15 border-purple-400/25',
      title: t('లైవ్ NSE & ఆప్షన్స్ చైన్', 'Live NSE & Options Chain'),
      desc: t('NIFTY, BANKNIFTY & టాప్ స్టాక్స్ రియల్-టైమ్ Greeks తో.', 'NIFTY, BANKNIFTY & top F&O stocks with live Black-Scholes Greeks.'),
    },
    {
      icon: BarChart2,
      color: 'text-violet-300',
      bg: 'bg-violet-500/15 border-violet-400/25',
      title: t('లీస్ట్-ప్రైస్ డిప్ స్కానర్', 'Least-Price Dip Scanner'),
      desc: t('Start → Peak → Least → Current ధరలు & 1-క్లిక్ మాన్యువల్ BUY.', 'Tracks intraday Start → Peak → Least → Current with 1-click buy.'),
    },
    {
      icon: ShieldCheck,
      color: 'text-fuchsia-300',
      bg: 'bg-fuchsia-500/15 border-fuchsia-400/25',
      title: t('-20% SL & ఆటో రిస్క్ గార్డ్', 'Strict Risk Guardrails'),
      desc: t('ఆటోమేటిక్ -20% Stop-Loss, ట్రైలింగ్ లాభాలు & 15:10 IST ఎగ్జిట్.', 'Automated -20% Hard SL, trailing profit lock & 15:10 IST exit.'),
    },
    {
      icon: Lock,
      color: 'text-indigo-300',
      bg: 'bg-indigo-500/15 border-indigo-400/25',
      title: t('సేఫ్టీ వాల్ట్ & టాక్స్ లెడ్జర్', 'Safety Vault & Tax Ledger'),
      desc: t('PIN-రక్షిత లాభాల వాల్ట్ మరియు రియల్ STT/బ్రోకరేజ్ రిపోర్ట్.', 'PIN-protected profit vault with realistic Indian F&O tax ledger.'),
    },
  ];

  return (
    <div className="min-h-screen bg-[#030014] text-slate-100 relative overflow-y-auto flex flex-col">
      {/* Cosmic Reflect Ambient Layers */}
      <div className="reflect-dots" />
      <div className="reflect-grid" />
      <div className="reflect-stars" />
      <div className="liquid-mesh-overlay" />
      <div className="orb-container">
        <div className="orb-blue" />
        <div className="orb-violet" />
        <div className="orb-cyan" />
      </div>

      {/* Top Cosmic Horizon Arc */}
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[260px] bg-gradient-to-b from-purple-600/25 via-violet-700/10 to-transparent blur-3xl rounded-full" />

      {/* Top Website Header */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between border-b border-purple-400/10">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl reflect-btn flex items-center justify-center">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-base font-black bg-gradient-to-r from-white via-purple-100 to-purple-300 bg-clip-text text-transparent tracking-tight">
              AutoPilot AI
            </span>
            <span className="hidden sm:inline-block text-[9px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-200 border border-purple-400/25">
              AI Trading
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={handleEnterPresentDemo}
            className="hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/30 text-xs font-bold text-purple-100 transition cursor-pointer shadow-[0_0_20px_rgba(139,92,246,0.2)]"
          >
            <Zap className="w-3.5 h-3.5 text-purple-300" />
            <span>{t('లైవ్ డెమో చూడండి', 'Live Demo')}</span>
          </button>

          <button
            type="button"
            onClick={toggleLanguage}
            className="px-3 py-1.5 rounded-full bg-[#0D0822]/90 hover:bg-purple-950/60 border border-purple-400/20 text-[11px] font-bold text-purple-200 flex items-center gap-1.5 cursor-pointer transition"
            title="Switch Language (English / Telugu)"
          >
            <Globe className="w-3.5 h-3.5 text-purple-300" />
            <span>{language === 'te' ? 'తెలుగు' : 'EN'}</span>
          </button>
        </div>
      </header>

      {/* Main Split Hero + Compact Auth Card */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left: Cosmic Platform Showcase */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-purple-500/10 border border-purple-400/30 text-purple-200 text-[11px] font-semibold shadow-[0_0_24px_rgba(168,85,247,0.22)]">
              <Sparkles className="w-3.5 h-3.5 text-purple-300 animate-pulse" />
              <span>{t('₹5,000 ప్రారంభ క్యాపిటల్ • లైవ్ NSE & F&O', '₹5,000 Starting Capital • Live NSE & F&O')}</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.12] bg-gradient-to-b from-white via-purple-100 to-purple-300/75 bg-clip-text text-transparent">
                {t(
                  'స్మార్ట్ AI ట్రేడింగ్ & ఆప్షన్స్ ఇంటెలిజెన్స్',
                  'Think smarter. Trade faster with AutoPilot AI.'
                )}
              </h1>
              <p className="text-xs sm:text-sm text-purple-100/70 leading-relaxed max-w-xl">
                {t(
                  'లైవ్ NSE డేటా, క్యాండిల్‌స్టిక్ డిప్ స్కానర్, మరియు ఆటోమేటెడ్ -20% స్టాప్-లాస్ రక్షణతో ఈక్విటీ & F&O ఆప్షన్స్ ట్రేడింగ్‌ను నిర్వహించండి.',
                  'Trade Indian Equities & NSE F&O Options with live market feeds, AI dip-buying signals, and automated risk guardrails.'
                )}
              </p>
            </div>

            {/* 4 Clean Reflect Glass Cards with Staggered Entrance */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FEATURES.map((f, idx) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.title}
                    className={`reflect-card rounded-2xl p-4 space-y-2 reveal-stagger-${idx + 1}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg border flex items-center justify-center ${f.bg}`}>
                        <Icon className={`w-4 h-4 ${f.color}`} />
                      </div>
                      <h3 className="text-xs font-bold text-white">{f.title}</h3>
                    </div>
                    <p className="text-[11px] text-purple-100/65 leading-relaxed">{f.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Compact Cosmic Auth Card */}
          <div className="lg:col-span-5 w-full max-w-md mx-auto space-y-3.5 animate-float-slow" style={{ animationDuration: '9s' }}>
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

            <div className="flex items-center gap-3 text-[11px] text-purple-200/40">
              <div className="flex-1 h-px bg-purple-400/15" />
              <span>{t('లేదా', 'or')}</span>
              <div className="flex-1 h-px bg-purple-400/15" />
            </div>

            <button
              type="button"
              disabled={isLoading}
              onClick={handleEnterPresentDemo}
              className="w-full py-2.5 px-4 rounded-xl reflect-card text-xs font-bold text-purple-100 flex items-center justify-between cursor-pointer disabled:opacity-50"
            >
              <span className="flex items-center gap-2">
                <span>⭐</span>
                <span>{t('లైవ్ డెమో ఖాతాలోకి వెళ్ళండి', 'Try Live Demo Account')}</span>
              </span>
              <ArrowRight className="w-4 h-4 text-purple-300" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
