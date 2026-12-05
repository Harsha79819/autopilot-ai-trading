import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  User,
  ShieldCheck,
  CheckCircle2,
  LogOut,
  Cpu,
  Bell,
  Lock,
  Sparkles,
  Sliders,
  RotateCcw,
  PlusCircle,
  Key,
  Mail
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useTrading } from '../../context/TradingContext';
import { useLanguage } from '../../context/LanguageContext';
import { formatINR } from '../../utils/currency';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'PROFILE' | 'ACCOUNTS';
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'PROFILE'
}) => {
  const { user, login, register, googleLogin, logout, isLoading } = useAuth();
  const { portfolio, refreshPortfolio, depositCapital, resetCapital } = useTrading();
  const { language, toggleLanguage } = useLanguage();

  const [activeTab, setActiveTab] = useState<'PROFILE' | 'ACCOUNTS'>(initialTab);
  const [authMode, setAuthMode] = useState<'SIGNUP' | 'SIGNIN'>('SIGNUP');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [googleConfig, setGoogleConfig] = useState<{ enabled: boolean; client_id: string }>({ enabled: false, client_id: '' });
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    api.getGoogleAuthConfig().then((cfg) => {
      if (active) setGoogleConfig(cfg);
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'ACCOUNTS' || !googleConfig.enabled || !googleConfig.client_id) return;

    const renderGoogleButton = () => {
      const g = (window as any).google?.accounts?.id;
      if (!g || !googleBtnRef.current) return;
      g.initialize({
        client_id: googleConfig.client_id,
        callback: async (response: { credential?: string }) => {
          if (!response?.credential) return;
          setFeedback(null);
          try {
            await googleLogin(response.credential);
            await refreshPortfolio();
            setFeedback({ type: 'success', message: 'Signed in with Google! Your isolated ₹5,000 desk is ready.' });
            setTimeout(() => {
              setFeedback(null);
              onClose();
            }, 900);
          } catch (err: any) {
            setFeedback({ type: 'error', message: err.message || 'Google Sign-In failed' });
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      g.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        width: 320,
        text: 'continue_with',
      });
    };

    if ((window as any).google?.accounts?.id) {
      renderGoogleButton();
      return;
    }

    const existingScript = document.getElementById('google-gsi-client');
    if (existingScript) {
      existingScript.addEventListener('load', renderGoogleButton);
      return () => existingScript.removeEventListener('load', renderGoogleButton);
    }

    const script = document.createElement('script');
    script.id = 'google-gsi-client';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderGoogleButton;
    document.body.appendChild(script);
  }, [isOpen, activeTab, googleConfig, googleLogin, refreshPortfolio, onClose]);

  if (!isOpen) return null;

  // Switch to Primary Demo Profile (Preserves primary trading history)
  const handleSelectPrimaryProfile = async () => {
    setFeedback(null);
    try {
      await login('demo@autopilot.ai', 'demo1234');
      await refreshPortfolio();
      setFeedback({ type: 'success', message: 'Switched to Primary Trading Desk' });
      setTimeout(() => {
        setFeedback(null);
        onClose();
      }, 800);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to switch profile' });
    }
  };

  // Generate Isolated Guest Profile with Clean ₹5,000
  const handleCreateIsolatedProfile = async () => {
    setFeedback(null);
    try {
      const randomId = Math.floor(1000 + Math.random() * 9000);
      const guestEmail = `trader_${randomId}@autopilot.ai`;
      const guestPass = 'demo1234';
      const guestName = `Guest Trader #${randomId}`;
      await register(guestEmail, guestPass, guestName);
      await refreshPortfolio();
      setFeedback({ type: 'success', message: `Generated new isolated profile with clean ₹5,000 cash!` });
      setTimeout(() => {
        setFeedback(null);
        onClose();
      }, 900);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Profile generation failed' });
    }
  };

  const handleCustomLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await login(email.trim(), password);
      await refreshPortfolio();
      setFeedback({ type: 'success', message: 'Successfully authenticated' });
      setTimeout(() => {
        setFeedback(null);
        onClose();
      }, 800);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Authentication failed' });
    }
  };

  const handleCustomRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await register(regEmail.trim(), regPassword, regName.trim());
      await refreshPortfolio();
      setFeedback({ type: 'success', message: 'New trading profile registered!' });
      setTimeout(() => {
        setFeedback(null);
        onClose();
      }, 900);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Registration failed' });
    }
  };

  const handleQuickDeposit = async (amt: number) => {
    try {
      await depositCapital(amt, 'Sandbox Top-up via User Profile Settings');
      setFeedback({ type: 'success', message: `Added ${formatINR(amt)} to sandbox balance!` });
      setTimeout(() => setFeedback(null), 1500);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Deposit failed' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 font-bold">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                User Profile & Settings
              </h3>
              <span className="text-[10px] text-slate-400 font-mono">AutoPilot AI Trading Platform</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white bg-slate-800/80 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-4 pt-3 pb-1 bg-slate-900">
          <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('PROFILE')}
              className={`flex-1 py-1.5 rounded-lg text-center transition-all cursor-pointer ${
                activeTab === 'PROFILE'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              👤 Profile & Settings
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ACCOUNTS')}
              className={`flex-1 py-1.5 rounded-lg text-center transition-all cursor-pointer ${
                activeTab === 'ACCOUNTS'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              🔄 Account Switcher
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-4 overflow-y-auto space-y-4">

          {/* Feedback Alert */}
          {feedback && (
            <div
              className={`text-xs p-2.5 rounded-xl border flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.message}</span>
            </div>
          )}

          {/* TAB 1: PROFILE & SETTINGS */}
          {activeTab === 'PROFILE' && (
            <div className="space-y-3.5">
              
              {/* Active User Card */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-slate-950 to-slate-900 border border-slate-800 shadow-md">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center font-bold text-white text-sm shadow-md shadow-cyan-500/20">
                      {user?.full_name ? user.full_name.slice(0, 2).toUpperCase() : 'PT'}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">
                        {user?.full_name || 'Pro Trader (Primary Desk)'}
                      </div>
                      <div className="text-[11px] font-mono text-cyan-400">
                        {user?.email || 'demo@autopilot.ai'}
                      </div>
                    </div>
                  </div>
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono font-bold">
                    ACTIVE
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-3 text-xs">
                  <div className="bg-slate-950/60 p-2.5 rounded-xl border border-white/5">
                    <span className="text-slate-500 text-[10px] block">Equity Available Cash</span>
                    <span className="text-sm font-mono font-bold text-white">
                      {formatINR(portfolio?.cash_balance ?? 0)}
                    </span>
                  </div>
                  <div className="bg-slate-950/60 p-2.5 rounded-xl border border-white/5">
                    <span className="text-slate-500 text-[10px] block">Equity Net P&L</span>
                    <span className={`text-sm font-mono font-bold ${(portfolio?.metrics?.net_pnl ?? portfolio?.realized_pnl ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {(portfolio?.metrics?.net_pnl ?? portfolio?.realized_pnl ?? 0) >= 0 ? '+' : ''}
                      {formatINR(portfolio?.metrics?.net_pnl ?? portfolio?.realized_pnl ?? 0)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Core System Settings */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                  System & Risk Settings
                </span>

                <div className="rounded-2xl bg-slate-950/80 border border-slate-800 divide-y divide-slate-800/60 text-xs">
                  
                  {/* Broker Bridge */}
                  <div className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Cpu className="w-4 h-4 text-cyan-400" />
                      <div>
                        <div className="font-semibold text-white">Broker Bridge Gateway</div>
                        <div className="text-[10px] text-slate-400">Paper Sandbox (Angel One & Zerodha Ready)</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                      SANDBOX
                    </span>
                  </div>

                  {/* Risk Parameters */}
                  <div className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <div>
                        <div className="font-semibold text-white">Autonomous Risk Limits</div>
                        <div className="text-[10px] text-slate-400">-20% Stop Loss • +40% Target • 15:10 IST EOD</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                      ENFORCED
                    </span>
                  </div>

                  {/* App Security */}
                  <div className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Lock className="w-4 h-4 text-amber-400" />
                      <div>
                        <div className="font-semibold text-white">Biometric & Phone App Lock</div>
                        <div className="text-[10px] text-slate-400">Pre-armed for live Demat order authorization</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                      STANDBY
                    </span>
                  </div>

                  {/* Language Setting */}
                  <div className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Sliders className="w-4 h-4 text-indigo-400" />
                      <div>
                        <div className="font-semibold text-white">Language / భాష</div>
                        <div className="text-[10px] text-slate-400">Current: {language === 'te' ? 'తెలుగు' : 'English'}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={toggleLanguage}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition cursor-pointer"
                    >
                      {language === 'te' ? 'Switch to EN' : 'తెలుగు లోకి మార్చు'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Capital Management */}
              <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Sandbox Capital Top-up
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickDeposit(5000)}
                    className="flex-1 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 text-xs font-bold border border-cyan-500/30 transition cursor-pointer"
                  >
                    +₹5,000 Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickDeposit(10000)}
                    className="flex-1 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs font-bold border border-indigo-500/30 transition cursor-pointer"
                  >
                    +₹10,000 Cash
                  </button>
                </div>
              </div>

              {/* Sign out */}
              <div className="pt-1 flex justify-between items-center">
                <span className="text-[11px] text-slate-500 font-mono">Logged in as {user?.email}</span>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    onClose();
                  }}
                  className="text-xs text-rose-400 hover:text-rose-300 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>

            </div>
          )}

          {/* TAB 2: ACCOUNT SWITCHER */}
          {activeTab === 'ACCOUNTS' && (
            <div className="space-y-3.5">

              {/* Profile Option 1: Gmail Sign-In / Create Gmail Account (Isolated per User) */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-950/50 to-slate-900 border border-emerald-500/35 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold text-white">Gmail Login (For Others)</span>
                  </div>
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono font-bold">
                    ISOLATED ₹5,000
                  </span>
                </div>

                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Each Gmail gets its own separate ₹5,000 paper trading desk &amp; history. Owner demo (<code className="text-indigo-300">demo@autopilot.ai</code>) stays untouched.
                </p>

                {googleConfig.enabled && (
                  <div className="flex flex-col items-center py-1">
                    <div ref={googleBtnRef} />
                    <span className="text-[10px] text-slate-500 mt-1.5">— or use Gmail &amp; Password —</span>
                  </div>
                )}

                <div className="flex bg-slate-950/90 p-1 rounded-xl border border-slate-800 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setAuthMode('SIGNUP')}
                    className={`flex-1 py-1 rounded-lg transition cursor-pointer ${
                      authMode === 'SIGNUP' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Create Gmail Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('SIGNIN')}
                    className={`flex-1 py-1 rounded-lg transition cursor-pointer ${
                      authMode === 'SIGNIN' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Gmail Sign In
                  </button>
                </div>

                {authMode === 'SIGNUP' ? (
                  <form onSubmit={handleCustomRegister} className="space-y-2">
                    <input
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-emerald-500"
                      placeholder="Your Name (e.g. Ravi)"
                      required
                    />
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-emerald-500"
                      placeholder="yourname@gmail.com"
                      required
                    />
                    <input
                      type="password"
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-emerald-500"
                      placeholder="Password (min 6 chars)"
                      required
                    />
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition cursor-pointer disabled:opacity-50"
                    >
                      {isLoading ? 'Creating Account...' : 'Create My Gmail Desk (₹5,000)'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleCustomLogin} className="space-y-2">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                      placeholder="yourname@gmail.com"
                      required
                    />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                      placeholder="Password"
                      required
                    />
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
                    >
                      {isLoading ? 'Signing In...' : 'Sign In with Gmail'}
                    </button>
                  </form>
                )}
              </div>

              {/* Profile Option 2: Owner Primary Demo Desk */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-950/60 to-slate-900 border border-indigo-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-base">⭐</span>
                    <span className="text-xs font-bold text-white">Owner Demo Profile</span>
                  </div>
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-mono font-bold">
                    YOUR DEMO
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/80 border border-white/5 font-mono text-[11px] text-slate-300 space-y-0.5">
                  <div>Email: <strong className="text-white">demo@autopilot.ai</strong></div>
                  <div className="text-[10px] text-emerald-400 pt-0.5">
                    ✓ Your trades, Capital Vault &amp; history stay safe here.
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleSelectPrimaryProfile}
                  className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? 'Switching...' : 'Switch to Owner Demo (demo@autopilot.ai)'}
                </button>
              </div>

              {/* Profile Option 3: Quick Guest Profile */}
              <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                    <span className="text-xs font-bold text-white">Quick Guest Sandbox</span>
                  </div>
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-mono font-bold">
                    1-CLICK
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleCreateIsolatedProfile}
                  className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-200 font-bold text-xs transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 border border-slate-700"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>{isLoading ? 'Creating...' : 'Create Instant Guest Desk (₹5,000)'}</span>
                </button>
              </div>

            </div>
          )}

        </div>

      </div>
    </div>
  );
};
