import React from 'react';
import { Zap, ShieldAlert, User, Settings, BrainCircuit } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useTrading } from '../../context/TradingContext';
import { useAuth } from '../../context/AuthContext';
import { formatINR } from '../../utils/currency';

interface MobileHeaderProps {
  onOpenAccount: () => void;
  onOpenLogin: () => void;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({ onOpenAccount, onOpenLogin }) => {
  const { language, toggleLanguage, t } = useLanguage();
  const { portfolio, toggleKillSwitch, aiStatus, setActiveTab } = useTrading();
  const { user } = useAuth();
  const isStopped = portfolio?.is_kill_switched || false;

  return (
    <header className="md:hidden sticky top-0 z-40 bg-[#0A0F1D]/95 backdrop-blur-xl border-b border-white/10 px-3 py-2 flex items-center justify-between">
      {/* Brand & Market / AI Status */}
      <div className="flex items-center gap-2">
        <div 
          onClick={() => setActiveTab('ai-adviser')}
          className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center font-black text-white shadow-md shadow-cyan-500/25 cursor-pointer"
        >
          <Zap className="w-4 h-4 fill-white" />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-black text-white leading-tight tracking-tight">AutoPilot AI</span>
            <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full border text-[8px] font-extrabold font-mono ${
              aiStatus?.status === 'PAUSED' || isStopped
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
            }`}>
              <BrainCircuit className="w-2.5 h-2.5 animate-pulse text-cyan-400" />
              {isStopped ? 'HALTED' : aiStatus?.status === 'PAUSED' ? 'PAUSED' : 'AI LIVE'}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[9px] text-emerald-400 font-mono font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            {aiStatus?.is_realtime ? 'REAL-TIME' : 'NSE LIVE'}
          </div>
        </div>
      </div>

      {/* Center / Right Action Controls */}
      <div className="flex items-center gap-1.5">
        {/* Language Switcher */}
        <button
          onClick={toggleLanguage}
          className="px-2 py-1 rounded-lg bg-slate-800/90 hover:bg-slate-750 border border-slate-700 text-[10px] font-bold text-slate-200 transition-all cursor-pointer"
          title={t('భాషను మార్చండి (English ⇄ Telugu)', 'Switch language (English ⇄ Telugu)')}
        >
          {language === 'te' ? 'తెలుగు' : 'EN'}
        </button>

        {/* Cash Balance Pill (Tap opens Account modal) */}
        <button
          onClick={onOpenAccount}
          className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 font-mono text-[11px] font-bold transition-all cursor-pointer shadow-sm"
          title={t('ఖాతా & పెట్టుబడి వివరాలు', 'Account & Capital Details')}
        >
          <User className="w-3 h-3 text-indigo-400" />
          <span>{formatINR(portfolio?.cash_balance ?? 0)}</span>
        </button>

        {/* User Profile & Settings */}
        <button
          onClick={onOpenLogin}
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 text-xs font-bold transition-all cursor-pointer shadow-sm"
          title="User Profile & Settings"
        >
          <div className="relative flex items-center justify-center">
            <User className="w-3.5 h-3.5 text-cyan-300" />
            <Settings className="w-2 h-2 text-cyan-400 absolute -bottom-0.5 -right-0.5" />
          </div>
          <span className="text-[10px] text-slate-300 font-semibold hidden sm:inline">Profile</span>
        </button>

        {/* Emergency Stop / Kill Switch */}
        <button
          onClick={() => toggleKillSwitch(!isStopped)}
          className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
            isStopped
              ? 'bg-rose-500/20 text-rose-400 border-rose-500/40 animate-pulse'
              : 'bg-slate-800 text-slate-400 hover:text-rose-400 border-slate-700'
          }`}
          title={isStopped ? 'Resume AutoPilot' : 'Emergency Stop'}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
