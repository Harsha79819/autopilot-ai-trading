import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Heart,
  Cpu,
  TrendingUp,
  ShieldCheck,
  BookOpen,
  Mic,
  Calendar,
  Layers,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

/**
 * Reflect.app-inspired "Give your trading brain superpowers" showcase:
 * - Top glowing blue-violet spire beam
 * - Left: Animated Heart-Core AI Neural Radar connecting our real AI modules
 * - Right: Live-cycling capability rows + compact Dec 2026 Calendar & Daily Reflection preview
 */
export const ReflectAISuperpowersSection: React.FC = () => {
  const { t } = useLanguage();
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  const AI_MODULES = [
    {
      icon: Cpu,
      name: 'AutoPilot AI Dip-Buy Engine',
      tag: '≤35% Day Low',
      desc: t(
        'రోజు కనిష్ట ధర దగ్గర బౌన్స్ అయ్యే ఆప్షన్లను గుర్తించి, >75% Day High ఎంట్రీలను ఆపుతుంది.',
        'Scans NIFTY, BANKNIFTY & liquid NSE options bouncing near day lows while filtering >75% overextended peaks.'
      ),
    },
    {
      icon: TrendingUp,
      name: 'Black-Scholes Greeks & PCR Engine',
      tag: 'Delta · Theta · Max Pain',
      desc: t(
        'లైవ్ ఆప్షన్ చైన్ గ్రీక్స్, పుట్-కాల్ రేషియో (PCR) మరియు Max Pain స్థాయిలను విశ్లేషిస్తుంది.',
        'Computes live option chain Greeks, Put-Call Ratio (PCR), and Max Pain levels across NSE strikes.'
      ),
    },
    {
      icon: Layers,
      name: 'SMC Order Block & Liquidity AI',
      tag: 'Smart Money',
      desc: t(
        'ఇన్‌స్టిట్యూషనల్ ఆర్డర్ బ్లాక్స్ మరియు లిక్విడిటీ జోన్లను గుర్తిస్తుంది.',
        'Detects institutional Order Blocks, Fair Value Gaps, and high-probability liquidity sweeps.'
      ),
    },
    {
      icon: ShieldCheck,
      name: 'Automated -20% SL & 15:10 IST Guard',
      tag: 'Risk Engine',
      desc: t(
        '+25% లాభం వద్ద Trailing SL ఆన్ చేసి, 15:10 IST లోపు ఆటోమేటిక్‌గా క్లోజ్ చేస్తుంది.',
        'Enforces -20% hard stop-loss, activates +25% trailing profit lock, and squares off by 15:10 IST.'
      ),
    },
    {
      icon: BookOpen,
      name: 'Reflect Journal, #Tags & [[Backlinks]]',
      tag: 'Memory Graph',
      desc: t(
        'ప్రతి ట్రేడ్ నోట్స్, #ట్యాగ్స్ & రోజువారీ రిఫ్లెక్షన్లను క్యాలెండర్ మరియు PDF లాగ్స్‌తో లింక్ చేస్తుంది.',
        'Connects per-trade notes, #tags, and daily reflections with your Dec 2026 calendar and PDF trade reports.'
      ),
    },
    {
      icon: Mic,
      name: 'Voice & AI Copilot ("Hey Darling")',
      tag: 'Interactive AI',
      desc: t(
        'వాయిస్ మరియు చాట్ ద్వారా మీ పోర్ట్‌ఫోలియో & స్ట్రాటజీ సందేహాలకు తక్షణ సమాధానం ఇస్తుంది.',
        'Real-time conversational AI & voice assistant for portfolio diagnostics, risk checks, and trade guidance.'
      ),
    },
  ];

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let isVisible = true;
    const el = sectionRef.current;
    let observer: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          isVisible = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.05 }
      );
      observer.observe(el);
    }

    const timer = window.setInterval(() => {
      if (!isVisible || document.hidden) return;
      setActiveIdx((prev) => (prev + 1) % AI_MODULES.length);
    }, 2600);

    return () => {
      window.clearInterval(timer);
      observer?.disconnect();
    };
  }, [AI_MODULES.length]);

  const RADAR_NODES = [
    { label: 'Dip AI', pos: 'top-3 left-1/2 -translate-x-1/2' },
    { label: 'Greeks', pos: 'top-14 right-4' },
    { label: 'SMC', pos: 'bottom-14 right-5' },
    { label: '15:10 Guard', pos: 'bottom-3 left-1/2 -translate-x-1/2' },
    { label: 'Journal', pos: 'bottom-14 left-5' },
    { label: 'Voice AI', pos: 'top-14 left-4' },
  ];

  return (
    <section ref={sectionRef} className="relative space-y-10 sm:space-y-12 py-6 sm:py-8">
      {/* Top Reflect Spire / Cusp Light Beam */}
      <div className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-[2px] h-24 bg-gradient-to-b from-transparent via-[#9cb2ff] to-[#ba9cff]/40 shadow-[0_0_24px_rgba(156,178,255,0.85)]" />
      <div className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 w-80 h-24 bg-[radial-gradient(ellipse_at_center,rgba(147,130,255,0.28)_0%,transparent_70%)]" />

      {/* Section Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3 pt-4">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[#ba9cff] text-[11px] font-medium">
          <Sparkles className="w-3.5 h-3.5 text-[#ba9cff]" />
          <span>{t('AutoPilot AI ఇంటెలిజెన్స్ స్టాక్', 'All Your Market Intelligence, Connected')}</span>
        </div>
        <h2 className="text-3xl sm:text-5xl font-medium tracking-tight reflect-heading">
          {t('మీ ట్రేడింగ్ బ్రెయిన్‌కు AI సూపర్‌పవర్స్', 'Give your trading brain superpowers')}
        </h2>
        <p className="text-xs sm:text-sm text-[#efedfdb3] leading-relaxed">
          {t(
            'AutoPilot AI లో ఉపయోగించిన ప్రతీ AI ఇంజిన్ — Dip Scanner, Black-Scholes Greeks, SMC Order Blocks, Risk Guardrails & Reflect Journal అన్నీ ఒకే నెట్‌వర్క్‌గా పనిచేస్తాయి.',
            'Every AI engine inside AutoPilot AI — Dip Scanner, Black-Scholes Greeks, SMC Order Blocks, -20% Risk Guard, Voice Copilot, and Reflect Journal — works as one connected system.'
          )}
        </p>
      </div>

      {/* 2-Column Reflect Showcase: Left Heart-Core Radar | Right Live AI Stack + Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Heart-Core AI Neural Radar (Golden Ratio scaled on mobile) */}
        <div className="lg:col-span-5 flex flex-col items-center space-y-5">
          <div className="relative w-64 h-64 sm:w-80 sm:h-80 rounded-full border border-white/[0.06] bg-[#060314]/60 flex items-center justify-center overflow-hidden">
            {/* Concentric Radar Rings + Water Waves */}
            <div className="pointer-events-none absolute w-64 h-64 rounded-full border border-[#ba9cff]/15 animate-orbit-slow" />
            <div className="pointer-events-none absolute w-44 h-44 rounded-full border border-dashed border-[#9cb2ff]/25 animate-orbit-reverse" />
            <div className="reflect-water-wave" style={{ animationDelay: '0s' }} />
            <div className="reflect-water-wave" style={{ animationDelay: '1.3s' }} />

            {/* Crosshair Lines */}
            <div className="pointer-events-none absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-[#ba9cff]/20 to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 w-px bg-gradient-to-b from-transparent via-[#ba9cff]/20 to-transparent" />

            {/* Orbiting AI Module Nodes */}
            {RADAR_NODES.map((node, i) => (
              <span
                key={node.label}
                className={`absolute ${node.pos} px-2 py-0.5 rounded-full text-[10px] font-mono border transition-all ${
                  activeIdx === i
                    ? 'bg-[#9382ff]/25 border-[#ba9cff]/60 text-[#f4f0ff] shadow-[0_0_14px_rgba(147,130,255,0.45)]'
                    : 'bg-[#030014]/85 border-white/[0.08] text-[#efedfd99]'
                }`}
              >
                {node.label}
              </span>
            ))}

            {/* Pulsing Heart-Core AI Emblem */}
            <div className="relative z-10 w-20 h-20 rounded-2xl bg-gradient-to-b from-[#1e1244]/95 to-[#080418]/95 border border-[#cfb8ff]/40 flex flex-col items-center justify-center shadow-[0_0_40px_rgba(147,130,255,0.45)] animate-core-pulse">
              <Heart className="w-6 h-6 text-[#ba9cff] fill-[#9382ff]/30" />
              <span className="text-[9px] font-mono text-[#f4f0ff] mt-1">AI CORE</span>
            </div>
          </div>

          <p className="text-[11px] text-[#efedfd99] text-center max-w-xs">
            {t(
              'ప్రతి ట్రేడ్ సిగ్నల్, రిస్క్ చెక్ మరియు జర్నల్ నోట్ రియల్-టైమ్‌లో కనెక్ట్ అవుతాయి.',
              'Signals, Greeks, risk guardrails, and journal backlinks stay synchronized in real time.'
            )}
          </p>
        </div>

        {/* Right: Auto-Cycling AI Modules List + Compact Dec 2026 Calendar Preview */}
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-2xl border border-white/[0.08] bg-[#060314]/80 backdrop-blur-xl divide-y divide-white/[0.06] overflow-hidden">
            {AI_MODULES.map((mod, idx) => {
              const Icon = mod.icon;
              const isActive = activeIdx === idx;
              return (
                <button
                  key={mod.name}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`w-full text-left px-4 py-3.5 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                    isActive ? 'bg-[#9382ff]/10' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-1 flex items-center gap-2 shrink-0">
                      <span
                        className={`w-2 h-2 rounded-full transition-all ${
                          isActive
                            ? 'bg-[#ba9cff] shadow-[0_0_10px_rgba(186,156,255,0.9)]'
                            : 'bg-white/20'
                        }`}
                      />
                      <Icon className={`w-4 h-4 ${isActive ? 'text-[#ba9cff]' : 'text-[#efedfd99]'}`} />
                    </div>
                    <div className="min-w-0">
                      <div className={`text-xs font-semibold ${isActive ? 'text-[#f4f0ff]' : 'text-[#efedfdb3]'}`}>
                        {mod.name}
                      </div>
                      <p className="text-[11px] text-[#efedfd99] leading-relaxed mt-0.5">{mod.desc}</p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                      isActive
                        ? 'bg-[#9382ff]/20 border-[#ba9cff]/40 text-[#ba9cff]'
                        : 'bg-white/[0.03] border-white/[0.07] text-[#efedfd99]'
                    }`}
                  >
                    {mod.tag}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Compact Calendar & Daily Reflection Strip (Reflect Style) */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#efedfdb3]">
              <Calendar className="w-4 h-4 text-[#ba9cff]" />
              <span className="font-medium text-[#f4f0ff]">Dec 2026</span>
              <span className="text-[#efedfd99]">·</span>
              <span className="text-[11px] text-[#efedfd99]">
                {t('క్యాలెండర్ తేదీలపై క్లిక్ చేసి డైలీ రిఫ్లెక్షన్లు రాయండి', 'Click any calendar date inside the desk to log daily reflections')}
              </span>
            </div>
            <div className="flex items-center gap-1 font-mono text-[10px]">
              {[4, 5, 6, 7, 8, 9, 10].map((d) => (
                <span
                  key={d}
                  className={`w-6 h-6 rounded-md flex items-center justify-center ${
                    d === 7
                      ? 'bg-[#7c6df0] text-white font-semibold'
                      : 'text-[#efedfd99] bg-white/[0.03]'
                  }`}
                >
                  {d}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
