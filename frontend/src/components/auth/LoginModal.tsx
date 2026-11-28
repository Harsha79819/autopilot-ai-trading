import React, { useState } from 'react';
import { X, Lock, User, CheckCircle2, ShieldCheck, Key, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose }) => {
  const { user, login, logout, isLoading } = useAuth();
  const { t } = useLanguage();
  const [email, setEmail] = useState('demo@autopilot.ai');
  const [password, setPassword] = useState('demo1234');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCustomLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await login(email.trim(), password);
      setSuccessMsg(t('విజయవంతంగా లాగిన్ అయ్యారు!', 'Successfully logged in!'));
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 900);
    } catch (err: any) {
      setErrorMsg(err.message || t('లాగిన్ విఫలమైంది', 'Login failed'));
    }
  };

  const handleOneClickDemo = async () => {
    setErrorMsg(null);
    try {
      await login('demo@autopilot.ai', 'demo1234');
      setSuccessMsg(t('డెమో అకౌంట్‌తో లాగిన్ అయ్యారు!', 'Logged in as Demo Trader!'));
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 900);
    } catch (err: any) {
      setErrorMsg(err.message || t('లాగిన్ విఫలమైంది', 'Login failed'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {t('ప్లాట్‌ఫామ్ లాగిన్ & సెక్యూరిటీ', 'Platform Login & Security')}
              </h3>
              <span className="text-[10px] text-slate-400">AutoPilot AI Demo Access</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-slate-400 hover:text-white bg-slate-800/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          {/* Active Account Status */}
          {user && (
            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t('యాక్టివ్ అకౌంట్:', 'Active Account:')}</span>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="text-[11px] text-rose-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>{t('లాగౌట్', 'Logout')}</span>
                </button>
              </div>
              <div className="font-mono text-white mt-1 font-semibold">{user.email}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{user.full_name || 'Paper Trader'}</div>
            </div>
          )}

          {/* Preset Demo Login Card */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-950/60 to-slate-900 border border-indigo-500/30 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-300">
                ⭐ {t('స్పెషల్ డెమో క్రెడెన్షియల్స్', 'Special Demo Credentials')}
              </span>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono font-bold">
                READY
              </span>
            </div>

            <div className="text-[11px] space-y-1 font-mono text-slate-300 bg-slate-950/60 p-2.5 rounded-xl border border-white/5">
              <div><span className="text-slate-500 font-sans">Email:</span> demo@autopilot.ai</div>
              <div><span className="text-slate-500 font-sans">Pass:</span> demo1234</div>
              <div className="text-[10px] text-amber-300/90 font-sans pt-1 border-t border-slate-800">
                💰 {t('ఈ లాగిన్‌లో మీ పాత పేపర్ మనీ (₹6,702.43) అలాగే సేవ్ అయ్యి ఉంది.', 'Your active paper cash (₹6,702.43) is tied to this login.')}
              </div>
            </div>

            <button
              type="button"
              disabled={isLoading}
              onClick={handleOneClickDemo}
              className="w-full py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              {isLoading ? t('లాగిన్ అవుతోంది...', 'Logging in...') : t('⚡ 1-క్లిక్ డెమో లాగిన్', '⚡ 1-Click Demo Login')}
            </button>
          </div>

          {/* Custom Credentials Form */}
          <form onSubmit={handleCustomLogin} className="space-y-2 pt-1">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                placeholder="name@example.com"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                placeholder="••••••••"
                required
              />
            </div>

            {errorMsg && (
              <div className="text-xs text-rose-400 p-2 rounded-lg bg-rose-500/10 border border-rose-500/20">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="text-xs text-emerald-400 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                {successMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 transition-all cursor-pointer disabled:opacity-50"
            >
              {t('కస్టమ్ లాగిన్', 'Custom Login')}
            </button>
          </form>

          {/* Security Note on Biometric App Lock */}
          <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[10px] text-slate-400 leading-relaxed flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
            <span>
              {t(
                '🔒 లోకల్ ఫోన్ లాక్ / బయోమెట్రిక్ సెక్యూరిటీ: రియల్ బ్రోకర్ API కనెక్ట్ చేసిన తర్వాత లైవ్ ట్రేడింగ్ కోసం ఆక్టివేట్ అవుతుంది.',
                '🔒 Biometric / Phone Lock Security will activate automatically when real live broker API is connected.'
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
