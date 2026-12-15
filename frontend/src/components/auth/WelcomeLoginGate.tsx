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
import { ReflectDottedGlobe } from './ReflectDottedGlobe';
import { ReflectCosmicCanvas } from './ReflectCosmicCanvas';
import { ReflectAISuperpowersSection } from './ReflectAISuperpowersSection';

/**
 * Lightweight IntersectionObserver hook for GPU-friendly scroll-reveal animations.
 */
function useRevealOnScroll() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const fallback = window.setTimeout(() => setVisible(true), 450);
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return () => window.clearTimeout(fallback);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.01, rootMargin: '80px 0px' }
    );
    observer.observe(el);
    return () => {
      window.clearTimeout(fallback);
      observer.disconnect();
    };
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

  const authCardRef = useRef<HTMLDivElement | null>(null);

  const handleEnterPresentDemo = () => {
    setFeedback({
      type: 'success',
      message: t(
        'దయచేసి పైన ఉన్న Email & Password తో లాగిన్ అవ్వండి లేదా OTP తో కొత్త ఖాతా తెరవండి.',
        'Please sign in with your Email & Password credentials or verify via Email OTP.'
      ),
    });
    authCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
      title: t('ట్రేడ్ జర్నల్ & PDF రిపోర్ట్', 'Trade Journal & Daily Reflections'),
      desc: t('ప్రతి ట్రేడ్ నోట్స్, #ట్యాగ్స్, రోజువారీ రిఫ్లెక్షన్లు మరియు P&L వివరాలను 1-క్లిక్ PDF లో డౌన్‌లోడ్ చేసుకోవచ్చు.', 'Record per-trade setup notes, emotion #tags, date-wise reflections, and backlinked insights exported inside PDF logs.'),
    },
  ];

  return (
    <div className="min-h-screen bg-[#030014] text-[#f4f0ff] relative overflow-y-auto flex flex-col">
      {/* Obsidian Void + Sparse Stars */}
      <div className="reflect-stars" />

      {/* Top Website Header */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg reflect-btn flex items-center justify-center">
            <Bot className="w-4 h-4 text-[#f4f0ff]" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-[#f4f0ff] tracking-tight">
              AutoPilot AI
            </span>
            <span className="hidden sm:inline-block text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/[0.04] text-[#efedfdb3] border border-white/[0.08]">
              AI Trading
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="/AutoPilot_AI_Trading_Guide.pdf"
            download="AutoPilot_AI_Trading_Guide.pdf"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-medium text-emerald-300 transition cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{t('గైడ్ PDF', 'Guide PDF')}</span>
          </a>

          <button
            type="button"
            disabled={isLoading}
            onClick={handleEnterPresentDemo}
            className="hidden sm:flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-emerald-500/20 transition cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{t('₹5,000 తో డెమో స్టార్ట్ చేయండి', 'Start Demo with ₹5,000')}</span>
          </button>

          <button
            type="button"
            onClick={toggleLanguage}
            className="px-3 py-1.5 rounded-full bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-[11px] font-medium text-[#efedfdb3] flex items-center gap-1.5 cursor-pointer transition"
            title="Switch Language (English / Telugu)"
          >
            <Globe className="w-3.5 h-3.5 text-[#ba9cff]" />
            <span>{language === 'te' ? 'తెలుగు' : 'EN'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Sections (Golden Ratio φ=1.618 mobile vertical rhythm & breathing room) */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-5 sm:px-6 py-10 sm:py-16 space-y-20 sm:space-y-28">
        {/* SECTION 1: Centered Hero ("Think smarter. Trade faster") + Auth Card */}
        <section className="relative space-y-12 sm:space-y-16">
          <ReflectCosmicCanvas className="absolute inset-x-0 -top-8 h-[420px] sm:h-[560px] w-full opacity-90" />
          <div className="relative z-10 max-w-3xl mx-auto text-center space-y-5">
            <button
              type="button"
              onClick={handleEnterPresentDemo}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-500/20 via-emerald-500/20 to-cyan-500/20 hover:from-amber-500/30 hover:to-cyan-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold shadow-lg shadow-emerald-950/30 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>{t('🚀 ₹5,000 వర్చువల్ మనీతో మీ డెమో స్టార్ట్ చేయడానికి ఇక్కడ క్లిక్ చేయండి', '🚀 Click Here to Start Your Demo with ₹5,000 Money')}</span>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-300" />
            </button>

            <div className="space-y-3">
              <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.08] bg-gradient-to-r from-white via-cyan-100 to-emerald-200 bg-clip-text text-transparent">
                {t(
                  'స్మార్ట్ AI ట్రేడింగ్ & ఆప్షన్స్ ఇంటెలిజెన్స్',
                  'Think smarter. Trade faster with AutoPilot AI.'
                )}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl mx-auto">
                {t(
                  'లైవ్ NSE డేటా, క్యాండిల్‌స్టిక్ డిప్ స్కానర్, మరియు ఆటోమేటెడ్ -20% స్టాప్-లాస్ రక్షణతో ఈక్విటీ & F&O ఆప్షన్స్ ట్రేడింగ్‌ను నిర్వహించండి.',
                  'Trade Indian Equities & NSE F&O Options with live market feeds, AI dip-buying signals, and automated risk guardrails.'
                )}
              </p>
            </div>

            {/* Rich Multi-Tone Market Telemetry Strip */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-mono text-emerald-300">● NIFTY 50 LIVE</span>
              <span className="px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-[11px] font-mono text-cyan-300">● BANKNIFTY F&amp;O</span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] font-mono text-amber-300">🛡️ -20% HARD SL</span>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-[11px] font-mono text-indigo-300">🔐 AES-256 E2EE</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-start">
            {/* Left: Complete 1px Crosshair Hairline Feature Grid (Reflect Style) */}
            <div className="lg:col-span-7 relative grid grid-cols-1 sm:grid-cols-2 border-y border-white/[0.06]">
              {/* Center + crosshair intersection marker on sm+ */}
              <div className="hidden sm:flex pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 items-center justify-center text-[#ba9cff]/50 text-xs font-mono">
                +
              </div>
              {FEATURES.map((f, idx) => {
                const Icon = f.icon;
                const mobileBottom = idx < 3 ? 'border-b border-white/[0.06]' : '';
                const smBorder = `${idx % 2 === 0 ? 'sm:border-r sm:border-white/[0.06]' : ''} ${idx < 2 ? 'sm:border-b sm:border-white/[0.06]' : 'sm:border-b-0'}`;
                return (
                  <div
                    key={f.title}
                    className={`p-5 sm:p-6 space-y-2.5 reveal-stagger-${idx + 1} ${mobileBottom} ${smBorder}`}
                  >
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${f.bg}`}>
                      <Icon className={`w-4.5 h-4.5 ${f.color} stroke-[1.75]`} />
                    </div>
                    <h3 className="text-xs font-semibold text-white pt-0.5">{f.title}</h3>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{f.desc}</p>
                  </div>
                );
              })}
            </div>

            {/* Right: Compact Cosmic Auth Card */}
            <div ref={authCardRef} className="lg:col-span-5 w-full max-w-md mx-auto space-y-3.5 animate-float-slow" style={{ animationDuration: '9s' }}>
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
            </div>
          </div>

          {/* Reflect Signature Glowing Product Preview Window with Translucent Top & Bottom Fade */}
          <div className="relative">
            <div className="reflect-eclipse-halo" />
            <div className="reflect-eclipse-ring" />
            <div
              ref={secHeroPreview.ref}
              className={`relative z-10 rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#060314]/55 via-[#060314]/85 to-[#030014] backdrop-blur-xl p-5 sm:p-6 overflow-hidden reveal-section ${
                secHeroPreview.visible ? 'is-visible' : ''
              }`}
            >
            {/* Moving Reflect Light Beam Along Top Edge */}
            <div className="pointer-events-none absolute top-0 left-0 w-1/3 h-[2px] bg-gradient-to-r from-transparent via-[#cfb8ff] to-transparent reflect-scan-beam" />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-white/20" />
                <span className="w-2 h-2 rounded-full bg-white/20" />
                <span className="w-2 h-2 rounded-full bg-white/20" />
                <span className="ml-2 text-xs font-mono text-[#efedfdb3]">
                  AutoPilot AI • Live Intelligence Terminal
                </span>
              </div>
              <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-white/[0.04] text-[#efedfdb3] border border-white/[0.08]">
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
                    <span className="text-purple-200/70 font-bold flex items-center gap-1.5">
                      <span className={`w-1.5 h-1.5 rounded-full ${item.pos ? 'bg-emerald-400 animate-pulse' : 'bg-[#ba9cff] animate-pulse'}`} />
                      <span>{item.sym}</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300">{item.tag}</span>
                  </div>
                  <div className="text-sm font-black text-white">{item.val}</div>
                  <div className={`text-[10px] ${item.pos ? 'text-emerald-400' : 'text-amber-300'}`}>{item.delta}</div>
                </div>
              ))}
            </div>
            {/* Reflect Signature Bottom Dissolve Gradient into #030014 */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#030014] via-[#030014]/65 to-transparent z-20" />
            </div>
          </div>
        </section>

        {/* SECTION 2: Reflect-Style Trading Academy with Real 3D Canvas Dotted Globe Background */}
        <section
          ref={secAcademy.ref}
          className={`relative rounded-3xl py-12 px-5 sm:py-16 sm:px-8 overflow-hidden border border-purple-400/15 bg-[#060218]/70 reveal-section ${
            secAcademy.visible ? 'is-visible' : ''
          }`}
        >
          {/* Real 3D Rotating Dotted Globe Background */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-75">
            <ReflectDottedGlobe className="translate-y-6 scale-95 sm:scale-110" />
          </div>

          <div className="relative z-10 space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-2.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-400/30 text-purple-200 text-[11px] font-semibold">
                <GraduationCap className="w-3.5 h-3.5 text-purple-300" />
                <span>{t('AutoPilot ట్రేడింగ్ అకాడమీ', 'AutoPilot Trading Academy')}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-medium reflect-heading">
                {t('ట్రేడింగ్ అంటే ఏమిటి & AutoPilot AI ఎలా పని చేస్తుంది?', 'What Is Trading & How AutoPilot AI Works')}
              </h2>
              <p className="text-xs sm:text-sm text-[#efedfdb3] leading-relaxed">
                {t(
                  'ట్రేడింగ్ అంటే స్టాక్స్ లేదా నిఫ్టీ కాల్ (CE) / పుట్ (PE) ఆప్షన్స్ కొని లాభంతో అమ్మడం. AutoPilot AI మీ కోసం చార్ట్స్, డిప్ ధరలు మరియు రిస్క్ లిమిట్స్ ఆటోమేటిక్‌గా పర్యవేక్షిస్తుంది.',
                  'Trading involves buying Equities or NSE Call (CE) / Put (PE) Options on market momentum while protecting downside. AutoPilot AI automates scanning, dip timing, and stop-loss discipline.'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {WORKFLOW_STEPS.map((s) => (
                <div
                  key={s.step}
                  className="rounded-2xl bg-[#060314]/45 backdrop-blur-md border border-white/[0.08] hover:border-[#ba9cff]/35 hover:-translate-y-0.5 transition-all p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono font-medium text-[#ba9cff] bg-[#9382ff]/10 border border-[#ba9cff]/25 px-2 py-0.5 rounded-md">
                      STEP {s.step}
                    </span>
                    <Layers className="w-4 h-4 text-[#ba9cff]/70" />
                  </div>
                  <h3 className="text-xs font-semibold text-[#f4f0ff]">{s.title}</h3>
                  <p className="text-[11px] text-[#efedfdb3] leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 2.5: Reflect-Style "Give your trading brain superpowers" AI Stack + Heart-Core + Calendar */}
        <ReflectAISuperpowersSection />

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
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#9382ff]/15 border border-[#ba9cff]/30 text-[#ba9cff] text-[10px] font-medium">
              <FileText className="w-3.5 h-3.5 text-[#ba9cff]" />
              <span>{t('జర్నల్ & నోట్స్ • PDF రిపోర్ట్స్', 'Journal & Notes • Audit Logs & PDF Reports')}</span>
            </div>
            <h3 className="text-lg sm:text-xl font-medium text-[#f4f0ff]">
              {t('పేపర్ ట్రేడ్ లాగ్స్, జర్నల్ నోట్స్ & PDF రిపోర్ట్ చూడండి', 'Inspect Live Paper Trading Logs, Journal Notes & Export PDF Reports')}
            </h3>
            <p className="text-xs text-[#efedfdb3] leading-relaxed">
              {t(
                'మీ స్వంత ₹5,000 పేపర్ ట్రేడింగ్ ఖాతాలో రియల్ మార్కెట్ ధరలతో జరిగిన ప్రతి ట్రేడ్ నోట్స్, #tags, డైలీ రిఫ్లెక్షన్లు, STT చార్జీలు మరియు విన్-రేట్‌ను 1-క్లిక్ PDF రిపోర్ట్ రూపంలో సేవ్ చేసుకోవచ్చు.',
                'Inside your ₹5,000 Paper Trading account with live NSE market prices, capture per-trade #tags and [[backlinks]] and export your complete trade log, notes, and statutory charges as a formatted PDF.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="/AutoPilot_AI_Trading_Guide.pdf"
              download="AutoPilot_AI_Trading_Guide.pdf"
              className="px-4 py-3 rounded-xl text-xs font-bold text-emerald-200 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 flex items-center gap-2 cursor-pointer transition"
            >
              <FileText className="w-4 h-4" />
              <span>{t('PPT గైడ్ PDF డౌన్‌లోడ్', 'Download Guide (PDF)')}</span>
            </a>
            <button
              type="button"
              disabled={isLoading}
              onClick={handleEnterPresentDemo}
              className="reflect-btn px-5 py-3 rounded-xl text-xs font-bold text-white flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
            >
              <span>{t('ఖాతా తెరవండి & PDF లాగ్స్ చూడండి', 'Start ₹5,000 Paper Trading')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* SECTION 5: About AutoPilot AI, Downloadable Handbook & Partnerships */}
        <section className="reflect-card rounded-3xl p-6 sm:p-8 border border-white/[0.08] space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 text-[10px] font-medium">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('ప్లాట్‌ఫామ్ గురించి & పార్ట్‌నర్‌షిప్స్', 'About AutoPilot AI & Partnerships')}</span>
              </div>
              <h3 className="text-lg sm:text-xl font-medium text-[#f4f0ff]">
                {t(
                  'జీరో నాలెడ్జ్ నుండి రియల్ ట్రేడింగ్ వరకు — అందరి కోసం స్మార్ట్ ప్లాట్‌ఫామ్',
                  'Built for Disciplined Paper-to-Live NSE & F&O Trading'
                )}
              </h3>
              <p className="text-xs text-[#efedfdb3] leading-relaxed">
                {t(
                  'AutoPilot AI Trading అనేది కొత్తవారు ₹5,000 పేపర్ ట్రేడింగ్‌తో లైవ్ మార్కెట్ ధరలపై ప్రాక్టీస్ చేసి, అనుభవం వచ్చాక Angel One లింక్ చేసుకునేలా రూపొందించిన AI ట్రేడింగ్ టెర్మినల్. పార్ట్‌నర్‌షిప్స్ లేదా ప్లాట్‌ఫామ్ చర్చల కోసం మమ్మల్ని సంప్రదించండి.',
                  'AutoPilot AI Trading lets anyone start with ₹5,000 Paper Trading on live NSE prices, learn risk discipline (-20% Hard SL, Trailing SL, 15:10 IST EOD), and transition to Angel One when ready. We are open to partnerships and platform discussions.'
                )}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 shrink-0">
              <a
                href="/AutoPilot_AI_Trading_Guide.pdf"
                download="AutoPilot_AI_Trading_Guide.pdf"
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-emerald-200 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <FileText className="w-4 h-4" />
                <span>{t('పూర్తి PPT గైడ్ డౌన్‌లోడ్ (PDF)', 'Download 14-Page PPT Guide (PDF)')}</span>
              </a>
              <a
                href="mailto:autopilot.ai.trading@gmail.com?subject=AutoPilot%20AI%20Partnership%20%26%20Discussion"
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-indigo-200 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/35 flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <span>✉️ autopilot.ai.trading@gmail.com (Partnerships Open)</span>
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
