import React, { useEffect, useRef, useState } from 'react';
import { LogIn, UserPlus, KeyRound, Eye, EyeOff } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

interface GmailAuthPanelProps {
  isActive?: boolean;
  onSuccess?: (message: string) => void;
  onError?: (message: string) => void;
}

/**
 * Standard Website Login / 2-Step OTP Verified Register form.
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

  // 2-step verified registration state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const [alreadyExistsHint, setAlreadyExistsHint] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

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

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlreadyExistsHint(false);
    if (regPassword !== confirmPassword) {
      onError?.(t('పాస్‌వర్డ్‌లు సరిపోలడం లేదు.', 'Passwords do not match.'));
      return;
    }
    setOtpSending(true);
    try {
      const res = await api.sendRegisterOtp(regEmail.trim());
      setOtpSent(true);
      onSuccess?.(res.message || t('మీ Gmail కు 6-అంకెల OTP పంపించాము!', '6-digit verification code sent to your email!'));
    } catch (err: any) {
      const msg = err.message || 'Failed to send verification code';
      if (msg.toLowerCase().includes('already exists')) {
        setAlreadyExistsHint(true);
      }
      onError?.(msg);
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.trim().length !== 6) {
      onError?.(t('6-అంకెల OTP కోడ్ ఎంటర్ చేయండి.', 'Please enter the 6-digit OTP code.'));
      return;
    }
    try {
      await register(regEmail.trim(), regPassword, regName.trim(), otpCode.trim());
      onSuccess?.(t('Gmail వెరిఫికేషన్ పూర్తి! మీ ఖాతా సిద్ధమైంది.', 'Email verified & account registered!'));
    } catch (err: any) {
      onError?.(err.message || 'OTP verification failed');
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
          onClick={() => {
            setAuthMode('SIGNIN');
            setAlreadyExistsHint(false);
          }}
          className={`flex-1 py-2 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
            authMode === 'SIGNIN' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
          }`}
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>{t('లాగిన్ (Login)', 'Login')}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMode('SIGNUP');
            setAlreadyExistsHint(false);
          }}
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
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-indigo-500"
                placeholder="••••••••"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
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
      ) : !otpSent ? (
        <form onSubmit={handleSendOtp} className="space-y-2.5">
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
              {t('Gmail / ఇమెయిల్ (OTP వస్తుంది)', 'Email Address (OTP Verified)')}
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
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full px-3.5 py-2 pr-9 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-emerald-500"
                  placeholder="Min 6 chars"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                {t('పాస్‌వర్డ్ నిర్ధారణ', 'Confirm Password')}
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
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
            disabled={otpSending}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg transition cursor-pointer disabled:opacity-50"
          >
            {otpSending
              ? t('OTP పంపిస్తున్నాము...', 'Sending OTP...')
              : t('వెరిఫికేషన్ కోడ్ (OTP) పంపండి', 'Send Verification Code (OTP)')}
          </button>

          {alreadyExistsHint && (
            <button
              type="button"
              onClick={() => {
                setEmail(regEmail.trim());
                setAuthMode('SIGNIN');
                setAlreadyExistsHint(false);
              }}
              className="w-full py-2 rounded-xl bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-400/40 text-indigo-200 font-bold text-xs cursor-pointer"
            >
              {t(`ఈ ఖాతా ఇప్పటికే ఉంది — ${regEmail} తో Login అవ్వండి →`, `Account exists — Login with ${regEmail} →`)}
            </button>
          )}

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
      ) : (
        <form onSubmit={handleVerifyAndRegister} className="space-y-3">
          <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-200 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {t(
                `${regEmail} కు పంపిన 6-అంకెల OTP ఎంటర్ చేయండి.`,
                `Enter the 6-digit OTP sent to ${regEmail}.`
              )}
            </span>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-300 block mb-1">
              {t('6-అంకెల OTP కోడ్', '6-Digit OTP Code')}
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-emerald-500/50 text-white text-center text-base font-mono tracking-[0.4em] focus:outline-none focus:border-emerald-400"
              placeholder="123456"
              required
            />
          </div>
          <button
            type="submit"
            disabled={isLoading || otpCode.length !== 6}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg transition cursor-pointer disabled:opacity-50"
          >
            {isLoading
              ? t('వెరిఫై అవుతోంది...', 'Verifying...')
              : t('OTP వెరిఫై చేసి ఖాతా తెరవండి', 'Verify OTP & Create Account')}
          </button>
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <button
              type="button"
              onClick={() => {
                setOtpSent(false);
                setOtpCode('');
              }}
              className="hover:text-white cursor-pointer"
            >
              {t('← ఇమెయిల్ మార్చండి', '← Change Email')}
            </button>
            <button
              type="button"
              disabled={otpSending}
              onClick={handleSendOtp}
              className="text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer disabled:opacity-50"
            >
              {otpSending ? t('పంపిస్తున్నాము...', 'Sending...') : t('OTP మళ్ళీ పంపండి', 'Resend OTP')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
