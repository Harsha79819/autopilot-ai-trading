import React, { useState } from 'react';
import { X, Lock, CheckCircle2, ShieldCheck, LogOut, UserPlus, Sparkles, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTrading } from '../../context/TradingContext';
import { useLanguage } from '../../context/LanguageContext';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose }) => {
  const { user, login, register, logout, isLoading } = useAuth();
  const { refreshPortfolio } = useTrading();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<'LOGIN' | 'NEW_ACCOUNT'>('LOGIN');
  const [email, setEmail] = useState('demo@autopilot.ai');
  const [password, setPassword] = useState('demo1234');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  // 1. Login with Harsha's existing demo account (preserves ₹6,702.43 & all trade history)
  const handleHarshaDemoLogin = async () => {
    setErrorMsg(null);
    try {
      await login('demo@autopilot.ai', 'demo1234');
      await refreshPortfolio();
      setSuccessMsg(t('హర్ష గారి డెమో అకౌంట్ లోకి లాగిన్ అయ్యారు! (₹6,702.43 బ్యాలెన్స్ సేఫ్)', 'Logged in as Harsha (₹6,702.43 balance safe)!'));
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 900);
    } catch (err: any) {
      setErrorMsg(err.message || t('లాగిన్ విఫలమైంది', 'Login failed'));
    }
  };

  // 2. Instant 1-Click Fresh Guest Account for Friend (Fresh clean ₹5,000, 0 trades)
  const handleCreateInstantFreshGuest = async () => {
    setErrorMsg(null);
    try {
      const randomId = Math.floor(1000 + Math.random() * 9000);
      const guestEmail = `trader_${randomId}@autopilot.ai`;
      const guestPass = 'demo1234';
      const guestName = `Friend Trader #${randomId}`;
      await register(guestEmail, guestPass, guestName);
      await refreshPortfolio();
      setSuccessMsg(t('ఫ్రెష్ డెమో అకౌంట్ క్రియేట్ అయ్యింది! (కొత్త ₹5,000 బ్యాలెన్స్)', 'Created Fresh Demo Account (Clean ₹5,000 Cash)!'));
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 1000);
    } catch (err: any) {
      setErrorMsg(err.message || t('ఫ్రెష్ అకౌంట్ క్రియేషన్ విఫలమైంది', 'Failed to create fresh account'));
    }
  };

  // 3. Custom Login
  const handleCustomLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await login(email.trim(), password);
      await refreshPortfolio();
      setSuccessMsg(t('విజయవంతంగా లాగిన్ అయ్యారు!', 'Successfully logged in!'));
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 900);
    } catch (err: any) {
      setErrorMsg(err.message || t('లాగిన్ విఫలమైంది', 'Login failed'));
    }
  };

  // 4. Custom Register
  const handleCustomRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await register(regEmail.trim(), regPassword, regName.trim());
      await refreshPortfolio();
      setSuccessMsg(t('కొత్త అకౌంట్ క్రియేట్ అయ్యింది!', 'Account created with fresh ₹5,000 cash!'));
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 1000);
    } catch (err: any) {
      setErrorMsg(err.message || t('రిజిస్ట్రేషన్ విఫలమైంది', 'Registration failed'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3.5 animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {t('మల్టీ-యూజర్ లాగిన్ & డెమో సెంటర్', 'Multi-User Demo & Login')}
              </h3>
              <span className="text-[10px] text-slate-400">Isolated Data Isolation</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white bg-slate-800/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3.5">
          {/* Active User Pill */}
          {user && (
            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t('ప్రస్తుత అకౌంట్:', 'Current Logged-in Account:')}</span>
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
              <div className="font-mono text-white mt-1 font-bold">{user.email}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{user.full_name || 'Trader'}</div>
            </div>
          )}

          {/* Mode Switcher Tabs */}
          <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('LOGIN')}
              className={`flex-1 py-1.5 rounded-lg text-center transition-all cursor-pointer ${
                activeTab === 'LOGIN'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              ⭐ {t('హర్ష గారి డెమో', 'Harsha Demo')}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('NEW_ACCOUNT')}
              className={`flex-1 py-1.5 rounded-lg text-center transition-all cursor-pointer ${
                activeTab === 'NEW_ACCOUNT'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              🆕 {t('ఫ్రెండ్స్ ఫ్రెష్ అకౌంట్', 'Friend Fresh Start')}
            </button>
          </div>

          {/* TAB 1: HARSHA'S DEMO ACCOUNT (Preserves existing ₹6,702.43) */}
          {activeTab === 'LOGIN' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-950/70 via-slate-900 to-slate-900 border border-indigo-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-300">
                    👑 {t('మీ స్వంత డెమో అకౌంట్', 'Your Personal Demo')}
                  </span>
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono font-bold">
                    ₹6,702.43 CASH
                  </span>
                </div>

                <div className="text-[11px] space-y-1 font-mono text-slate-300 bg-slate-950/80 p-2.5 rounded-xl border border-white/5">
                  <div><span className="text-slate-500 font-sans">Email:</span> demo@autopilot.ai</div>
                  <div><span className="text-slate-500 font-sans">Pass:</span> demo1234</div>
                  <div className="text-[10px] text-emerald-400 font-sans pt-1 border-t border-slate-800">
                    💰 {t('గత లాభాలు (+₹1,702.43) & హిస్టరీ మొత్తం సేఫ్ గా ఉంటాయి.', 'Past profits (+₹1,702.43) and trade history preserved.')}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleHarshaDemoLogin}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? t('లాగిన్ అవుతోంది...', 'Logging in...') : t('⚡ ఈ అకౌంట్‌తో కొనసాగండి', '⚡ Continue as Harsha Demo')}
                </button>
              </div>

              {/* Custom login form collapsible */}
              <form onSubmit={handleCustomLogin} className="space-y-2 pt-1 border-t border-slate-800/80">
                <span className="text-[10px] text-slate-500 block uppercase font-bold tracking-wider">
                  {t('లేదా ఈమెయిల్‌తో లాగిన్ చేయండి', 'Or login with custom credentials')}
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                  placeholder="demo@autopilot.ai"
                  required
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 cursor-pointer disabled:opacity-50"
                >
                  {t('లాగిన్', 'Login')}
                </button>
              </form>
            </div>
          )}

          {/* TAB 2: FRIEND'S FRESH DEMO ACCOUNT (Fresh ₹5,000, 0 trades) */}
          {activeTab === 'NEW_ACCOUNT' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-cyan-950/70 via-slate-900 to-slate-900 border border-cyan-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cyan-300">
                    ✨ {t('మీ ఫ్రెండ్ కోసం ఫ్రెష్ స్టార్ట్', 'Fresh Sandbox for Friends')}
                  </span>
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-mono font-bold">
                    FRESH ₹5,000
                  </span>
                </div>

                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {t(
                    'మీ ఫ్రెండ్ టెస్ట్ చేయాలనుకుంటే, క్రింది బటన్ నొక్కగానే అతనికి సపరేట్ గా సరికొత్త ₹5,000 తో ఫ్రెష్ అకౌంట్ వస్తుంది. మీ డబ్బులు, ట్రేడ్లు ఏమీ డిస్టర్బ్ అవ్వవు!',
                    'Click below to generate a brand new guest demo with clean ₹5,000 cash and 0 trades. Your data remains 100% safe and untouched!'
                  )}
                </p>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleCreateInstantFreshGuest}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isLoading ? t('క్రియేట్ అవుతోంది...', 'Creating...') : t('🆕 1-క్లిక్ ఫ్రెష్ డెమో అకౌంట్ (₹5,000)', '🆕 1-Click Fresh ₹5,000 Account')}</span>
                </button>
              </div>

              {/* Custom registration form */}
              <form onSubmit={handleCustomRegister} className="space-y-2 pt-1 border-t border-slate-800/80">
                <span className="text-[10px] text-slate-500 block uppercase font-bold tracking-wider">
                  {t('లేదా ఫ్రెండ్ స్వంత ఈమెయిల్‌తో రిజిస్టర్ అవ్వండి', 'Or friend registers with own email')}
                </span>
                <input
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-cyan-500"
                  placeholder="Friend Name (e.g. Suresh)"
                  required
                />
                <input
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                  placeholder="suresh@gmail.com"
                  required
                />
                <input
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 cursor-pointer disabled:opacity-50"
                >
                  {t('ఫ్రెష్ అకౌంట్ రిజిస్టర్ చేయండి', 'Create Free Fresh Account')}
                </button>
              </form>
            </div>
          )}

          {errorMsg && (
            <div className="text-xs text-rose-400 p-2 rounded-xl bg-rose-500/10 border border-rose-500/20">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="text-xs text-emerald-400 p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              {successMsg}
            </div>
          )}

          {/* Privacy & Isolation Note */}
          <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[10px] text-slate-400 leading-relaxed flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
            <span>
              {t(
                '🔒 డేటా ఐసోలేషన్: ప్రతి యూజర్‌కి సెపరేట్ పోర్ట్‌ఫోలియో, సెపరేట్ ట్రేడ్లు ఉంటాయి. ఒకరి డేటా ఇంకొకరికి కనిపించదు.',
                '🔒 Data Isolation: Each user has completely isolated portfolios and trades. Zero data overlap.'
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
