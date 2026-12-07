import React, { useEffect, useRef, useState } from 'react';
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
  TrendingUp,
  FileText,
  Layers,
  Activity,
  GraduationCap
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { GmailAuthPanel } from './GmailAuthPanel';
import { ReflectSecuritySection } from './ReflectSecuritySection';

/**
 * Lightweight IntersectionObserver hook for GPU-friendly scroll-reveal animations.
 */
function useRevealOnScroll() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, visible };
}

/**
 * Reflect.app-inspired Cosmic Obsidian & Violet Landing Page:
 * 1. Hero ("Think smarter. Trade faster") + Glowing Cosmic Horizon Preview + Login/Register
 * 2. Academy Section with Large Glowing Dotted/Wireframe Cosmic Globe Background
 * 3. Hardened Security & Privacy Section with Glowing Shield/Lock Core
 * 4. Audit Logs & PDF Report CTA
 */
export const WelcomeLoginGate: React.FC = () => {
  const { login, isLoading } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const secHeroPreview = useRevealOnScroll();
  const secAcademy = useRevealOnScroll();
  const secSecurity = useRevealOnScroll();
  const secPdf = useRevealOnScroll();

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

  const WORKFLOW_STEPS = [
    {
      step: '01',
      title: t('రియల్-టైమ్ మార్కెట్ స్కాన్', 'Live NSE & Options Scan'),
      desc: t('NIFTY, BANKNIFTY, RELIANCE, TCS, INFY, SBIN, HDFCBANK స్టాక్స్‌ను ప్రతీ క్షణం స్కాన్ చేస్తుంది.', 'Continuously monitors NIFTY, BANKNIFTY & liquid NSE F&O stocks with Black-Scholes Greeks.'),
    },
    {
      step: '02',
      title: t('డిప్ జోన్ ఎంట్రీ & పీక్ ఫిల్టర్', 'Dip-Zone Entry & Anti-Peak Filter'),
      desc: t('రోజు కనిష్ట ధర (≤35% రేంజ్) దగ్గర బౌన్స్ అయ్యే ఆప్షన్లను ఎంచుకుని, Day High (>75%) ను స్కిప్ చేస్తుంది.', 'Prioritizes options bouncing near Today Day Low (≤35% range) while skipping overextended peaks (>75%).'),
    },
    {
      step: '03',
      title: t('-20% SL & ట్రైలింగ్ లాభాల రక్షణ', 'Automated SL & Trailing Profit'),
      desc: t('లాభం +25% దాటితే Trailing SL ఆన్ చేసి, నష్టం -20% వద్ద ఆపి 15:10 IST కు క్లోజ్ చేస్తుంది.', 'Enforces -20% Hard SL, activates trailing stop-loss at +25% gain, and squares off by 15:10 IST.'),
    },
    {
      step: '04',
      title: t('ట్రేడ్ లాగ్స్ & PDF రిపోర్ట్', 'Audit Logs & PDF Export'),
      desc: t('ప్రతి ట్రేడ్ ఎంట్రీ/ఎగ్జిట్, చార్జీలు మరియు P&L వివరాలను 1-క్లిక్ PDF లో డౌన్‌లోడ్ చేసుకోవచ్చు.', 'Every trade, statutory charge, and net P&L is recorded in your personal ledger and exportable as PDF.'),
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

      {/* Top Reflect Signature Cosmic Horizon Arch & Halo */}
      <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[1100px] h-[420px] rounded-[100%] border-b border-purple-400/25 bg-gradient-to-b from-purple-600/25 via-violet-700/15 to-transparent blur-2xl" />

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

      {/* Main Content Sections */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-24">
        {/* SECTION 1: Hero ("Think smarter. Trade faster") + Auth Card */}
        <section className="space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left: Hero Headline & 4 Cards */}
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

          {/* Reflect Signature Glowing Product Preview Window under Hero */}
          <div
            ref={secHeroPreview.ref}
            className={`relative rounded-3xl reflect-card p-4 sm:p-6 overflow-hidden reveal-section ${
              secHeroPreview.visible ? 'is-visible' : ''
            }`}
          >
            {/* Glowing Top Laser Horizon Line */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-[2px] bg-gradient-to-r from-transparent via-purple-400 to-transparent shadow-[0_0_25px_rgba(192,132,252,0.9)] pointer-events-none" />
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-purple-400/15">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
                <span className="ml-2 text-xs font-mono text-purple-200/70">
                  AutoPilot AI • Live Intelligence Terminal
                </span>
              </div>
              <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-200 border border-purple-400/30">
                NSE F&amp;O • -20% SL • 15:10 IST GUARD
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 text-xs font-mono">
              {[
                { sym: 'NIFTY ATM', tag: 'DIP SCAN', val: '₹84.50', delta: '+18.4% room', pos: true },
                { sym: 'BANKNIFTY', tag: 'TREND CE', val: '₹245.20', delta: 'Range 28%', pos: true },
                { sym: 'INFY 1180CE', tag: 'BOUNCE ↑', val: '₹8.40', delta: 'Near Day Low', pos: true },
                { sym: 'PEAK FILTER', tag: 'BLOCKED', val: '>75% High', delta: 'Zero top-chase', pos: false },
              ].map((item) => (
                <div
                  key={item.sym}
                  className="rounded-xl bg-[#030014]/80 border border-purple-400/15 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-purple-200/70 font-bold">{item.sym}</span>
                    <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300">{item.tag}</span>
                  </div>
                  <div className="text-sm font-black text-white">{item.val}</div>
                  <div className={`text-[10px] ${item.pos ? 'text-emerald-400' : 'text-amber-300'}`}>{item.delta}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 2: Reflect-Style Trading Academy with Large Dotted/Wireframe Cosmic Globe Background */}
        <section
          ref={secAcademy.ref}
          className={`relative rounded-3xl py-12 px-4 sm:px-8 overflow-hidden border border-purple-400/15 bg-[#060218]/65 reveal-section ${
            secAcademy.visible ? 'is-visible' : ''
          }`}
        >
          {/* Large Rotating Cosmic Wireframe + Dotted Globe Background (Reflect Academy Vibe) */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-35">
            <div className="w-[460px] h-[460px] sm:w-[560px] sm:h-[560px] rounded-full bg-purple-700/20 blur-3xl absolute" />
            <svg
              viewBox="0 0 400 400"
              className="w-[440px] h-[440px] sm:w-[540px] sm:h-[540px] animate-orbit-slow"
            >
              <defs>
                <radialGradient id="academyGlobeGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#a855f7" stopOpacity="0.35" />
                  <stop offset="70%" stopColor="#6366f1" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#030014" stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle cx="200" cy="200" r="170" fill="url(#academyGlobeGlow)" stroke="#a78bfa" strokeOpacity="0.32" strokeWidth="1" strokeDasharray="3 5" />
              <ellipse cx="200" cy="200" rx="170" ry="62" fill="none" stroke="#c4b5fd" strokeOpacity="0.24" strokeWidth="0.9" strokeDasharray="2 6" />
              <ellipse cx="200" cy="200" rx="170" ry="120" fill="none" stroke="#c4b5fd" strokeOpacity="0.18" strokeWidth="0.9" />
              <ellipse cx="200" cy="200" rx="68" ry="170" fill="none" stroke="#a78bfa" strokeOpacity="0.24" strokeWidth="0.9" strokeDasharray="2 6" />
              <ellipse cx="200" cy="200" rx="125" ry="170" fill="none" stroke="#a78bfa" strokeOpacity="0.18" strokeWidth="0.9" />
              <circle cx="200" cy="30" r="4" fill="#e9d5ff" />
              <circle cx="370" cy="200" r="3.5" fill="#c084fc" />
              <circle cx="65" cy="295" r="3" fill="#818cf8" />
            </svg>
          </div>

          <div className="relative z-10 space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-2.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-400/30 text-purple-200 text-[11px] font-semibold">
                <GraduationCap className="w-3.5 h-3.5 text-purple-300" />
                <span>{t('AutoPilot ట్రేడింగ్ అకాడమీ', 'AutoPilot Trading Academy')}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black bg-gradient-to-b from-white via-purple-100 to-purple-300/75 bg-clip-text text-transparent">
                {t('ట్రేడింగ్ అంటే ఏమిటి & AutoPilot AI ఎలా పని చేస్తుంది?', 'What Is Trading & How AutoPilot AI Works')}
              </h2>
              <p className="text-xs sm:text-sm text-purple-100/75 leading-relaxed">
                {t(
                  'ట్రేడింగ్ అంటే స్టాక్స్ లేదా నిఫ్టీ కాల్ (CE) / పుట్ (PE) ఆప్షన్స్ కొని లాభంతో అమ్మడం. AutoPilot AI మీ కోసం చార్ట్స్, డిప్ ధరలు మరియు రిస్క్ లిమిట్స్ ఆటోమేటిక్‌గా పర్యవేక్షిస్తుంది.',
                  'Trading involves buying Equities or NSE Call (CE) / Put (PE) Options on market momentum while protecting downside. AutoPilot AI automates scanning, dip timing, and stop-loss discipline.'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {WORKFLOW_STEPS.map((s) => (
                <div key={s.step} className="reflect-card rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono font-bold text-purple-300 bg-purple-500/15 border border-purple-400/25 px-2 py-0.5 rounded-md">
                      STEP {s.step}
                    </span>
                    <Layers className="w-4 h-4 text-purple-300/60" />
                  </div>
                  <h3 className="text-xs font-bold text-white">{s.title}</h3>
                  <p className="text-[11px] text-purple-100/70 leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 3: Reflect-Style Security & Privacy with Glowing Shield/Lock Core */}
        <div
          ref={secSecurity.ref}
          className={`reveal-section ${secSecurity.visible ? 'is-visible' : ''}`}
        >
          <ReflectSecuritySection />
        </div>

        {/* SECTION 4: Demo Audit Log PDF Report & Quick Start CTA */}
        <section
          ref={secPdf.ref}
          className={`reflect-card rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 reveal-section ${
            secPdf.visible ? 'is-visible' : ''
          }`}
        >
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-500/15 border border-purple-400/30 text-purple-200 text-[10px] font-bold">
              <FileText className="w-3.5 h-3.5 text-purple-300" />
              <span>{t('ట్రేడ్ లాగ్స్ & PDF రిపోర్ట్స్', 'Audit Logs & PDF Reports')}</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black text-white">
              {t('డెమో ట్రేడ్ లాగ్స్ & పన్నుల వివరాలు PDF లో డౌన్‌లోడ్ చేసుకోండి', 'Inspect Live Demo Logs & Export PDF Trade Reports')}
            </h3>
            <p className="text-xs text-purple-100/65 leading-relaxed">
              {t(
                'డెమో అకౌంట్ లేదా మీ స్వంత ఖాతాలో జరిగిన ప్రతి ట్రేడ్, గెయిన్/లాస్, STT చార్జీలు మరియు విన్-రేట్‌ను 1-క్లిక్ PDF రిపోర్ట్ రూపంలో సేవ్ చేసుకోవచ్చు.',
                'Inside the Options Desk, export your complete chronological trade log, entry/exit premiums, win rate, and statutory charges directly as a formatted PDF report.'
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={handleEnterPresentDemo}
            className="reflect-btn px-5 py-3 rounded-xl text-xs font-bold text-white flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
          >
            <span>{t('డెమో & PDF లాగ్స్ చూడండి', 'Open Live Demo & PDF Logs')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      </main>
    </div>
  );
};
