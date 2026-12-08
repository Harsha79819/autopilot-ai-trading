import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, RefreshCw } from 'lucide-react';
import { useTrading } from '../../context/TradingContext';
import { formatINR } from '../../utils/currency';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import { OptionPosition } from '../../types';

export const OpenPositionsCard: React.FC = () => {
  const { portfolio, placeOrder, refreshPortfolio, lastPortfolioUpdate } = useTrading();
  const { t } = useLanguage();
  const [optionPositions, setOptionPositions] = useState<OptionPosition[]>([]);
  const [exitingKey, setExitingKey] = useState<string | null>(null);
  const [exitFeedback, setExitFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchOptionPositions = useCallback(async () => {
    try {
      const optPort = await api.getOptionsPortfolio();
      setOptionPositions(optPort?.open_positions || []);
    } catch {
      // Ignore transient options portfolio fetch errors
    }
  }, []);

  useEffect(() => {
    fetchOptionPositions();
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchOptionPositions();
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [fetchOptionPositions, lastPortfolioUpdate]);

  const equityPositions = portfolio?.positions || [];
  const totalCount = equityPositions.length + optionPositions.length;
  const hasLivePositions = totalCount > 0;

  const handleExitEquity = async (symbol: string, quantity: number) => {
    const key = `EQ:${symbol}`;
    setExitingKey(key);
    setExitFeedback(null);
    try {
      const res = await placeOrder({ symbol, side: 'SELL', quantity, order_type: 'MARKET' });
      await refreshPortfolio();
      if (res?.status === 'FILLED') {
        setExitFeedback({
          type: 'success',
          text: t(`${symbol} (${quantity} షేర్లు) విజయవంతంగా ఎగ్జిట్ చేయబడింది!`, `Exited ${symbol} (${quantity} sh) @ ₹${res.executed_price?.toFixed(2) ?? ''}`),
        });
      } else {
        setExitFeedback({
          type: 'error',
          text: res?.rejection_reason || t('ఎగ్జిట్ ఆర్డర్ తిరస్కరించబడింది.', 'Exit order rejected'),
        });
      }
    } catch (err: any) {
      setExitFeedback({ type: 'error', text: err?.message || 'Exit failed' });
    } finally {
      setExitingKey(null);
    }
  };

  const handleExitOption = async (pos: OptionPosition) => {
    const key = `OPT:${pos.id}`;
    setExitingKey(key);
    setExitFeedback(null);
    try {
      const res = await api.squareOffOption(pos.id);
      setOptionPositions((prev) => prev.filter((p) => p.id !== pos.id));
      await Promise.all([fetchOptionPositions(), refreshPortfolio()]);
      setExitFeedback({
        type: 'success',
        text: res?.message || t(`${pos.symbol} విజయవంతంగా ఎగ్జిట్ చేయబడింది!`, `Squared off ${pos.symbol}`),
      });
    } catch (err: any) {
      setExitFeedback({ type: 'error', text: err?.message || 'Square-off failed' });
    } finally {
      setExitingKey(null);
    }
  };

  const handleExitAll = async () => {
    setExitingKey('ALL');
    setExitFeedback(null);
    try {
      for (const pos of equityPositions) {
        const res = await placeOrder({ symbol: pos.symbol, side: 'SELL', quantity: pos.quantity, order_type: 'MARKET' });
        if (res?.status !== 'FILLED') {
          throw new Error(res?.rejection_reason || `Could not exit ${pos.symbol}`);
        }
      }
      for (const opt of optionPositions) {
        await api.squareOffOption(opt.id);
      }
      setOptionPositions([]);
      await Promise.all([refreshPortfolio(), fetchOptionPositions()]);
      setExitFeedback({
        type: 'success',
        text: t('అన్ని పొజిషన్లు స్క్వేర్-ఆఫ్ చేయబడ్డాయి!', 'All open positions squared off!'),
      });
    } catch (err: any) {
      await Promise.all([refreshPortfolio(), fetchOptionPositions()]);
      setExitFeedback({ type: 'error', text: err?.message || 'Square-off all failed' });
    } finally {
      setExitingKey(null);
    }
  };

  // Reconcile dynamic gross, costs, net across equity + options open positions
  const eqGross = equityPositions.reduce((acc, pos) => acc + (pos.gross_pnl ?? pos.unrealized_pnl), 0);
  const optGross = optionPositions.reduce((acc, pos) => acc + (pos.unrealized_pnl ?? 0), 0);
  const grossPnl = eqGross + optGross;

  const costs = equityPositions.reduce((acc, pos) => acc + (pos.estimated_exit_costs ?? 0.0), 0);
  const eqNet = equityPositions.reduce(
    (acc, pos) => acc + (pos.net_pnl ?? ((pos.gross_pnl ?? pos.unrealized_pnl) - (pos.estimated_exit_costs ?? 0))),
    0
  );
  const netPnl = eqNet + optGross;

  return (
    <div className="flex flex-col justify-between space-y-3">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-xs sm:text-sm font-semibold text-[#f4f0ff] tracking-tight flex items-center gap-2 whitespace-nowrap">
            <span>{t('ఓపెన్ పొజిషన్లు', 'Open Positions')}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          </h3>
          <div className="flex items-center gap-2 shrink-0">
            {hasLivePositions && (
              <button
                type="button"
                disabled={exitingKey !== null}
                onClick={handleExitAll}
                className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 border border-rose-500/30 text-rose-300 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
              >
                {exitingKey === 'ALL' ? <RefreshCw className="w-3 h-3 animate-spin" /> : <LogOut className="w-3 h-3" />}
                <span>{t('అన్నీ ఎగ్జిట్', 'Exit All')}</span>
              </button>
            )}
            <span className="text-[11px] text-[#efedfd99] font-medium whitespace-nowrap">
              {hasLivePositions
                ? `${totalCount} ${t('యాక్టివ్', 'active')}`
                : t('లేవు', '0 active')}
            </span>
          </div>
        </div>

        {exitFeedback && (
          <div className={`mb-3 px-3 py-2 rounded-xl text-xs font-medium border flex items-center justify-between ${
            exitFeedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}>
            <span className="min-w-0 break-words">{exitFeedback.text}</span>
            <button type="button" onClick={() => setExitFeedback(null)} className="ml-2 text-[#efedfd99] hover:text-[#f4f0ff] cursor-pointer shrink-0">✕</button>
          </div>
        )}

        {/* Compact 2-Line Position Cards (Equity + F&O Options, Zero Horizontal Clipping) */}
        <div className="divide-y divide-white/[0.06]">
          {hasLivePositions ? (
            <>
              {optionPositions.map((opt) => {
                const pnl = opt.unrealized_pnl ?? 0;
                const isPos = pnl >= 0;
                const key = `OPT:${opt.id}`;
                return (
                  <div key={key} className="py-2.5 flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f4f0ff] truncate">
                        <span className="truncate">{opt.symbol}</span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#9382ff]/15 border border-[#ba9cff]/30 text-[#ba9cff] shrink-0">
                          F&amp;O · {opt.quantity}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#efedfd99] mt-0.5 font-mono truncate">
                        {formatINR(opt.entry_premium)} → {formatINR(opt.current_premium)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className={`text-xs font-semibold font-mono text-right ${isPos ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isPos ? '+' : ''}
                        {formatINR(pnl)}
                      </div>
                      <button
                        type="button"
                        disabled={exitingKey !== null}
                        onClick={() => handleExitOption(opt)}
                        className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {exitingKey === key ? '...' : t('ఎగ్జిట్', 'Exit')}
                      </button>
                    </div>
                  </div>
                );
              })}

              {equityPositions.map((pos) => {
                const pnl = pos.net_pnl ?? pos.unrealized_pnl;
                const isPos = pnl >= 0;
                const key = `EQ:${pos.symbol}`;
                return (
                  <div key={key} className="py-2.5 flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f4f0ff] truncate">
                        <span className="truncate">{pos.symbol}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] text-[#efedfdb3] shrink-0">
                          {pos.quantity} sh
                        </span>
                      </div>
                      <div className="text-[11px] text-[#efedfd99] mt-0.5 font-mono truncate">
                        {formatINR(pos.average_buy_price)} → {formatINR(pos.current_price)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className={`text-xs font-semibold font-mono text-right ${isPos ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isPos ? '+' : ''}
                        {formatINR(pnl)}
                      </div>
                      <button
                        type="button"
                        disabled={exitingKey !== null}
                        onClick={() => handleExitEquity(pos.symbol, pos.quantity)}
                        className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {exitingKey === key ? '...' : t('ఎగ్జిట్', 'Exit')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          ) : (
            <div className="py-4 text-center text-xs text-[#efedfd99]">
              {t('ఓపెన్ పొజిషన్లు లేవు. స్కానర్ ఉత్తమ అవకాశాల కోసం వెతుకుతోంది.', 'No open positions. Scanner is evaluating market opportunities.')}
            </div>
          )}
        </div>
      </div>

      {/* Totals Strip */}
      <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-white/[0.06] text-[11px] font-medium">
        <span className="px-2 py-0.5 rounded-md bg-white/[0.03] border border-white/[0.06] text-[#efedfdb3] font-mono">
          {t('గ్రోస్', 'Gross')} {grossPnl >= 0 ? '+' : ''}
          {formatINR(grossPnl)}
        </span>

        <span className="px-2 py-0.5 rounded-md bg-white/[0.03] border border-white/[0.06] text-[#efedfd99] font-mono">
          {t('ఖర్చులు', 'Costs')} -{formatINR(costs)}
        </span>

        <span className={`px-2 py-0.5 rounded-md border font-mono ${
          netPnl > 0
            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
            : netPnl < 0
            ? 'bg-rose-500/10 border-rose-500/25 text-rose-300'
            : 'bg-white/[0.03] border-white/[0.06] text-[#efedfdb3]'
        }`}>
          {t('నెట్', 'Net')} {netPnl >= 0 ? '+' : ''}
          {formatINR(netPnl)}
        </span>
      </div>
    </div>
  );
};
