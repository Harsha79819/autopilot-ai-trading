import React, { useEffect, useRef, useState } from 'react';
import { LogIn, UserPlus } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

interface GmailAuthPanelProps {
  isActive?: boolean;
  onSuccess?: (message: string) => void;
  onError?: (message: string) => void;
}

/**
 * Standard Website Login / Register form (Email + Password + Confirm Password + optional Google Sign-In).
 * Reused by both WelcomeLoginGate (initial landing) and LoginModal (Accounts tab).
 */
export const GmailAuthPanel: React.FC<GmailAuthPanelProps> = ({
  isActive = true,
  onSuccess,
  onError,
}) => {
  const { login, register, googleLogin, isLoading } = useAuth();
  const { t } = useLanguage();

  const [authMode, setAuthMode] = useState<'SIGNIN' | 'SIGNUP'>('SIGNIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [googleConfig, setGoogleConfig] = useState<{ enabled: boolean; client_id: string }>({
    enabled: false,
    client_id: '',
  });
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isActive) return;
    let mounted = true;
    api.getGoogleAuthConfig().then((cfg) => {
      if (mounted) setGoogleConfig(cfg);
    });
    return () => {
      mounted = false;
    };
  }, [isActive]);

  useEffect(() => {
    if (!isActive || !googleConfig.enabled || !googleConfig.client_id) return;

    const renderGoogleButton = () => {
      const g = (window as any).google?.accounts?.id;
      if (!g || !googleBtnRef.current) return;
      g.initialize({
        client_id: googleConfig.client_id,
        callback: async (response: { credential?: string }) => {
          if (!response?.credential) return;
          try {
            await googleLogin(response.credential);
            onSuccess?.(t('Google తో లాగిన్ అయ్యారు!', 'Signed in with Google!'));
          } catch (err: any) {
            onError?.(err.message || 'Google Sign-In failed');
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      g.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        width: 300,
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
  }, [isActive, googleConfig, googleLogin, onSuccess, onError, t]);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regPassword !== confirmPassword) {
      onError?.(t('పాస్‌వర్డ్‌లు సరిపోలడం లేదు.', 'Passwords do not match.'));
      return;
    }
    try {
      await register(regEmail.trim(), regPassword, regName.trim());
      onSuccess?.(t('మీ ఖాతా విజయవంతంగా రిజిస్టర్ అయింది!', 'Account registered successfully!'));
    } catch (err: any) {
      onError?.(err.message || 'Registration failed');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await login(email.trim(), password);
      onSuccess?.(t('విజయవంతంగా లాగిన్ అయ్యారు!', 'Signed in successfully!'));
    } catch (err: any) {
      onError?.(err.message || 'Invalid email or password');
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/95 border border-slate-800 shadow-2xl space-y-4">
      {/* Standard Login / Register Tabs */}
      <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-bold">
        <button
          type="button"
          onClick={() => setAuthMode('SIGNIN')}
          className={`flex-1 py-2 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
            authMode === 'SIGNIN' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
          }`}
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>{t('లాగిన్ (Login)', 'Login')}</span>
        </button>
        <button
          type="button"
          onClick={() => setAuthMode('SIGNUP')}
          className={`flex-1 py-2 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
            authMode === 'SIGNUP' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
          }`}
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>{t('రిజిస్టర్ (Register)', 'Register')}</span>
        </button>
      </div>

      {googleConfig.enabled && (
        <div className="flex flex-col items-center">
          <div ref={googleBtnRef} />
          <div className="w-full flex items-center gap-2 my-2 text-[10px] text-slate-500">
            <div className="flex-1 h-px bg-slate-800" />
            <span>{t('లేదా Email తో', 'or with email')}</span>
            <div className="flex-1 h-px bg-slate-800" />
          </div>
        </div>
      )}

      {authMode === 'SIGNIN' ? (
        <form onSubmit={handleLoginSubmit} className="space-y-3">
          <div>
            <label className="text-[11px] font-semibold text-slate-300 block mb-1">
              {t('ఇమెయిల్ (Gmail / Email)', 'Email Address')}
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-indigo-500"
              placeholder="yourname@gmail.com"
              required
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-300 block mb-1">
              {t('పాస్‌వర్డ్', 'Password')}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-indigo-500"
              placeholder="••••••••"
              required
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg transition cursor-pointer disabled:opacity-50"
          >
            {isLoading ? t('లాగిన్ అవుతోంది...', 'Signing In...') : t('లాగిన్ చేయండి (Login)', 'Login')}
          </button>
          <p className="text-[11px] text-center text-slate-400">
            {t('ఖాతా లేదా?', "Don't have an account?")}{' '}
            <button
              type="button"
              onClick={() => setAuthMode('SIGNUP')}
              className="text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer"
            >
              {t('రిజిస్టర్ అవ్వండి', 'Register here')}
            </button>
          </p>
        </form>
      ) : (
        <form onSubmit={handleRegisterSubmit} className="space-y-2.5">
          <div>
            <label className="text-[11px] font-semibold text-slate-300 block mb-1">
              {t('పూర్తి పేరు', 'Full Name')}
            </label>
            <input
              type="text"
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-emerald-500"
              placeholder={t('మీ పేరు (ఉదా. Ravi)', 'Your Name')}
              required
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-300 block mb-1">
              {t('Gmail / ఇమెయిల్', 'Email Address')}
            </label>
            <input
              type="email"
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-emerald-500"
              placeholder="yourname@gmail.com"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                {t('పాస్‌వర్డ్', 'Password')}
              </label>
              <input
                type="password"
                minLength={6}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-emerald-500"
                placeholder="Min 6 chars"
                required
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                {t('పాస్‌వర్డ్ నిర్ధారణ', 'Confirm Password')}
              </label>
              <input
                type="password"
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-emerald-500"
                placeholder="Re-enter"
                required
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg transition cursor-pointer disabled:opacity-50"
          >
            {isLoading ? t('రిజిస్టర్ అవుతోంది...', 'Creating Account...') : t('ఖాతా సృష్టించండి (Register)', 'Create Account (₹5,000 Paper Cash)')}
          </button>
          <p className="text-[11px] text-center text-slate-400">
            {t('ఇప్పటికే ఖాతా ఉందా?', 'Already have an account?')}{' '}
            <button
              type="button"
              onClick={() => setAuthMode('SIGNIN')}
              className="text-indigo-400 hover:text-indigo-300 font-bold cursor-pointer"
            >
              {t('లాగిన్ అవ్వండి', 'Login here')}
            </button>
          </p>
        </form>
      )}
    </div>
  );
};
