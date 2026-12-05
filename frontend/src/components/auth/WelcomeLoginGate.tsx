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
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { GmailAuthPanel } from './GmailAuthPanel';

/**
 * Clean, focused single-card Login & Register landing screen (Zerodha / Groww style)
 * with a compact Owner Demo button and optional collapsible Quick Guide.
 */
export const WelcomeLoginGate: React.FC = () => {
  const { login, isLoading } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const handleEnterPresentDemo = async () => {
    setFeedback(null);
    try {
      await login('demo@autopilot.ai', 'demo1234');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Demo login failed' });
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0F1D] text-slate-100 relative overflow-y-auto flex flex-col items-center justify-center p-4">
      <div className="liquid-mesh-overlay" />
      <div className="orb-container">
        <div className="orb-blue" />
        <div className="orb-violet" />
        <div className="orb-cyan" />
      </div>

      <div className="relative z-10 w-full max-w-md space-y-4 my-auto">
        {/* Minimal Brand Header + Language Switch */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-black text-white tracking-tight leading-tight">
                AutoPilot <span className="text-cyan-400">AI</span>
              </h1>
              <p className="text-[11px] text-slate-400">
                {t('పేపర్ ట్రేడింగ్ ప్లాట్‌ఫామ్', 'Paper Trading Platform')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLanguage}
            className="px-2.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-[11px] font-bold text-slate-300 flex items-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-cyan-400" />
            <span>{language === 'te' ? 'తెలుగు' : 'EN'}</span>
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

        {/* Primary Focused Login / Register Card */}
        <GmailAuthPanel
          isActive={true}
          onSuccess={(msg) => setFeedback({ type: 'success', message: msg })}
          onError={(msg) => setFeedback({ type: 'error', message: msg })}
        />

        {/* Compact Divider + Present Owner Demo Button */}
        <div className="space-y-2.5">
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
              <span>{t('ప్రస్తుత డెమో లోకి వెళ్ళండి (demo@autopilot.ai)', 'Enter Present Demo (demo@autopilot.ai)')}</span>
            </span>
            <ArrowRight className="w-4 h-4 text-indigo-400" />
          </button>
        </div>

        {/* Minimal Trust Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] text-slate-400 pt-1">
          <span className="px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-800 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-emerald-400" /> ₹5,000 Paper Cash
          </span>
          <span className="px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-800 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-cyan-400" /> OTP Verified
          </span>
          <span className="px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-800 flex items-center gap-1">
            <Lock className="w-3 h-3 text-amber-400" /> -20% SL Guard
          </span>
        </div>

        {/* Optional Collapsible Quick Guide (Closed by default so login stays ultra-clean) */}
        <div className="text-center">
          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            className="text-[11px] text-slate-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{t('ఎలా పని చేస్తుందో చూడండి (Quick Guide)', 'How does it work? (Quick Guide)')}</span>
            {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showGuide && (
            <div className="mt-2 p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-left text-[11px] text-slate-300 space-y-1.5">
              <div>• <strong className="text-white">Register:</strong> {t('ప్రతి Gmail కు ప్రత్యేక ₹5,000 వర్చువల్ క్యాష్ వస్తుంది.', 'Every verified account gets an isolated ₹5,000 paper balance.')}</div>
              <div>• <strong className="text-white">AutoPilot &amp; Dip Scanner:</strong> {t('కనిష్ట ధర (Day Low) వద్ద ఆప్షన్స్ కొంటుంది, -20% SL తో రక్షణ ఉంటుంది.', 'Buys dips near Day Low, avoids Day High peaks, and guards with -20% SL.')}</div>
              <div>• <strong className="text-white">Owner Demo:</strong> {t('demo@autopilot.ai డేటా పూర్తిగా వేరుగా సేఫ్‌గా ఉంటుంది.', 'Owner demo data remains completely separate and safe.')}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
