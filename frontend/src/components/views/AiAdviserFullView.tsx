import React, { useState, useRef, useEffect } from 'react';
import {
  BrainCircuit,
  Send,
  Sparkles,
  RefreshCw,
  Globe,
  Download,
  FileSpreadsheet,
  PauseCircle,
  PlayCircle,
  Search,
  Mic
} from 'lucide-react';
import { api } from '../../services/api';
import { useTrading } from '../../context/TradingContext';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

const QUICK_ACTIONS = [
  { label: '📊 Today P&L & Trades', prompt: 'Give me a crisp summary of today\'s Options and Main Desk profit/loss and open positions.' },
  { label: '🎯 Best Live Setup', prompt: 'Which NSE option or stock setup looks strongest right now based on live candles?' },
  { label: '⏸️ Pause AutoPilot', prompt: 'Pause AutoPilot trading right now' },
  { label: '▶️ Resume AutoPilot', prompt: 'Resume AutoPilot trading' },
  { label: '🔄 Scan NSE Market', prompt: 'Scan NSE market for top momentum setups right now' },
];

export const AiAdviserFullView: React.FC = () => {
  const { setActiveTab } = useTrading();
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'Hi! I am **AutoPilot AI** (powered by Groq).\n\nAsk me anything — live Options & Main Desk P&L, market setups, risk rules, or any general question just like ChatGPT. You can also use **Voice Mode** to control the app hands-free!',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isTelugu, setIsTelugu] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSend = async (queryText?: string) => {
    const textToSend = queryText || input;
    if (!textToSend.trim() || loading) return;

    const userMsg: Message = {
      role: 'user',
      content: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!queryText) setInput('');
    setLoading(true);

    try {
      const history = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await api.chatWithAi(history);

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ Failed to get AI response: ${err.message || 'Network error'}. Please check if the backend server is running.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto animate-fade-in">
      {/* Header Banner */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-white/10 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <BrainCircuit className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-wide flex items-center gap-2">
              AutoPilot AI Command Center
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Groq Live AI
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Natural ChatGPT-style assistant + live market &amp; voice control
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('open-voice-modal'))}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 hover:from-cyan-500/30 hover:to-indigo-500/30 text-cyan-200 border border-cyan-500/40 cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5 text-cyan-400" />
            <span>Voice Mode</span>
          </button>
          <button
            onClick={() => {
              const next = !isTelugu;
              setIsTelugu(next);
              handleSend(next ? 'తెలుగులో మాట్లాడు' : 'Reply in English');
            }}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
              isTelugu
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : 'bg-slate-800 text-slate-300 border-white/10 hover:border-white/20'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{isTelugu ? 'తెలుగు' : 'EN'}</span>
          </button>
        </div>
      </div>

      {/* Focused Live Quick Actions */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {QUICK_ACTIONS.map((qp, idx) => (
          <button
            key={idx}
            onClick={() => handleSend(qp.prompt)}
            disabled={loading}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-white/10 hover:border-cyan-500/40 text-xs text-slate-200 hover:text-white transition-all cursor-pointer flex items-center gap-1.5"
          >
            <Sparkles className="w-3 h-3 text-cyan-400" />
            <span>{qp.label}</span>
          </button>
        ))}
      </div>

      {/* Chat Transcript Area */}
      <div className="h-[520px] rounded-2xl bg-slate-950/60 border border-white/10 shadow-inner p-4 sm:p-6 overflow-y-auto space-y-4">
        {messages.map((msg, index) => {
          const isUser = msg.role === 'user';
          return (
            <div key={index} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl p-4 text-xs sm:text-sm leading-relaxed ${
                  isUser
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-tr-none shadow-lg'
                    : 'bg-slate-900/90 text-slate-200 border border-white/10 rounded-tl-none shadow-md'
                }`}
              >
                <div className="whitespace-pre-wrap font-sans">{msg.content}</div>

                {/* Interactive Action Shortcuts under AI Messages */}
                {!isUser && (msg.content.includes('daily-ledger/download') || msg.content.includes('ఎక్సెల్ డేటా')) && (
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
                      onClick={() => setActiveTab('reports')}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-white/10 transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Open Reports View</span>
                    </button>
                  </div>
                )}

                {/* Interactive AutoPilot Control Toolbar under AI Messages */}
                {!isUser && (
                  msg.content.includes('నియంత్రణ') ||
                  msg.content.includes('User Control') ||
                  msg.content.includes('AutoPilot PAUSED') ||
                  msg.content.includes('AutoPilot RESUMED') ||
                  msg.content.includes('స్కాన్ ఫలితాలు') ||
                  msg.content.includes('Live Market Scan') ||
                  msg.content.includes('పూర్తి పారదర్శకత') ||
                  msg.content.includes('AutoPilot Live Quant') ||
                  msg.content.includes('AutoPilot లైవ్ క్వాంట్')
                ) && (
                  <div className="pt-3 mt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSend(isTelugu ? "AutoPilot trading pause cheyu" : "pause autopilot")}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-amber-200 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 shadow-md transition-all cursor-pointer"
                      title="Pause autonomous trading"
                    >
                      <PauseCircle className="w-3.5 h-3.5 text-amber-400" />
                      <span>⏸️ Pause AutoPilot</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSend(isTelugu ? "AutoPilot start cheyu" : "resume autopilot")}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-200 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 shadow-md transition-all cursor-pointer"
                      title="Resume autonomous trading"
                    >
                      <PlayCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <span>▶️ Resume AutoPilot</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSend(isTelugu ? "మొత్తం 38 స్టాక్స్‌ను ఇప్పుడే స్కాన్ చేయి" : "scan 38 stocks now")}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-cyan-200 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/30 shadow-md transition-all cursor-pointer"
                      title="Scan all 38 liquid stocks"
                    >
                      <Search className="w-3.5 h-3.5 text-cyan-400" />
                      <span>🔄 Scan 38 Stocks</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSend(isTelugu ? "AI ప్రస్తుతం ఏం చేస్తోంది, నియంత్రణ వివరాలు చెప్పు" : "what is ai doing and show control")}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-violet-300 hover:text-white bg-violet-900/40 hover:bg-violet-800/50 border border-violet-500/30 transition-colors cursor-pointer"
                      title="View live AI thoughts and control details"
                    >
                      <BrainCircuit className="w-3.5 h-3.5 text-violet-400" />
                      <span>🧠 Live AI Brain</span>
                    </button>
                  </div>
                )}

                <div className={`mt-2 text-[10px] text-right ${isUser ? 'text-blue-200' : 'text-slate-500'}`}>
                  {msg.timestamp}
                </div>
              </div>
            </div>
          );
        })}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-slate-900/90 text-slate-400 border border-white/10 rounded-2xl rounded-tl-none p-4 text-xs flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
              <span>Analyzing portfolio data and financial models...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-center gap-2 p-2 rounded-2xl bg-slate-900 border border-white/10 shadow-2xl"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isTelugu ? 'మీ ప్రశ్నను ఇక్కడ అడగండి (ఉదా: నా పోర్ట్‌ఫోలియో రిస్క్ ఎంత?)...' : 'Ask any financial question (e.g. Compare INFY vs TCS, SIP calculation, stress test)...'}
          disabled={loading}
          className="flex-1 bg-transparent px-4 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="p-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-lg shadow-cyan-500/20 disabled:opacity-40 transition-all cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
