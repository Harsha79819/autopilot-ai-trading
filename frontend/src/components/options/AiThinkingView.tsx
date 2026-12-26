import React, { useEffect, useState } from 'react';
import { Brain, Send, RefreshCw, TrendingUp, TrendingDown, ShieldCheck } from 'lucide-react';
import { api } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';

interface AiThinkingTrade {
  id: number;
  symbol: string;
  underlying: string;
  option_type: string;
  entry_premium: number;
  exit_premium: number;
  realized_pnl: number;
  return_pct: number;
  exit_reason: string;
  exit_time: string | null;
  strategy_used: string;
  signal_confidence: number | null;
  entry_reason: string;
  has_saved_reason: boolean;
  market_context: string;
}

interface StrategyStat {
  strategy: string;
  trades: number;
  wins: number;
  losses: number;
  win_rate_pct: number;
  recency_weighted_win_rate_pct: number;
  avg_win: number;
  avg_loss: number;
  net_pnl: number;
  qualified: boolean;
  min_trades_required: number;
  weight_adjustment: number;
}

export const AiThinkingView: React.FC = () => {
  const { t } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [question, setQuestion] = useState<string>('');
  const [asking, setAsking] = useState<boolean>(false);
  const [chatHistory, setChatHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [filterView, setFilterView] = useState<'ALL' | 'WINNERS' | 'LOSERS'>('ALL');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.getAiThinking();
      setData(res);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || asking) return;
    setAsking(true);
    setQuestion('');
    try {
      const res = await api.askAiThinking(q);
      setChatHistory((prev) => [{ q, a: res.answer }, ...prev]);
    } catch (err: any) {
      setChatHistory((prev) => [{ q, a: err.message || 'Error querying saved trade records.' }, ...prev]);
    } finally {
      setAsking(false);
    }
  };

  const winners: AiThinkingTrade[] = data?.winners || [];
  const losers: AiThinkingTrade[] = data?.losers || [];
  const allTrades: AiThinkingTrade[] = data?.all_trades || [];
  const strategyStats: StrategyStat[] = data?.insights?.strategy_stats || [];
  const dailyMetrics: any[] = data?.insights?.daily_metrics || [];

  const shownTrades = filterView === 'WINNERS' ? winners : filterView === 'LOSERS' ? losers : allTrades.slice(0, 30);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-300">
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-white">
              {t('🧠 ఏఐ ఆలోచన (AI Decision Audit)', '🧠 AI Thinking & Decision Audit')}
            </h2>
            <p className="text-xs text-slate-400">
              {t(
                'సేవ్ అయిన రికార్డుల నుంచే ఏఐ నిజాయితీగా కారణం చెబుతుంది. కారణం లేకపోతే ఊహించి చెప్పదు.',
                'Shows saved strategy, confidence, reason & market context per trade. Never hallucinates missing reasons.'
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('రిఫ్రెష్', 'Refresh')}
        </button>
      </div>

      {/* Grounded Chat Box */}
      <div className="bg-slate-900/80 border border-cyan-500/30 rounded-2xl p-4 space-y-3">
        <div className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4" />
          {t('సేవ్ అయిన ట్రేడ్‌ని అడగండి: "ఈ షేర్ ఎందుకు కొన్నావు?"', 'Ask about any trade: "Why did you buy RELIANCE?"')}
        </div>
        <form onSubmit={handleAsk} className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t('ఉదా: TCS ఎందుకు కొన్నావు?', 'e.g. Why did you buy RELIANCE?')}
            className="flex-1 bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-white outline-none"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {t('అడుగు', 'Ask')}
          </button>
        </form>
        {chatHistory.length > 0 && (
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {chatHistory.map((item, idx) => (
              <div key={idx} className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
                <div className="text-cyan-300 font-bold">Q: {item.q}</div>
                <div className="text-slate-200 whitespace-pre-line">{item.a}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Strategy Learning Table */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-bold text-white">
            {t('స్ట్రాటజీ లెర్నింగ్ స్కోర్‌బోర్డ్ (కనీసం 5 ట్రేడ్లు)', 'Strategy Learning Scoreboard (Min 5 Trades Rule)')}
          </h3>
          <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
            Paper Trading Lock: ON | AI Safety Rules: LOCKED
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[11px] text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">{t('స్ట్రాటజీ', 'Strategy')}</th>
                <th className="py-2 px-2 text-right">{t('ట్రేడ్లు', 'Trades')}</th>
                <th className="py-2 px-2 text-right">{t('విన్ రేట్', 'Win Rate')}</th>
                <th className="py-2 px-2 text-right">{t('సగటు లాభం', 'Avg Win')}</th>
                <th className="py-2 px-2 text-right">{t('సగటు నష్టం', 'Avg Loss')}</th>
                <th className="py-2 px-2 text-right">{t('నెట్ P&L', 'Net P&L')}</th>
                <th className="py-2 pl-2 text-center">{t('స్థితి', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {strategyStats.map((s) => (
                <tr key={s.strategy} className="hover:bg-slate-800/30">
                  <td className="py-2 pr-3 text-white font-semibold">{s.strategy}</td>
                  <td className="py-2 px-2 text-right text-slate-300">{s.trades}</td>
                  <td className="py-2 px-2 text-right text-cyan-300">{s.win_rate_pct}%</td>
                  <td className="py-2 px-2 text-right text-emerald-400">+₹{s.avg_win.toFixed(0)}</td>
                  <td className="py-2 px-2 text-right text-rose-400">₹{s.avg_loss.toFixed(0)}</td>
                  <td className={`py-2 px-2 text-right font-bold ${s.net_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {s.net_pnl >= 0 ? '+' : ''}₹{s.net_pnl.toFixed(0)}
                  </td>
                  <td className="py-2 pl-2 text-center font-sans">
                    {s.qualified ? (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                        {s.weight_adjustment > 0 ? `+${s.weight_adjustment} boost` : s.weight_adjustment < 0 ? `${s.weight_adjustment} pen` : 'Neutral'}
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                        &lt;{s.min_trades_required} trades
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {strategyStats.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-4 text-center text-slate-500 font-sans">
                    {t('ఇంకా స్ట్రాటజీ డేటా లేదు.', 'No strategy data yet.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Winners vs Losers Filter & Trade Reasoning List */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterView('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${filterView === 'ALL' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'}`}
            >
              {t('అన్నీ', 'All')} ({allTrades.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterView('WINNERS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer ${filterView === 'WINNERS' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-emerald-300'}`}
            >
              <TrendingUp className="w-3.5 h-3.5" /> {t('లాభం', 'Winners')} ({winners.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterView('LOSERS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer ${filterView === 'LOSERS' ? 'bg-rose-600 text-white' : 'bg-slate-800 text-rose-300'}`}
            >
              <TrendingDown className="w-3.5 h-3.5" /> {t('నష్టం', 'Losers')} ({losers.length})
            </button>
          </div>
          {dailyMetrics.length > 0 && (
            <span className="text-[11px] text-slate-400 font-mono">
              Latest day ({dailyMetrics[0].date}): WR {dailyMetrics[0].win_rate_pct}% | Avg Win ₹{dailyMetrics[0].avg_win} | Max Loss ₹{dailyMetrics[0].max_loss}
            </span>
          )}
        </div>

        <div className="space-y-2 max-h-[420px] overflow-y-auto">
          {shownTrades.map((tr) => (
            <div key={tr.id} className={`p-3 rounded-xl border text-xs ${tr.realized_pnl >= 0 ? 'bg-emerald-950/20 border-emerald-500/20' : 'bg-rose-950/20 border-rose-500/20'}`}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-white">{tr.symbol}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                    {tr.strategy_used || 'LEGACY'}
                  </span>
                  {tr.signal_confidence !== null && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono">
                      {tr.signal_confidence.toFixed(0)}% conf
                    </span>
                  )}
                </div>
                <span className={`font-mono font-bold ${tr.realized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {tr.realized_pnl >= 0 ? '+' : ''}₹{tr.realized_pnl.toFixed(2)} ({tr.return_pct >= 0 ? '+' : ''}{tr.return_pct.toFixed(1)}%)
                </span>
              </div>
              <div className={`mt-1.5 ${tr.has_saved_reason ? 'text-slate-200' : 'text-amber-300/90 italic'}`}>
                {tr.entry_reason}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
