import React from 'react';
import { ShieldCheck, Lock, KeyRound, EyeOff, Heart } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

/**
 * Reflect.app-inspired Security & Privacy section featuring an animated
 * Cosmic Globe with rotating orbital rings and a pulsing Heart/Shield Core.
 */
export const ReflectSecuritySection: React.FC = () => {
  const { t } = useLanguage();

  const SECURITY_PILLARS = [
    {
      icon: Lock,
      title: t('ప్రత్యేక యూజర్ ఐసోలేషన్', 'Strict Per-User Isolation'),
      desc: t('ప్రతి ఖాతాకు ప్రత్యేక డేటాబేస్ & పోర్ట్‌ఫోలియో ఉంటుంది — ఇతరుల ట్రేడ్లు కనబడవు.', 'Every user account has an isolated portfolio, trade log & vault — zero cross-account visibility.'),
    },
    {
      icon: KeyRound,
      title: t('6-అంకెల OTP వెరిఫికేషన్', 'OTP-Verified Onboarding'),
      desc: t('ఇమెయిల్ OTP ధృవీకరణ తర్వాతే కొత్త ఖాతాలు యాక్టివేట్ అవుతాయి.', 'Every new account requires 6-digit email OTP verification before activation.'),
    },
    {
      icon: ShieldCheck,
      title: t('PIN-రక్షిత సేఫ్టీ వాల్ట్', 'PIN-Locked Capital Vault'),
      desc: t('మీ లాభాలను PIN తో లాక్ చేసి వాల్ట్ లో సురక్షితంగా దాచుకోవచ్చు.', 'Lock profits inside a dedicated PIN-protected Capital Vault separate from active trade margin.'),
    },
    {
      icon: EyeOff,
      title: t('ప్రైవేట్ & జీరో-లీక్ డిజైన్', 'Zero Credential Exposure'),
      desc: t('సున్నితమైన బ్రోకర్ కీలు & అలర్ట్ సెట్టింగ్స్ యూజర్లకు కనిపించవు.', 'Internal broker APIs, admin alerts & server keys are strictly isolated from client views.'),
    },
  ];

  return (
    <section className="space-y-8">
      {/* Centerpiece Cosmic Globe with Pulsing Heart Core */}
      <div className="flex flex-col items-center text-center space-y-5">
        <div className="relative w-52 h-52 sm:w-64 sm:h-64 flex items-center justify-center">
          {/* Ambient Soft Radial Glow (pointer-events-none, static blur) */}
          <div className="absolute inset-4 rounded-full bg-purple-600/25 blur-2xl pointer-events-none" />

          {/* Outer Rotating Orbital Ring */}
          <div className="absolute inset-0 rounded-full border border-purple-400/20 animate-orbit-slow pointer-events-none">
            <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-purple-300 shadow-[0_0_14px_rgba(216,180,254,0.9)]" />
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-indigo-400/80" />
          </div>

          {/* Middle Reverse Orbital Ring */}
          <div className="absolute inset-5 rounded-full border border-dashed border-violet-300/25 animate-orbit-reverse pointer-events-none">
            <span className="absolute top-1/2 -right-1 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-fuchsia-300 shadow-[0_0_12px_rgba(240,171,252,0.9)]" />
          </div>

          {/* Inner Cosmic Globe Sphere */}
          <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-full reflect-card flex items-center justify-center overflow-hidden shadow-[0_0_50px_rgba(124,58,237,0.38)]">
            {/* Subtle Globe Latitude/Longitude SVG */}
            <svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full opacity-35 pointer-events-none">
              <circle cx="60" cy="60" r="52" fill="none" stroke="#c4b5fd" strokeWidth="0.7" />
              <ellipse cx="60" cy="60" rx="28" ry="52" fill="none" stroke="#a78bfa" strokeWidth="0.7" />
              <ellipse cx="60" cy="60" rx="52" ry="20" fill="none" stroke="#a78bfa" strokeWidth="0.7" />
              <line x1="8" y1="60" x2="112" y2="60" stroke="#c4b5fd" strokeWidth="0.6" />
              <line x1="60" y1="8" x2="60" y2="112" stroke="#c4b5fd" strokeWidth="0.6" />
            </svg>

            {/* Pulsing Heart-Core inside the Globe */}
            <div className="relative z-10 w-14 h-14 rounded-2xl reflect-btn flex items-center justify-center animate-core-pulse">
              <Heart className="w-7 h-7 text-white fill-purple-200/80" />
            </div>
          </div>
        </div>

        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-400/25 text-purple-200 text-[11px] font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-purple-300" />
            <span>{t('హార్డ్‌న్డ్ సెక్యూరిటీ & ప్రైవసీ', 'Hardened Security & Privacy')}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black bg-gradient-to-b from-white via-purple-100 to-purple-300/75 bg-clip-text text-transparent">
            {t('మీ డేటా మరియు ట్రేడింగ్ పూర్తిగా సురక్షితం', 'Built with privacy & risk protection at the core')}
          </h2>
          <p className="text-xs sm:text-sm text-purple-100/65 leading-relaxed">
            {t(
              'ప్రతి యూజర్ డేటా JWT ఆథెంటికేషన్, OTP వెరిఫికేషన్ మరియు PIN వాల్ట్‌తో వేరుగా భద్రపరచబడుతుంది.',
              'Your trading history, capital vault, and analytics stay isolated behind JWT authentication, OTP verification, and automated risk guards.'
            )}
          </p>
        </div>
      </div>

      {/* 4 Crisp Privacy & Security Pillar Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {SECURITY_PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="reflect-card rounded-2xl p-4 space-y-2">
              <div className="w-8 h-8 rounded-xl bg-purple-500/15 border border-purple-400/25 flex items-center justify-center">
                <Icon className="w-4 h-4 text-purple-300" />
              </div>
              <h3 className="text-xs font-bold text-white">{item.title}</h3>
              <p className="text-[11px] text-purple-100/65 leading-relaxed">{item.desc}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
