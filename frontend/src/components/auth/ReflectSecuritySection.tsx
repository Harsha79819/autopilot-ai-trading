import React from 'react';
import { ShieldCheck, Lock, KeyRound, EyeOff } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const CIPHER_ROWS = [
  '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08  AES-256-GCM  JWT:HS256',
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  USER_ISOLATION  TLS_1.3',
  '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a  OTP_VERIFIED  VAULT_PIN',
  'ef2d127de37b942baad06145e54b0c619a1f22327b2ebbcfbec78f5564afe39d  ZERO_LEAK_KEY  HMAC_SHA256',
  '7902699be42c8a8e46fbbb4501726517e86b22c56a189f7625a6da49081b2451  NEON_SSL_REQ  PER_USER_ID',
  '2c624232cdd221771294dfbb310aca000a0df6ac8b66b696d90ef06fdefb64a3  STRICT_PAPER  AUDIT_SIGNED',
  '19581e27de7ced00ff1ce50b2047e7a567c76b1cbaebabe5ef03f7c3017bb5b7  RISK_GUARD_ON  15:10_IST',
];

/**
 * Reflect.app-inspired Privacy & Security section:
 * Glowing purple padlock centered over a radial cipher-text field that illuminates
 * in electric blue/lavender around the core, paired with a borderless 1px crosshair grid.
 */
