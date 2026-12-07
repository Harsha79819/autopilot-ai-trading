import React from 'react';
import { ShieldCheck, Lock, KeyRound, EyeOff } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

/**
 * Reflect.app-inspired Privacy & Encryption section with a glowing radial Shield/Lock core
 * and concentric radar rings, plus 4 crisp security pillars.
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
      {/* Reflect Privacy Centerpiece: Glowing Shield/Lock Core + Concentric Radar Rings */}
      <div className="flex flex-col items-center text-center space-y-5">
        <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
          {/* Ambient Violet Radial Glow */}
          <div className="absolute inset-4 rounded-full bg-purple-600/25 blur-2xl pointer-events-none" />

          {/* Diagonal Subtle Light Beams */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,rgba(167,139,250,0.14)_35deg,transparent_70deg,transparent_180deg,rgba(192,132,252,0.12)_215deg,transparent_250deg)] animate-orbit-slow pointer-events-none" />

          {/* Outer & Middle Concentric Rings */}
          <div className="absolute inset-1 rounded-full border border-purple-400/20 pointer-events-none" />
          <div className="absolute inset-7 rounded-full border border-dashed border-violet-300/25 animate-orbit-reverse pointer-events-none">
            <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-purple-300 shadow-[0_0_12px_rgba(216,180,254,0.9)]" />
          </div>
          <div className="absolute inset-14 rounded-full border border-purple-400/25 pointer-events-none" />

          {/* Central Glowing Shield/Lock Emblem */}
          <div className="relative z-10 w-20 h-20 rounded-2xl reflect-card flex items-center justify-center shadow-[0_0_45px_rgba(124,58,237,0.45)] animate-core-pulse">
            <div className="w-12 h-12 rounded-xl reflect-btn flex items-center justify-center">
              <Lock className="w-6 h-6 text-white" />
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
