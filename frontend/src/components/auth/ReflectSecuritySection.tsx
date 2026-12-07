import React from 'react';
import { ShieldCheck, Lock, KeyRound, EyeOff } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

/**
 * Reflect.app-inspired Hardened Security & Privacy section featuring
 * ultra-fine faded concentric radar rings, a top-down violet spotlight, and a brushed-glass Lock core.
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
    <section className="space-y-10">
      {/* Architectural Privacy Radar & Brushed-Glass Lock Core */}
      <div className="flex flex-col items-center text-center space-y-5">
        <div
          className="relative w-72 h-56 sm:w-96 sm:h-64 flex items-center justify-center overflow-hidden"
          style={{
            maskImage: 'radial-gradient(ellipse 72% 72% at 50% 50%, #000 35%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse 72% 72% at 50% 50%, #000 35%, transparent 100%)',
          }}
        >
          {/* Soft Top-Down Violet Spotlight Cone */}
          <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-56 h-48 bg-gradient-to-b from-purple-400/25 via-violet-600/15 to-transparent blur-2xl" />

          {/* Fine 1px Hairline Concentric Radar Rings */}
          <div className="pointer-events-none absolute w-72 h-72 rounded-full border border-purple-300/10" />
          <div className="pointer-events-none absolute w-56 h-56 rounded-full border border-purple-300/15" />
          <div className="pointer-events-none absolute w-40 h-40 rounded-full border border-purple-300/20" />
          <div className="pointer-events-none absolute inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-purple-300/15 to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 w-[1px] bg-gradient-to-b from-transparent via-purple-300/15 to-transparent" />

          {/* Brushed Dark-Glass Lock Emblem */}
          <div className="relative z-10 w-20 h-20 rounded-2xl bg-gradient-to-b from-[#1A1038]/95 to-[#08041A]/95 border border-purple-300/25 flex items-center justify-center shadow-[0_18px_45px_rgba(0,0,0,0.75),0_0_40px_rgba(124,58,237,0.28),inset_0_1px_0_rgba(233,213,255,0.28)]">
            <Lock className="w-8 h-8 text-purple-200 stroke-[1.6]" />
          </div>
        </div>

        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-400/20 text-purple-200/90 text-[11px] font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-purple-300" />
            <span>{t('హార్డ్‌న్డ్ సెక్యూరిటీ & ప్రైవసీ', 'Encryption & Privacy')}</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.025em] bg-gradient-to-b from-white via-purple-100 to-purple-300/75 bg-clip-text text-transparent">
            {t('మీ డేటా మరియు ట్రేడింగ్ పూర్తిగా సురక్షితం', 'Hardened security, built into every layer')}
          </h2>
          <p className="text-xs sm:text-sm text-purple-100/60 leading-relaxed">
            {t(
              'ప్రతి యూజర్ డేటా JWT ఆథెంటికేషన్, OTP వెరిఫికేషన్ మరియు PIN వాల్ట్‌తో వేరుగా భద్రపరచబడుతుంది.',
              'Your trading history, capital vault, and analytics remain strictly isolated behind JWT sessions, OTP verification, and automated risk guards.'
            )}
          </p>
        </div>
      </div>

      {/* 4 Crisp Architectural Pillar Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {SECURITY_PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="reflect-card rounded-2xl p-4 space-y-2">
              <div className="w-8 h-8 rounded-xl bg-purple-500/10 border border-purple-400/20 flex items-center justify-center">
                <Icon className="w-4 h-4 text-purple-200 stroke-[1.6]" />
              </div>
              <h3 className="text-xs font-semibold text-white">{item.title}</h3>
              <p className="text-[11px] text-purple-100/60 leading-relaxed">{item.desc}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
