import React from 'react';
import { Zap, ShieldAlert, User, LogIn } from 'lucide-react';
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
  const { portfolio, toggleKillSwitch, aiStatus } = useTrading();
  const { user } = useAuth();
  const isStopped = portfolio?.is_kill_switched || false;

  return (
    <header className="md:hidden sticky top-0 z-40 bg-[#0A0F1D]/90 backdrop-blur-xl border-b border-white/10 px-3.5 py-2.5 flex items-center justify-between">
      {/* Brand & Market Status */}
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center font-black text-white shadow-md shadow-cyan-500/20">
          <Zap className="w-4 h-4 fill-white" />
        </div>
        <div>
          <div className="text-xs font-black text-white leading-tight">AutoPilot AI</div>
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
          className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200 transition-all cursor-pointer"
          title={t('భాషను మార్చండి', 'Switch language')}
        >
          {language === 'te' ? 'తెలుగు' : 'EN'}
        </button>

        {/* Cash Balance Pill (Tap opens Account modal) */}
        <button
          onClick={onOpenAccount}
          className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 font-mono text-[11px] font-bold transition-all cursor-pointer shadow-sm"
          title={t('ఖాతా & పెట్టుబడి వివరాలు', 'Account & Capital')}
        >
          <User className="w-3 h-3 text-indigo-400" />
          <span>{formatINR(portfolio?.cash_balance ?? 0)}</span>
        </button>

        {/* Demo Login / Account Switcher */}
        <button
          onClick={onOpenLogin}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 text-xs font-bold transition-all cursor-pointer"
          title={t('డెమో లాగిన్ క్రెడెన్షియల్స్', 'Demo Login Credentials')}
        >
          <LogIn className="w-3.5 h-3.5" />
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
