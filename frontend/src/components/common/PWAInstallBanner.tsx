import React, { useEffect, useState } from 'react';
import { Download, Smartphone, X, Sparkles } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const PWAInstallBanner: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('autopilot_pwa_dismissed') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    setIsStandalone(standalone);
    if (standalone) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (isStandalone || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem('autopilot_pwa_dismissed', '1');
    } catch {
      // ignore
    }
  };

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
        setDismissed(true);
      }
      return;
    }
    setShowHint((prev) => !prev);
  };

  return (
    <div className="fixed bottom-16 md:bottom-5 left-3 right-3 md:left-6 md:right-auto md:max-w-sm z-40 p-3.5 rounded-2xl bg-gradient-to-r from-slate-900/95 via-indigo-950/95 to-slate-900/95 backdrop-blur-xl border border-cyan-400/40 shadow-2xl shadow-cyan-500/15 animate-fade-in">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/vorash-icon.jpg"
            alt="VORASH"
            className="w-9 h-9 rounded-xl object-cover border border-cyan-400/30 shadow-md shrink-0"
          />
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white flex items-center gap-1.5 truncate">
              <span>Install VORASH</span>
              <Sparkles className="w-3 h-3 text-cyan-400 shrink-0" />
            </div>
            <div className="text-[11px] text-cyan-200/80 truncate">
              Trading Platform • Instant Home Screen Launch
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => void handleInstall()}
            className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-slate-950 flex items-center gap-1 shadow-md cursor-pointer"
          >
            <Download className="w-3 h-3" />
            Install
          </button>
          <button
            onClick={handleDismiss}
            aria-label="Dismiss install banner"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {showHint && !deferredPrompt && (
        <div className="mt-2.5 pt-2 border-t border-white/10 text-[11px] text-slate-300 flex items-center gap-2">
          <Smartphone className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>
            Chrome: tap <b>⋮ Menu → Install App</b> | iPhone Safari: tap <b>Share → Add to Home Screen</b>
          </span>
        </div>
      )}
    </div>
  );
};
