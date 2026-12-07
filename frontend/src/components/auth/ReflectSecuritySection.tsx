import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Lock, KeyRound, EyeOff } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const CIPHER_TOKENS = [
  '8dKa824HDs', '1fKa12jfj', 'AES256GCM', 'B2gsa33Xcf', 'FiM5dhX4v7', 'JWT_HS256',
  'WlpBkdf2sd', 'RBaJ62Ntu2', 'OTP_6DIGIT', '7a9fE31cQp', 'VAULT_PIN', '9xKmL40zRt',
  'TLS1_3_ENC', '4vPq88nWyZ', 'ZERO_LEAK', 'NEON_SSL_1', 'c7H2mK9pLx', 'PER_USER_ID',
];

/**
 * 1:1 Reflect.app-inspired Privacy & Security section:
 * - Dense 20-row monospace cipher matrix on #030014 where a circular water-wave ring
 *   expands radially from behind the padlock, illuminating characters in electric
 *   blue-lavender (#7c6cff / #9cb2ff) along the wave crest before fading back to #1a1535.
 * - 2-part interactive SVG padlock: U-shaped violet shackle seats +22px into the
 *   80x80 circular 8-node constellation medallion on hover.
 */
export const ReflectSecuritySection: React.FC = () => {
  const { t } = useLanguage();
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [badgeDecoded, setBadgeDecoded] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const section = sectionRef.current;
    if (!canvas || !section) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    let width = 0;
    let height = 0;

    // Pre-generate dense monospace cipher grid cells (lighter on mobile)
    const ROWS = isMobile ? 14 : 18;
    const COLS = isMobile ? 4 : 7;
    const grid = Array.from({ length: ROWS }, (_, r) =>
      Array.from({ length: COLS }, (__, c) => {
        const tok = CIPHER_TOKENS[(r * 5 + c * 3) % CIPHER_TOKENS.length];
        return `${tok} .. `;
      })
    );

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width || 1100;
      height = rect.height || 520;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let isVisible = true;
    let waveRadius = 20;
    let tickCount = 0;
    let rafId = 0;
    let lastDraw = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height / 2 - 18;
      const maxRadius = Math.hypot(cx, cy) + 80;

      if (!prefersReduced) {
        waveRadius += 5.5;
        if (waveRadius > maxRadius) {
          waveRadius = 16;
        }
        tickCount += 1;
        if (tickCount % 4 === 0) {
          const rr = Math.floor(Math.random() * ROWS);
          const cc = Math.floor(Math.random() * COLS);
          const tok = CIPHER_TOKENS[Math.floor(Math.random() * CIPHER_TOKENS.length)];
          grid[rr][cc] = `${tok} .. `;
        }
      }

      ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const rowStep = height / ROWS;
      const colStep = width / COLS;
      const bandWidth = 95;

      for (let r = 0; r < ROWS; r++) {
        const y = (r + 0.5) * rowStep;
        for (let c = 0; c < COLS; c++) {
          const x = (c + 0.5) * colStep;
          const dist = Math.hypot(x - cx, y - cy);
          const delta = Math.abs(dist - waveRadius);
          const waveIntensity = prefersReduced
            ? Math.max(0, 1 - dist / 220) * 0.65
            : Math.max(0, 1 - delta / bandWidth);
          const coreGlow = Math.max(0, 1 - dist / 150) * 0.35;
          const glow = Math.min(1, waveIntensity + coreGlow);

          ctx.fillStyle =
            glow > 0.08
              ? `rgba(156, 178, 255, ${(0.16 + glow * 0.82).toFixed(2)})`
              : 'rgba(138, 122, 224, 0.14)';

          ctx.fillText(grid[r][c], x, y);
        }
      }
    };

    const tick = (now: number) => {
      if (!isVisible || document.hidden || prefersReduced) {
        rafId = 0;
        return;
      }
      if (now - lastDraw >= 40) {
        lastDraw = now;
        draw();
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!prefersReduced && isVisible && !document.hidden && !rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const vis = Boolean(entries[0]?.isIntersecting);
          isVisible = vis;
          if (vis) {
            setBadgeDecoded(true);
            startLoop();
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(section);
    } else {
      setBadgeDecoded(true);
    }

    const onVisibility = () => {
      if (!document.hidden && isVisible) startLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    draw();
    startLoop();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      observer?.disconnect();
    };
  }, []);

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
    <section ref={sectionRef} className="relative py-10 sm:py-16 space-y-10 sm:space-y-12 overflow-hidden">
      {/* Radial Cipher Matrix + Expanding Water-Wave Illumination Canvas */}
      <div className="relative flex flex-col items-center text-center">
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[640px] sm:w-[1440px] h-[395px] sm:h-[520px] -z-0"
          style={{
            maskImage: 'radial-gradient(50% 50% at 50% 50%, #fff 58%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(50% 50% at 50% 50%, #fff 58%, transparent 100%)',
          }}
        >
          <canvas ref={canvasRef} className="w-full h-full block" aria-hidden="true" />
        </div>

        {/* 2-Part Interactive Reflect Padlock (.encryption-logo): Shackle seats +22px on hover */}
        <div className="relative z-10 group w-[80px] mx-auto mb-10 cursor-pointer select-none">
          {/* U-shaped metallic violet shackle */}
          <svg
            viewBox="0 0 52 44"
            className="w-[52px] h-[44px] mx-auto -mb-[22px] transition-transform duration-[450ms] ease-[cubic-bezier(0.6,0.6,0,1)] group-hover:translate-y-[22px]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="shackleGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#e5d4ff" />
                <stop offset="50%" stopColor="#9382ff" />
                <stop offset="100%" stopColor="#4c38a8" />
              </linearGradient>
            </defs>
            <path
              d="M11 44 V22 C11 11.5 17.5 5 26 5 C34.5 5 41 11.5 41 22 V44"
              fill="none"
              stroke="url(#shackleGrad)"
              strokeWidth="8"
              strokeLinecap="round"
            />
          </svg>

          {/* 80x80 Circular Purple-Violet Medallion Body with 8-Node Constellation & Keyhole */}
          <svg
            viewBox="0 0 80 80"
            className="relative z-[1] w-[80px] h-[80px] drop-shadow-[0_0_32px_rgba(147,130,255,0.55)]"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="medallionGrad" cx="50%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#b89cff" />
                <stop offset="45%" stopColor="#6c4fe0" />
                <stop offset="100%" stopColor="#261459" />
              </radialGradient>
            </defs>
            <circle cx="40" cy="40" r="38" fill="url(#medallionGrad)" stroke="rgba(229,212,255,0.45)" strokeWidth="1.2" />
            <circle cx="40" cy="40" r="24" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
            {/* 8-node constellation ring */}
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const nx = 40 + Math.cos(rad) * 24;
              const ny = 40 + Math.sin(rad) * 24;
              return <circle key={deg} cx={nx} cy={ny} r="2.1" fill="#f4f0ff" opacity="0.88" />;
            })}
            {/* Dark #030014 keyhole cutout */}
            <circle cx="40" cy="36" r="5" fill="#030014" />
            <path d="M37.5 39 L42.5 39 L44 50 L36 50 Z" fill="#030014" />
          </svg>
        </div>

        {/* Reflect-style Badge + Heading + Description */}
        <div className="relative z-10 space-y-3 max-w-xl mx-auto px-4">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#030014]/60 backdrop-blur-md border border-[#ba9cff]/25 shadow-[inset_0_-7px_11px_rgba(164,143,255,0.12)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#ba9cff]" />
            <span className="text-xs font-medium bg-gradient-to-r from-[#e59cff] via-[#ba9cff] to-[#9cb2ff] bg-clip-text text-transparent">
              {badgeDecoded ? t('హార్డ్‌న్డ్ సెక్యూరిటీ & ప్రైవసీ', 'Privacy & Isolation') : 'xQE0 · KyoA'}
            </span>
          </div>

          <h2 className="text-3xl sm:text-5xl font-medium tracking-tight reflect-heading">
            {t('మీ డేటా మరియు ట్రేడింగ్ పూర్తిగా సురక్షితం', 'Hardened security, built into every layer')}
          </h2>

          <p className="text-xs sm:text-sm text-[#efedfdb3] leading-relaxed max-w-[460px] mx-auto">
            {t(
              'ప్రతి యూజర్ డేటా JWT ఆథెంటికేషన్, OTP వెరిఫికేషన్ మరియు PIN వాల్ట్‌తో వేరుగా భద్రపరచబడుతుంది.',
              'Your trading history, capital vault, and reflections remain strictly isolated behind JWT sessions, OTP verification, and automated risk guards.'
            )}
          </p>
        </div>
      </div>

      {/* Complete 1px Crosshair Hairline Grid (Vertical + Horizontal Dividers + '+' Markers) */}
      <div className="relative z-10 max-w-5xl mx-auto border-y border-white/[0.06]">
        <span className="hidden lg:block pointer-events-none absolute left-1/4 -top-2.5 -translate-x-1/2 text-[11px] font-mono text-[#ba9cff]/40">+</span>
        <span className="hidden lg:block pointer-events-none absolute left-1/2 -top-2.5 -translate-x-1/2 text-[11px] font-mono text-[#ba9cff]/40">+</span>
        <span className="hidden lg:block pointer-events-none absolute left-3/4 -top-2.5 -translate-x-1/2 text-[11px] font-mono text-[#ba9cff]/40">+</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {SECURITY_PILLARS.map((item, idx) => {
            const Icon = item.icon;
            const mobileBottom = idx < 3 ? 'border-b border-white/[0.06]' : '';
            const smBorder = `${idx % 2 === 0 ? 'sm:border-r sm:border-white/[0.06]' : ''} ${idx < 2 ? 'sm:border-b sm:border-white/[0.06]' : 'sm:border-b-0'}`;
            const lgBorder = `${idx < 3 ? 'lg:border-r lg:border-white/[0.06]' : 'lg:border-r-0'} lg:border-b-0`;
            return (
              <div
                key={item.title}
                className={`p-5 sm:p-6 space-y-2.5 ${mobileBottom} ${smBorder} ${lgBorder}`}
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
