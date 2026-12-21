import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Globe,
  Sparkles,
  Square,
  Moon,
  MessageSquare,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { VoiceState, VoiceConfig } from '../../types/voice';
import { VoiceEngine } from '../../services/voiceEngine';
import { VoiceVisualizerOrb } from './VoiceVisualizerOrb';
import { api } from '../../services/api';
import { useTrading } from '../../context/TradingContext';

interface VoiceConversationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenTextChat?: () => void;
}

export const VoiceConversationModal: React.FC<VoiceConversationModalProps> = ({
  isOpen,
  onClose,
  onOpenTextChat,
}) => {
  const { setActiveTab, toggleKillSwitch, refreshScanner, refreshPortfolio } = useTrading();
  const [voiceState, setVoiceState] = useState<VoiceState>('IDLE');
  const [userTranscript, setUserTranscript] = useState<string>('');
  const [aiResponse, setAiResponse] = useState<string>(
    'Hello! I am your AutoPilot Voice Assistant. Say commands like "Open Options", "Start AutoPilot", "Pause AutoPilot", "Check Profit", or ask me anything!'
  );
  const [wakeWordEnabled, setWakeWordEnabled] = useState<boolean>(false);
  const [language, setLanguage] = useState<'te-IN' | 'en-IN'>('en-IN');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isOrbMode, setIsOrbMode] = useState<boolean>(true);

  const voiceEngineRef = useRef<VoiceEngine | null>(null);

  // Initialize Voice Engine
  useEffect(() => {
    if (!isOpen) {
      if (voiceEngineRef.current) {
        voiceEngineRef.current.stopListening();
        voiceEngineRef.current.stopSpeaking();
      }
      return;
    }

    const engine = new VoiceEngine(
      {
        onStateChange: (state) => {
          setVoiceState(state);
          if (state === 'LISTENING') {
            setErrorMessage(null);
          }
        },
        onTranscriptUpdate: (text, isFinal) => {
          setUserTranscript(text);
        },
        onWakeWordDetected: () => {
          setUserTranscript('Hey Darling! 👋');
        },
        onCompleteUtterance: async (fullText) => {
          await handleProcessVoiceQuery(fullText);
        },
        onError: (err) => {
          if (String(err).toLowerCase().includes('not-allowed')) {
            setErrorMessage('Mic blocked: Allow Microphone in browser URL bar (🔒), then tap Orb.');
          } else {
            setErrorMessage(err);
          }
        },
      },
      {
        wakeWordEnabled,
        language,
        silenceDelayMs: 1800,
        pitch: 1.15,
        rate: 1.05,
      }
    );

    voiceEngineRef.current = engine;

    // Start in standby wake mode or active listening
    if (wakeWordEnabled) {
      engine.startListening(true);
    } else {
      engine.startListening(false);
    }

    return () => {
      engine.stopListening();
      engine.stopSpeaking();
    };
  }, [isOpen, wakeWordEnabled, language]);

  // Execute hands-free Voice Action Commands or fall back to Groq AI Copilot
  const handleProcessVoiceQuery = async (queryText: string) => {
    if (!queryText.trim()) return;
    const q = queryText.toLowerCase();

    const speakAndClose = (msg: string) => {
      setAiResponse(msg);
      if (voiceEngineRef.current && !isMuted) {
        voiceEngineRef.current.speak(msg);
      } else {
        setVoiceState('IDLE');
      }
    };

    try {
      setVoiceState('THINKING');

      // 1. Navigation Voice Commands (Orb stays active in background across tabs!)
      if (q.includes('open options') || q.includes('options desk') || q.includes('ఆప్షన్స్')) {
        setActiveTab('options');
        speakAndClose('Opening Options Trading Desk.');
        return;
      }
      if (q.includes('open main') || q.includes('main desk') || q.includes('dashboard') || q.includes('మెయిన్ డెస్క్')) {
        setActiveTab('dashboard');
        speakAndClose('Opening Main Equity Desk.');
        return;
      }
      if (q.includes('open settings') || q.includes('profile') || q.includes('సెట్టింగ్స్')) {
        setActiveTab('settings');
        speakAndClose('Opening Profile and Settings.');
        return;
      }

      // 2. Trading Control Voice Commands
      if (q.includes('pause autopilot') || q.includes('stop autopilot') || q.includes('stop trading') || q.includes('ఆపు')) {
        await toggleKillSwitch(true);
        const opt = await api.getOptionsPortfolio().catch(() => null);
        if (opt?.is_autopilot_enabled) {
          await api.toggleOptionsAutopilot().catch(() => null);
        }
        await refreshPortfolio();
        speakAndClose('AutoPilot trading is now paused safely.');
        return;
      }
      if (q.includes('start autopilot') || q.includes('resume autopilot') || q.includes('start trading') || q.includes('స్టార్ట్')) {
        await toggleKillSwitch(false);
        const opt = await api.getOptionsPortfolio().catch(() => null);
        if (opt && !opt.is_autopilot_enabled) {
          await api.toggleOptionsAutopilot().catch(() => null);
        }
        await refreshPortfolio();
        speakAndClose('AutoPilot trading is now active and scanning.');
        return;
      }
      if (q.includes('scan market') || q.includes('scan stocks') || q.includes('స్కాన్')) {
        await refreshScanner();
        speakAndClose('Live NSE market scan completed.');
        return;
      }
      if (q.includes('exit position') || q.includes('square off') || q.includes('ఎగ్జిట్')) {
        const opt = await api.getOptionsPortfolio().catch(() => null);
        const openPos = opt?.open_positions?.[0];
        if (!openPos) {
          speakAndClose('You have no open option positions right now.');
          return;
        }
        await api.squareOffOption(openPos.id);
        await refreshPortfolio();
        speakAndClose(`Exited ${openPos.symbol} successfully.`);
        return;
      }
      if (q.includes('profit') || q.includes('loss') || q.includes('balance') || q.includes('status') || q.includes('లాభం') || q.includes('నష్టం')) {
        const opt = await api.getOptionsPortfolio().catch(() => null);
        if (opt) {
          const cash = Math.round(opt.cash_balance || 0);
          const openCount = opt.open_positions?.length || 0;
          const realized = Math.round(opt.realized_pnl || 0);
          speakAndClose(
            `Options Desk cash is ${cash} rupees. Open positions: ${openCount}. Total realized P and L is ${realized >= 0 ? 'plus' : 'minus'} ${Math.abs(realized)} rupees.`
          );
          return;
        }
      }

      // 3. General Conversation via Groq AI Copilot
      const res = await api.chatWithAi([{ role: 'user', content: queryText }]);
      const cleanReply = res.reply || 'Sorry, I did not catch that.';
      speakAndClose(cleanReply);
    } catch (err: any) {
      speakAndClose('Sorry, there was a network issue. Please try again.');
    }
  };

  const handleToggleListening = async () => {
    if (!voiceEngineRef.current) return;

    if (errorMessage && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        setErrorMessage(null);
      } catch {
        setErrorMessage('Mic blocked: Click 🔒 in your browser address bar → Allow Microphone.');
        return;
      }
    }

    if (voiceState === 'SPEAKING') {
      voiceEngineRef.current.stopSpeaking();
      voiceEngineRef.current.startListening(false);
    } else if (voiceState === 'LISTENING' || voiceState === 'STANDBY_WAKE') {
      voiceEngineRef.current.stopListening();
    } else {
      voiceEngineRef.current.startListening(false);
    }
  };

  const handleToggleWakeWord = () => {
    const next = !wakeWordEnabled;
    setWakeWordEnabled(next);
    if (voiceEngineRef.current) {
      voiceEngineRef.current.updateConfig({ wakeWordEnabled: next });
      voiceEngineRef.current.startListening(next);
    }
  };

  const handleToggleLanguage = () => {
    const nextLang = language === 'te-IN' ? 'en-IN' : 'te-IN';
    setLanguage(nextLang);
    if (voiceEngineRef.current) {
      voiceEngineRef.current.updateConfig({ language: nextLang });
    }
  };

  const handleStopSpeaking = () => {
    if (voiceEngineRef.current) {
      voiceEngineRef.current.stopSpeaking();
      setVoiceState('IDLE');
    }
  };

  if (!isOpen) return null;

  // Floating Gemini/ChatGPT-style Voice Ball (non-blocking background listener!)
  if (isOrbMode) {
    const orbColor =
      voiceState === 'LISTENING'
        ? 'from-cyan-400 via-blue-500 to-indigo-600 shadow-cyan-500/50 ring-2 ring-cyan-300/70'
        : voiceState === 'SPEAKING'
        ? 'from-pink-500 via-purple-500 to-indigo-600 shadow-pink-500/50 ring-2 ring-pink-300/70'
        : voiceState === 'THINKING'
        ? 'from-violet-500 via-indigo-500 to-cyan-500 shadow-violet-500/50 animate-pulse'
        : 'from-slate-700 via-indigo-800 to-slate-900 shadow-indigo-500/30 border border-white/20';

    const statusCaption = errorMessage
      ? errorMessage
      : voiceState === 'LISTENING'
      ? userTranscript || 'Listening... Speak a command'
      : voiceState === 'THINKING'
      ? 'Executing command...'
      : voiceState === 'SPEAKING'
      ? aiResponse
      : 'Tap Orb to Speak';

    return (
      <div className="fixed bottom-20 md:bottom-6 right-16 md:right-20 z-50 flex flex-col items-end gap-2 pointer-events-none">
        {/* Compact live status/transcript bubble */}
        <div className="pointer-events-auto max-w-[260px] px-3 py-2 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-white/15 shadow-2xl text-[11px] text-slate-200 flex items-start gap-2">
          <span className="flex-1 line-clamp-2 leading-snug">{statusCaption}</span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setIsOrbMode(false)}
              title="Expand Voice Panel"
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
            <button
              onClick={onClose}
              title="Close Voice Mode"
              className="p-1 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Glowing Voice Orb Ball */}
        <button
          onClick={() => void handleToggleListening()}
          title={voiceState === 'LISTENING' ? 'Listening (Tap to pause)' : 'Tap to Speak Command'}
          className={`pointer-events-auto w-14 h-14 rounded-full bg-gradient-to-tr ${orbColor} shadow-2xl flex items-center justify-center text-white transition-all hover:scale-105 active:scale-95 cursor-pointer relative`}
        >
          {(voiceState === 'LISTENING' || voiceState === 'SPEAKING') && (
            <span className="absolute inset-0 rounded-full bg-cyan-400/30 animate-ping" />
          )}
          {voiceState === 'LISTENING' ? (
            <Mic className="w-6 h-6 relative z-10" />
          ) : voiceState === 'SPEAKING' ? (
            <Volume2 className="w-6 h-6 relative z-10" />
          ) : (
            <MicOff className="w-5 h-5 relative z-10 opacity-90" />
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-md animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass max-w-xl w-full flex flex-col relative border border-white/20 shadow-2xl rounded-3xl overflow-hidden bg-gradient-to-b from-slate-900 via-indigo-950/40 to-slate-950"
      >
        {/* Top Header Strip */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between gap-3 bg-slate-900/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-pink-500 via-purple-500 to-indigo-500 flex items-center justify-center shadow-lg shadow-pink-500/30">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
                AutoPilot Voice Mode
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-pink-500/20 text-pink-300 border border-pink-500/30">
                  Female Voice AI
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Natural conversational speech with smart silence turn-taking
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Switch */}
            <button
              onClick={handleToggleLanguage}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                language === 'te-IN'
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'bg-white/5 text-slate-300 border-white/10'
              }`}
              title="Toggle Telugu / English language"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{language === 'te-IN' ? 'తెలుగు' : 'English'}</span>
            </button>

            {/* Minimize to Floating Ball */}
            <button
              onClick={() => setIsOrbMode(true)}
              className="p-1.5 rounded-xl text-cyan-300 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
              title="Minimize to Floating Voice Ball"
            >
              <Minimize2 className="w-4 h-4" />
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Wake Word Banner Pill */}
        <div className="px-5 py-2.5 bg-slate-950/60 border-b border-white/5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <Moon className="w-4 h-4 text-amber-400 animate-pulse" />
            <span className="text-slate-300">
              Wake Word: <strong className="text-amber-300">&ldquo;Hey Darling&rdquo;</strong>
            </span>
          </div>
          <button
            onClick={handleToggleWakeWord}
            className={`px-3 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
              wakeWordEnabled
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-white/5 text-slate-400 border-white/10'
            }`}
          >
            {wakeWordEnabled ? 'Enabled (ON)' : 'Disabled (OFF)'}
          </button>
        </div>

        {/* Error Notice */}
        {errorMessage && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
            {errorMessage}
          </div>
        )}

        {/* Center Animated Voice Orb */}
        <div className="py-2">
          <VoiceVisualizerOrb
            state={voiceState}
            wakeWordEnabled={wakeWordEnabled}
            onOrbClick={handleToggleListening}
          />
        </div>

        {/* Interactive Speech Bubbles Display */}
        <div className="px-5 py-3 space-y-3 max-h-48 overflow-y-auto">
          {/* User Spoken Transcript */}
          {userTranscript && (
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-cyan-400 font-semibold mb-1 flex items-center gap-1">
                <Mic className="w-3 h-3" /> {language === 'te-IN' ? 'మీరు మాట్లాడినది:' : 'You said:'}
              </span>
              <div className="p-3 rounded-2xl rounded-tr-none bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs sm:text-sm shadow-md max-w-[90%] leading-relaxed">
                {userTranscript}
              </div>
            </div>
          )}

          {/* AI Spoken Response */}
          {aiResponse && (
            <div className="flex flex-col items-start">
              <span className="text-[10px] text-pink-400 font-semibold mb-1 flex items-center gap-1">
                <Volume2 className="w-3 h-3" /> AutoPilot Female AI:
              </span>
              <div className="p-3.5 rounded-2xl rounded-tl-none bg-slate-900/90 text-slate-200 border border-white/10 text-xs sm:text-sm shadow-lg max-w-[92%] leading-relaxed max-h-28 overflow-y-auto">
                {aiResponse}
              </div>
            </div>
          )}
        </div>

        {/* Quick Voice Action Chips */}
        <div className="px-5 py-2.5 flex items-center gap-2 overflow-x-auto text-[11px] bg-slate-950/40 scrollbar-none">
          <button
            onClick={() => handleProcessVoiceQuery("Open Options Desk")}
            className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 shrink-0 transition-all cursor-pointer whitespace-nowrap"
          >
            Open Options
          </button>
          <button
            onClick={() => handleProcessVoiceQuery("Check Profit")}
            className="px-2.5 py-1 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/20 shrink-0 transition-all cursor-pointer whitespace-nowrap"
          >
            Check Profit
          </button>
          <button
            onClick={() => handleProcessVoiceQuery("Start AutoPilot")}
            className="px-2.5 py-1 rounded-full bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/20 shrink-0 transition-all cursor-pointer whitespace-nowrap"
          >
            Start AutoPilot
          </button>
          <button
            onClick={() => handleProcessVoiceQuery("Pause AutoPilot")}
            className="px-2.5 py-1 rounded-full bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/20 shrink-0 transition-all cursor-pointer whitespace-nowrap"
          >
            Pause AutoPilot
          </button>
        </div>

        {/* Bottom Conversation Controls Bar */}
        <div className="p-4 sm:p-5 border-t border-white/10 bg-slate-900/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {/* Mute/Unmute audio button */}
            <button
              onClick={() => setIsMuted(!isMuted)}
              className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                isMuted
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                  : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
              }`}
              title={isMuted ? 'Unmute AI Voice' : 'Mute AI Voice'}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            {/* Switch to text chat */}
            {onOpenTextChat && (
              <button
                onClick={() => {
                  onClose();
                  onOpenTextChat();
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 transition-all cursor-pointer"
                title="Switch to Text Chat Modal"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{language === 'te-IN' ? 'టెక్స్ట్ చాట్' : 'Text Chat'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Stop speaking button (if AI is currently speaking) */}
            {voiceState === 'SPEAKING' && (
              <button
                onClick={handleStopSpeaking}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-rose-300 bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/30 transition-all cursor-pointer animate-pulse"
                title="Stop AI speech"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{language === 'te-IN' ? 'ఆపు' : 'Stop'}</span>
              </button>
            )}

            {/* Tap to Speak / Mute Mic */}
            <button
              onClick={handleToggleListening}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-xl transition-all cursor-pointer ${
                voiceState === 'LISTENING'
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-cyan-500/30 ring-2 ring-cyan-400'
                  : 'bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-500 hover:from-violet-500 hover:to-cyan-400 text-white shadow-indigo-500/25'
              }`}
            >
              {voiceState === 'LISTENING' ? (
                <>
                  <MicOff className="w-4 h-4 animate-spin" />
                  <span>{language === 'te-IN' ? 'వినడం ఆపు' : 'Stop Listening'}</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>{language === 'te-IN' ? 'మాట్లాడండి' : 'Speak'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
