import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  Bot,
  User as UserIcon,
  Maximize2,
  Globe,
  TrendingUp,
  Landmark,
  Layers,
  Mic,
  Download,
  Compass,
  FileSpreadsheet,
  PauseCircle,
  PlayCircle,
  Search,
  BrainCircuit,
  Crown
} from 'lucide-react';
import { api } from '../../services/api';
import { useTrading } from '../../context/TradingContext';
import { UpgradeToProModal } from '../modals/UpgradeToProModal';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  warnings?: { level: string; code: string; message: string }[];
  follow_up_suggestions?: string[];
}

interface AiChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenVoice?: () => void;
  onOpenTour?: () => void;
}

type CopilotMode = 'all' | 'market' | 'wealth';

export const AiChatModal: React.FC<AiChatModalProps> = ({ isOpen, onClose, onOpenVoice, onOpenTour }) => {
  const { portfolio, refreshPortfolio, refreshAutoPilot, setActiveTab } = useTrading();
  const [mode, setMode] = useState<CopilotMode>('all');
  const [isTelugu, setIsTelugu] = useState(false);
  const [isProModalOpen, setIsProModalOpen] = useState(false);
  const [proFeatureTrigger, setProFeatureTrigger] = useState<string | undefined>(undefined);

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Hello! I am your **AutoPilot Quantitative Market Copilot & Financial AI**.

I manage **real-time algorithmic trading** (1:2 Risk-Reward, stop-loss guards, auto-execution) and **wealth planning** (SIP, risk models, portfolio stress testing).

How may I assist your trading decisions today?
- 📊 **What are the Bullish vs. Bearish odds for our active holdings?**
- 💰 **What is our stock-by-stock P&L breakdown?**
- 💡 **How will the strategy scale with ₹50,000 capital?**
- 🎯 **How was the initial drawdown recovered into net profit?**`,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
      follow_up_suggestions: [
        "📊 3 Stocks Bullish/Bearish Odds %",
        "💰 Stock-by-Stock P&L Breakdown",
        "💡 Scale to ₹50k Capital Plan",
        "⭐ Pro: Live Prediction Signals"
      ]
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeWarnings, setActiveWarnings] = useState<{ level: string; code: string; message: string }[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom of chat
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen]);

  // Keyboard shortcut: Escape to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleChipClick = (chipText: string) => {
    // Only match explicit VIP Pro chips like "⭐ Pro: Live Prediction Signals", NEVER ordinary words like "Profits"
    const isProChip = chipText.includes('⭐') || /\bPro:\b/i.test(chipText);
    const isDemoMode = portfolio?.is_paper_trading !== false || localStorage.getItem('autopilot_pro_user') === 'true';

    if (isProChip) {
      if (isDemoMode) {
        // In Demo / Paper Trading mode, all VIP Pro capabilities are 100% free and unlocked!
        let queryToSend = chipText.replace(/⭐\s*Pro:\s*/i, '').trim();
        if (queryToSend.includes("లైవ్ ప్రిడిక్షన్") || queryToSend.includes("Live Prediction") || queryToSend.includes("Live Trading Signals")) {
          queryToSend = isTelugu 
            ? "లైవ్ ప్రిడిక్షన్ సిగ్నల్స్ మరియు ప్రతి స్టాక్ బుల్లిష్ / బేరిష్ ప్రాబబిలిటీ % ఎంత? (Live Trading Signals & Probability %)"
            : "What are the Live Trading Signals and Bullish vs Bearish probability % for our universe?";
        }
        sendMessage(queryToSend);
        return;
      }
      setProFeatureTrigger(chipText);
      setIsProModalOpen(true);
      return;
    }

    sendMessage(chipText);
  };

  const sendMessage = async (textToSend?: string) => {
    const text = textToSend || inputText;
    if (!text.trim() || isLoading) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text.trim(),
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInputText('');
    setIsLoading(true);

    try {
      const chatHistory = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content
      }));

      const res = await api.chatWithAi(chatHistory, isTelugu ? 'te' : 'en');

      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
        warnings: res.warnings,
        follow_up_suggestions: res.follow_up_suggestions || []
      };

      setMessages((prev) => [...prev, aiMsg]);
      if (res.warnings && res.warnings.length > 0) {
        setActiveWarnings(res.warnings);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-err-${Date.now()}`,
          role: 'assistant',
          content: `⚠️ క్షమించండి, AI సర్వర్ నుండి స్పందన పొందడంలో సమస్య వచ్చింది: ${err.message || 'Unknown error'}. దయచేసి మళ్లీ ప్రయత్నించండి.`,
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefreshUpdates = async () => {
    setIsLoading(true);
    await Promise.allSettled([refreshPortfolio(), refreshAutoPilot()]);
    await sendMessage("ఈరోజు జరిగిన తాజా మార్కెట్ అప్‌డేట్స్, పోర్ట్‌ఫోలియో స్థితి మరియు ఎర్రర్లు ఏమైనా ఉంటే చెప్పు (Refresh updates)");
  };

  const handleOpenFullScreen = () => {
    setActiveTab('ai-adviser');
    onClose();
  };

  const handleToggleLanguage = () => {
    const next = !isTelugu;
    setIsTelugu(next);
    sendMessage(next ? "ఇకపై సమాధానాలు తెలుగులో ఇవ్వండి (Respond in Telugu)" : "Respond in English from now on");
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass max-w-2xl w-full h-[90vh] max-h-[780px] flex flex-col relative border border-white/20 shadow-2xl overflow-hidden rounded-2xl"
      >
        {/* Chat Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between gap-3 bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-violet-600 via-indigo-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-500/25">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">
                  AutoPilot Unified AI Copilot
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-violet-500/20 text-violet-300 border border-violet-500/30">
                  Market & Wealth AI
                </span>
              </div>
              <p className="text-[11px] text-muted-labels flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Live NSE Feed · Quant Execution · Deterministic Financial Planner</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Upgrade to Pro VIP Button */}
            <button
              onClick={() => {
                setProFeatureTrigger(undefined);
                setIsProModalOpen(true);
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-amber-200 bg-gradient-to-r from-amber-500/20 to-yellow-500/20 hover:from-amber-500/30 hover:to-yellow-500/30 border border-amber-500/40 shadow-sm shadow-amber-500/20 transition-all cursor-pointer"
              title="Upgrade to Pro VIP (₹499/mo)"
            >
              <Crown className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              <span className="hidden sm:inline">Pro VIP</span>
            </button>

            {/* Voice Mode Button */}
            {onOpenVoice && (
              <button
                onClick={() => {
                  onClose();
                  onOpenVoice();
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-pink-300 bg-pink-950/40 hover:bg-pink-900/50 border border-pink-500/30 transition-all cursor-pointer"
                title="Open Voice Mode (Hey Darling)"
              >
                <Mic className="w-3.5 h-3.5 text-pink-400 animate-pulse" />
                <span className="hidden sm:inline">వాయిస్ మోడ్</span>
              </button>
            )}

            {/* Language Switcher */}
            <button
              onClick={handleToggleLanguage}
              disabled={isLoading}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                isTelugu
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'bg-white/5 text-slate-300 border-white/10 hover:border-white/20'
              }`}
              title="Toggle Telugu / English language"
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isTelugu ? 'తెలుగు' : 'English'}</span>
            </button>

            {/* Expand to Full View Button */}
            <button
              onClick={handleOpenFullScreen}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-violet-300 bg-violet-950/40 hover:bg-violet-900/50 border border-violet-500/30 transition-all cursor-pointer"
              title="Open full-screen AI Adviser view"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ఫుల్ స్క్రీన్</span>
            </button>

            {/* Instant Refresh Button */}
            <button
              onClick={handleRefreshUpdates}
              disabled={isLoading}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-semibold text-cyan-300 bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-500/30 transition-all cursor-pointer disabled:opacity-50"
              title="Refresh and ask AI for latest updates"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Highlighted Warning / Error Banner (if any) */}
        {activeWarnings.length > 0 && (
          <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/25 flex items-center justify-between text-xs text-amber-300 gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
              <span>
                <strong>System Notice:</strong> {activeWarnings[0].message}
              </span>
            </div>
            <button
              onClick={() => setActiveWarnings([])}
              className="text-[11px] text-amber-400/80 hover:text-amber-200 underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs sm:text-sm">
          {messages.map((m) => {
            const isAi = m.role === 'assistant';
            return (
              <div
                key={m.id}
                className={`flex gap-3 ${isAi ? 'items-start' : 'items-start flex-row-reverse'}`}
              >
                <div
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center flex-shrink-0 text-white shadow-md ${
                    isAi
                      ? 'bg-gradient-to-tr from-violet-600 to-indigo-600'
                      : 'bg-blue-600'
                  }`}
                >
                  {isAi ? <Bot className="w-4 h-4" /> : <UserIcon className="w-4 h-4" />}
                </div>

                <div className={`max-w-[85%] space-y-1.5 ${isAi ? 'text-left' : 'text-right'}`}>
                  <div
                    className={`p-3.5 sm:p-4 rounded-2xl leading-relaxed whitespace-pre-wrap break-words ${
                      isAi
                        ? 'bg-slate-900/90 text-slate-100 border border-white/10 shadow-lg'
                        : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md'
                    }`}
                  >
                    {m.content}

                    {/* Interactive Action Shortcuts under AI Messages */}
                    {isAi && (m.content.includes('daily-ledger/download') || m.content.includes('ఎక్సెల్ డేటా')) && (
                      <div className="pt-3 mt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => api.downloadDailyLedgerCsv()}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-md transition-all cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>📥 Download Excel Sheet (.csv)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('reports');
                            onClose();
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-white/10 transition-colors cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-400" />
                          <span>View Reports Table</span>
                        </button>
                      </div>
                    )}

                    {isAi && (m.content.includes('గైడెడ్ టూర్') || m.content.includes('Platform Tour') || m.content.includes('ఫీచర్లు')) && onOpenTour && (
                      <div className="pt-2 mt-2 border-t border-white/10 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenTour();
                          }}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-amber-200 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 shadow-md transition-all cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5 text-amber-400" />
                          <span>🎓 Start Interactive Tour (టూర్ ప్రారంభించు)</span>
                        </button>
                      </div>
                    )}

                    {/* Interactive AutoPilot Control Toolbar under AI Messages */}
                    {isAi && (
                      m.content.includes('నియంత్రణ') ||
                      m.content.includes('User Control') ||
                      m.content.includes('AutoPilot PAUSED') ||
                      m.content.includes('AutoPilot RESUMED') ||
                      m.content.includes('స్కాన్ ఫలితాలు') ||
                      m.content.includes('Live Market Scan') ||
                      m.content.includes('పూర్తి పారదర్శకత') ||
                      m.content.includes('AutoPilot Live Quant') ||
                      m.content.includes('AutoPilot లైవ్ క్వాంట్')
                    ) && (
                      <div className="pt-3 mt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => sendMessage(isTelugu ? "AutoPilot trading pause cheyu" : "pause autopilot")}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-amber-200 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 shadow-md transition-all cursor-pointer"
                          title="Pause autonomous trading"
                        >
                          <PauseCircle className="w-3.5 h-3.5 text-amber-400" />
                          <span>⏸️ Pause AutoPilot</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => sendMessage(isTelugu ? "AutoPilot start cheyu" : "resume autopilot")}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-200 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 shadow-md transition-all cursor-pointer"
                          title="Resume autonomous trading"
                        >
                          <PlayCircle className="w-3.5 h-3.5 text-emerald-400" />
                          <span>▶️ Resume AutoPilot</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => sendMessage(isTelugu ? "మొత్తం 38 స్టాక్స్‌ను ఇప్పుడే స్కాన్ చేయి" : "scan 38 stocks now")}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-cyan-200 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/30 shadow-md transition-all cursor-pointer"
                          title="Scan all 38 liquid stocks"
                        >
                          <Search className="w-3.5 h-3.5 text-cyan-400" />
                          <span>🔄 Scan 38 Stocks</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => sendMessage(isTelugu ? "AI ప్రస్తుతం ఏం చేస్తోంది, నియంత్రణ వివరాలు చెప్పు" : "what is ai doing and show control")}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-violet-300 hover:text-white bg-violet-900/40 hover:bg-violet-800/50 border border-violet-500/30 transition-colors cursor-pointer"
                          title="View live AI thoughts and control details"
                        >
                          <BrainCircuit className="w-3.5 h-3.5 text-violet-400" />
                          <span>🧠 Live AI Brain</span>
                        </button>
                      </div>
                    )}

                    {/* Dynamic Context-Aware Follow-up Chips under AI message */}
                    {isAi && m.follow_up_suggestions && m.follow_up_suggestions.length > 0 && (
                      <div className="pt-3 mt-3 border-t border-white/10 space-y-1.5">
                        <span className="text-[10px] text-amber-300/80 font-bold uppercase tracking-wider block">
                          ⚡ సూచించిన తదుపరి ఆప్షన్లు (Suggestions):
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {m.follow_up_suggestions.map((chip, idx) => {
                            const isPro = chip.includes('⭐') || /\bPro:\b/i.test(chip);
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => handleChipClick(chip)}
                                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shadow-sm ${
                                  isPro
                                    ? 'bg-gradient-to-r from-amber-500/25 to-yellow-500/25 text-amber-300 border border-amber-500/40 hover:from-amber-500/40 hover:to-yellow-500/40 shadow-amber-500/10'
                                    : 'bg-white/5 hover:bg-white/10 text-cyan-300 border border-cyan-500/30 hover:border-cyan-500/60'
                                }`}
                              >
                                {chip}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] text-muted-labels block px-1">
                    {m.timestamp}
                  </span>
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-violet-600/30 border border-violet-500/30 flex items-center justify-center text-violet-300">
                <Sparkles className="w-3.5 h-3.5 animate-spin" />
              </div>
              <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 text-slate-300 text-xs flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                <span>AI లైవ్ డేటా మరియు పోర్ట్‌ఫోలియోను విశ్లేషిస్తోంది...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="p-3 sm:p-4 border-t border-white/10 bg-slate-900/90 flex items-center gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder={
              isTelugu
                ? "మార్కెట్ ట్రేడింగ్ లేదా వెల్త్ ప్లానింగ్ గురించి అడగండి (ఉదా: ఈరోజు సమ్మరీ, SIP, స్ట్రెస్ టెస్ట్)..."
                : "Ask about live trades, 1:2 RR, SIP calculations, or stress tests..."
            }
            disabled={isLoading}
            className="flex-1 bg-white/5 border border-white/15 focus:border-cyan-500 focus:outline-none rounded-xl px-4 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 transition-all"
          />
          {onOpenVoice && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenVoice();
              }}
              className="p-2.5 sm:px-3 sm:py-2.5 rounded-xl bg-pink-500/20 hover:bg-pink-500/30 border border-pink-500/40 text-pink-300 transition-all cursor-pointer"
              title="Switch to Voice Mode (Hey Darling)"
            >
              <Mic className="w-4 h-4 animate-pulse" />
            </button>
          )}
          <button
            onClick={() => sendMessage()}
            disabled={!inputText.trim() || isLoading}
            className="p-2.5 sm:px-4 sm:py-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold text-xs sm:text-sm shadow-lg shadow-blue-500/20 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </div>

      {/* Upgrade to Pro VIP Modal */}
      <UpgradeToProModal
        isOpen={isProModalOpen}
        onClose={() => setIsProModalOpen(false)}
        featureName={proFeatureTrigger}
      />
    </div>
  );
};