export const ReflectSecuritySection: React.FC = () => {
  const { t } = useLanguage();

  const SECURITY_PILLARS = [
    {
      icon: Lock,
      title: t('ప్రత్యేక యూజర్ ఐసోలేషన్', 'Strict Per-User Isolation'),
      desc: t(
        'ప్రతి ఖాతాకు ప్రత్యేక డేటాబేస్ & పోర్ట్‌ఫోలియో ఉంటుంది — ఇతరుల ట్రేడ్లు కనబడవు.',
        'Every user account has an isolated portfolio, trade log & vault — zero cross-account visibility.'
      ),
    },
    {
      icon: KeyRound,
      title: t('6-అంకెల OTP వెరిఫికేషన్', 'OTP-Verified Onboarding'),
      desc: t(
        'ఇమెయిల్ OTP ధృవీకరణ తర్వాతే కొత్త ఖాతాలు యాక్టివేట్ అవుతాయి.',
        'Every new account requires 6-digit email OTP verification before activation.'
      ),
    },
    {
      icon: ShieldCheck,
      title: t('PIN-రక్షిత సేఫ్టీ వాల్ట్', 'PIN-Locked Capital Vault'),
      desc: t(
        'మీ లాభాలను PIN తో లాక్ చేసి వాల్ట్ లో సురక్షితంగా దాచుకోవచ్చు.',
        'Lock profits inside a dedicated PIN-protected Capital Vault separate from active trade margin.'
      ),
    },
    {
      icon: EyeOff,
      title: t('ప్రైవేట్ & జీరో-లీక్ డిజైన్', 'Zero Credential Exposure'),
      desc: t(
        'సున్నితమైన బ్రోకర్ కీలు & అలర్ట్ సెట్టింగ్స్ యూజర్లకు కనిపించవు.',
        'Internal broker APIs, admin alerts & server keys are strictly isolated from client views.'
      ),
    },
  ];

  return (
    <section className="space-y-12 py-4">
      {/* Reflect Signature Cipher-Field & Glowing Padlock */}
      <div className="flex flex-col items-center text-center space-y-6">
        <div
          className="relative w-full max-w-2xl h-64 sm:h-72 flex items-center justify-center overflow-hidden"
          style={{
            maskImage: 'radial-gradient(ellipse 68% 70% at 50% 50%, #000 32%, transparent 96%)',
            WebkitMaskImage: 'radial-gradient(ellipse 68% 70% at 50% 50%, #000 32%, transparent 96%)',
          }}
        >
          {/* Dimmed Outer Cipher Matrix */}
          <div className="pointer-events-none select-none absolute inset-0 flex flex-col justify-center items-center gap-2 font-mono text-[10px] sm:text-[11px] tracking-widest text-[#efedfd]/15 whitespace-nowrap">
            {CIPHER_ROWS.map((row, idx) => (
              <div key={idx}>{row}</div>
            ))}
          </div>

          {/* Illuminated Electric-Blue/Violet Cipher Core (clipped softly to center) */}
          <div
            className="pointer-events-none select-none absolute inset-0 flex flex-col justify-center items-center gap-2 font-mono text-[10px] sm:text-[11px] tracking-widest text-[#9cb2ff]/80 whitespace-nowrap"
            style={{
              maskImage: 'radial-gradient(circle 145px at 50% 50%, #000 10%, transparent 95%)',
              WebkitMaskImage: 'radial-gradient(circle 145px at 50% 50%, #000 10%, transparent 95%)',
            }}
          >
            {CIPHER_ROWS.map((row, idx) => (
              <div key={idx}>{row}</div>
            ))}
          </div>

          {/* Radial Blue-Violet Glow Behind Padlock */}
          <div className="pointer-events-none absolute w-56 h-56 rounded-full bg-[radial-gradient(circle,rgba(147,130,255,0.38)_0%,rgba(80,70,228,0.16)_45%,transparent_72%)]" />
          <div className="pointer-events-none absolute w-44 h-44 rounded-full border border-[#ba9cff]/25" />

          {/* Brushed Dark-Glass Glowing Padlock */}
          <div className="relative z-10 w-20 h-20 rounded-2xl bg-gradient-to-b from-[#1e1244]/95 to-[#080418]/95 border border-[#cfb8ff]/35 flex items-center justify-center shadow-[0_20px_50px_rgba(0,0,0,0.85),0_0_45px_rgba(147,130,255,0.45),inset_0_1px_0_rgba(255,255,255,0.28)]">
            <Lock className="w-8 h-8 text-[#e5d9ff] stroke-[1.6]" />
          </div>
        </div>

        <div className="space-y-3 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[#ba9cff] text-[11px] font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-[#ba9cff]" />
            <span>{t('హార్డ్‌న్డ్ సెక్యూరిటీ & ప్రైవసీ', 'Privacy & Isolation')}</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-medium tracking-tight reflect-heading">
            {t('మీ డేటా మరియు ట్రేడింగ్ పూర్తిగా సురక్షితం', 'Hardened security, built into every layer')}
          </h2>
          <p className="text-xs sm:text-sm text-[#efedfdb3] leading-relaxed">
            {t(
              'ప్రతి యూజర్ డేటా JWT ఆథెంటికేషన్, OTP వెరిఫికేషన్ మరియు PIN వాల్ట్‌తో వేరుగా భద్రపరచబడుతుంది.',
              'Your trading history, capital vault, and reflections remain strictly isolated behind JWT sessions, OTP verification, and automated risk guards.'
            )}
          </p>
        </div>
      </div>

      {/* Borderless 1px Crosshair Hairline Grid (No Boxed Cards) */}
      <div className="relative max-w-5xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {SECURITY_PILLARS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className={`p-5 sm:p-6 space-y-2.5 ${
                  idx < 3 ? 'lg:border-r lg:border-white/[0.06]' : ''
                } ${idx < 2 ? 'sm:border-b lg:border-b-0 sm:border-white/[0.06]' : ''} ${
                  idx % 2 === 0 ? 'sm:border-r sm:border-white/[0.06]' : ''
                } border-b sm:border-b-0 border-white/[0.06] last:border-b-0`}
              >
                <Icon className="w-5 h-5 text-[#f4f0ff]/85 stroke-[1.5]" />
                <h3 className="text-xs font-semibold text-[#f4f0ff] pt-1">{item.title}</h3>
                <p className="text-[11px] text-[#efedfd99] leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
