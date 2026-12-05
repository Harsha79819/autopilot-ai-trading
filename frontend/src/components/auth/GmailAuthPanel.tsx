import React, { useEffect, useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

interface GmailAuthPanelProps {
  isActive?: boolean;
  onSuccess?: (message: string) => void;
  onError?: (message: string) => void;
}

/**
 * Shared Gmail Sign-Up / Sign-In & Google Identity Services button panel.
 * Reused by both WelcomeLoginGate (initial landing) and LoginModal (Accounts tab).
 */
export const GmailAuthPanel: React.FC<GmailAuthPanelProps> = ({
  isActive = true,
  onSuccess,
  onError,
}) => {
  const { login, register, googleLogin, isLoading } = useAuth();
  const { t } = useLanguage();

  const [authMode, setAuthMode] = useState<'SIGNUP' | 'SIGNIN'>('SIGNUP');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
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
            onSuccess?.(t('Google ఖాతాతో లాగిన్ అయ్యారు! మీ ₹5,000 డెస్క్ సిద్ధంగా ఉంది.', 'Signed in with Google! Your isolated ₹5,000 desk is ready.'));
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
    try {
      await register(regEmail.trim(), regPassword, regName.trim());
      onSuccess?.(t('మీ Gmail ఖాతా & ₹5,000 డెస్క్ సిద్ధమైంది!', 'New Gmail trading profile created with ₹5,000!'));
    } catch (err: any) {
      onError?.(err.message || 'Registration failed');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await login(email.trim(), password);
      onSuccess?.(t('Gmail తో విజయవంతంగా లాగిన్ అయ్యారు!', 'Signed in with Gmail!'));
    } catch (err: any) {
      onError?.(err.message || 'Authentication failed');
    }
  };

  return (
    <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-950/50 to-slate-900 border border-emerald-500/35 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-bold text-white">
            {t('Gmail లాగిన్ / కొత్త ఖాతా (ఇతరుల కోసం)', 'Gmail Login / Sign Up (For Others)')}
          </span>
        </div>
        <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono font-bold shrink-0">
          ISOLATED ₹5,000
        </span>
      </div>

      <p className="text-[11px] text-slate-300 leading-relaxed">
        {t(
          'ప్రతి Gmail యూజర్‌కు ప్రత్యేక ₹5,000 పేపర్ ట్రేడింగ్ డెస్క్ & హిస్టరీ వస్తాయి. Owner డెమో (demo@autopilot.ai) పూర్తిగా వేరుగా ఉంటుంది.',
          'Each Gmail gets its own separate ₹5,000 paper trading desk & history. Owner demo (demo@autopilot.ai) stays untouched.'
        )}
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
          className={`flex-1 py-1.5 rounded-lg transition cursor-pointer ${
            authMode === 'SIGNUP' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          {t('కొత్త Gmail ఖాతా', 'Create Gmail Account')}
        </button>
        <button
          type="button"
          onClick={() => setAuthMode('SIGNIN')}
          className={`flex-1 py-1.5 rounded-lg transition cursor-pointer ${
            authMode === 'SIGNIN' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          {t('Gmail సైన్ ఇన్', 'Gmail Sign In')}
        </button>
      </div>

      {authMode === 'SIGNUP' ? (
        <form onSubmit={handleRegisterSubmit} className="space-y-2">
          <input
            type="text"
            value={regName}
            onChange={(e) => setRegName(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-emerald-500"
            placeholder={t('మీ పేరు (ఉదా. Ravi)', 'Your Name (e.g. Ravi)')}
            required
          />
          <input
            type="email"
            value={regEmail}
            onChange={(e) => setRegEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-emerald-500"
            placeholder="yourname@gmail.com"
            required
          />
          <input
            type="password"
            minLength={6}
            value={regPassword}
            onChange={(e) => setRegPassword(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-emerald-500"
            placeholder={t('పాస్‌వర్డ్ (కనీసం 6 అక్షరాలు)', 'Password (min 6 chars)')}
            required
          />
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition cursor-pointer disabled:opacity-50"
          >
            {isLoading
              ? t('ఖాతా తయారవుతోంది...', 'Creating Account...')
              : t('నా Gmail డెస్క్ ప్రారంభించండి (₹5,000)', 'Create My Gmail Desk (₹5,000)')}
          </button>
        </form>
      ) : (
        <form onSubmit={handleLoginSubmit} className="space-y-2">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
            placeholder="yourname@gmail.com"
            required
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
            placeholder={t('పాస్‌వర్డ్', 'Password')}
            required
          />
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
          >
            {isLoading ? t('లాగిన్ అవుతోంది...', 'Signing In...') : t('Gmail తో సైన్ ఇన్ చేయండి', 'Sign In with Gmail')}
          </button>
        </form>
      )}
    </div>
  );
};
