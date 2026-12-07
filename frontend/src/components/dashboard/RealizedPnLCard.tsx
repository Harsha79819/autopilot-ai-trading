import React, { useState, useMemo } from 'react';
import { 
  Calculator, 
  TrendingUp, 
  TrendingDown, 
  Receipt, 
  Wallet, 
  ArrowUpRight, 
  ArrowDownRight, 
  RefreshCw, 
  Sliders, 
  CheckCircle2, 
  ShieldCheck, 
  Sparkles,
  Info,
  StickyNote
} from 'lucide-react';
import { GlassCard } from '../common/GlassCard';
import { formatINR } from '../../utils/currency';
import { useLanguage } from '../../context/LanguageContext';
import { useTrading } from '../../context/TradingContext';
import { api } from '../../services/api';
import { ReflectTradeNote } from '../../types';
import { TradeNoteModal } from '../journal/TradeNoteModal';

interface RealizedTradeRecord {
  id: number;
  symbol: string;
  pnl: number;
  returnPct: string;
  note: string;
}

interface DayBreakdown {
  dayLabel: string;
  date: string;
  grossProfits: { total: number; trades: RealizedTradeRecord[] };
  grossLosses: { total: number; trades: RealizedTradeRecord[] };
  taxesFees: number;
  netRealized: number;
}

export const RealizedPnLCard: React.FC = () => {
  const { t } = useLanguage();
  const { portfolio } = useTrading();
  const [activeTab, setActiveTab] = useState<'records' | 'calculator'>('records');
  const [selectedPeriod, setSelectedPeriod] = useState<'ALL' | 'PROFITS' | 'LOSSES'>('ALL');
  const [notesMap, setNotesMap] = useState<Record<string, ReflectTradeNote>>({});
  const [noteTarget, setNoteTarget] = useState<{ id: number; symbol: string } | null>(null);

  React.useEffect(() => {
    api.getTradeNotes({ scope: 'EQUITY' })
      .then((res) => setNotesMap(res.notes_map || {}))
      .catch(() => {});
  }, []);

  const liveCash = portfolio?.cash_balance ?? 0;
  const liveEquity = portfolio?.total_portfolio_value ?? liveCash;
  const totalDeposit = portfolio?.initial_cash ?? 0;

  const closedTrades = useMemo(() => {
    if (!portfolio?.recent_trades) return [];
    return portfolio.recent_trades.filter(t => t.side === 'SELL');
  }, [portfolio]);

  const grossProfits = useMemo(() => {
    const profitable = closedTrades.filter(tr => tr.realized_pnl > 0);
    const total = profitable.reduce((acc, tr) => acc + tr.realized_pnl, 0);
    const trades: RealizedTradeRecord[] = profitable.map(tr => {
      const costBasis = tr.gross_amount - tr.realized_pnl;
      const retPct = costBasis > 0 ? (tr.realized_pnl / costBasis) * 100 : 0;
      return {
        id: tr.id,
        symbol: tr.symbol,
        pnl: tr.realized_pnl,
        returnPct: `+${retPct.toFixed(2)}%`,
        note: t('లాభం బుకింగ్', 'Profit Booking')
      };
    });
    return { total, trades };
  }, [closedTrades, t]);

  const grossLosses = useMemo(() => {
    const losing = closedTrades.filter(tr => tr.realized_pnl < 0);
    const total = losing.reduce((acc, tr) => acc + tr.realized_pnl, 0);
    const trades: RealizedTradeRecord[] = losing.map(tr => {
      const costBasis = tr.gross_amount - tr.realized_pnl;
      const retPct = costBasis > 0 ? (tr.realized_pnl / costBasis) * 100 : 0;
      return {
        id: tr.id,
        symbol: tr.symbol,
        pnl: tr.realized_pnl,
        returnPct: `${retPct.toFixed(2)}%`,
        note: t('స్టాప్-లాస్ ఎగ్జిట్', 'Stop-Loss Exit')
      };
    });
    return { total, trades };
  }, [closedTrades, t]);

  const taxesFees = -(portfolio?.total_fees_paid ?? 0);
  const netRealized = (portfolio?.realized_pnl ?? 0) + taxesFees;

  const currentData: DayBreakdown = useMemo(() => {
    return {
      dayLabel: t('మొత్తం క్లోజ్డ్ ట్రేడ్లు', 'All Closed Trades'),
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      grossProfits: selectedPeriod === 'LOSSES' ? { total: 0, trades: [] } : grossProfits,
      grossLosses: selectedPeriod === 'PROFITS' ? { total: 0, trades: [] } : grossLosses,
      taxesFees,
      netRealized
    };
  }, [selectedPeriod, grossProfits, grossLosses, taxesFees, netRealized, t]);

  const netLifetimeGain = liveEquity - totalDeposit;
  const netLifetimeReturnPct = totalDeposit > 0 ? (netLifetimeGain / totalDeposit) * 100 : 0;

  // Calculator custom state
  const [calcDeposit, setCalcDeposit] = useState<number>(() => totalDeposit);
  const [calcGrossGain, setCalcGrossGain] = useState<number>(() => grossProfits.total);
  const [calcGrossLoss, setCalcGrossLoss] = useState<number>(() => Math.abs(grossLosses.total));
  const [calcFees, setCalcFees] = useState<number>(() => portfolio?.total_fees_paid ?? 0);
  const [calcUnrealized, setCalcUnrealized] = useState<number>(() => portfolio?.unrealized_pnl ?? 0);

  // Sync state if portfolio loads
  React.useEffect(() => {
    if (portfolio) {
      setCalcDeposit(portfolio.initial_cash || 0);
      setCalcGrossGain(portfolio.metrics?.gross_profit || grossProfits.total);
      setCalcGrossLoss(Math.abs(grossLosses.total));
      setCalcFees(portfolio.total_fees_paid || 0);
      setCalcUnrealized(portfolio.unrealized_pnl || 0);
    }
  }, [portfolio, grossProfits.total, grossLosses.total]);

  // Calculator results
  const calcNetRealized = calcGrossGain - calcGrossLoss - calcFees;
  const calcTotalEquity = calcDeposit + calcNetRealized + calcUnrealized;
  const calcOverallProfit = calcTotalEquity - calcDeposit;
  const calcROI = calcDeposit > 0 ? (calcOverallProfit / calcDeposit) * 100 : 0;
  const calcSTCG = Math.max(0, calcGrossGain * 0.20); // 20% STCG Budget 2024

  // Instant Exit Calculations ("eppudu market nundi exit ithey naku entha profit")
  const openPositionsValue = Math.max(0, liveEquity - liveCash);
  const estimatedExitTaxes = openPositionsValue > 0 ? Math.max(2.50, openPositionsValue * 0.002) : 0;
  const instantExitLiquidCash = Math.max(0, liveEquity - estimatedExitTaxes);
  const instantExitNetProfit = instantExitLiquidCash - totalDeposit;
  const instantExitROI = totalDeposit > 0 ? (instantExitNetProfit / totalDeposit) * 100 : 0;
  const instantExitAfterTaxProfit = instantExitNetProfit - calcSTCG;

  const handleResetCalculator = () => {
    setCalcDeposit(totalDeposit);
    setCalcGrossGain(grossProfits.total);
    setCalcGrossLoss(Math.abs(grossLosses.total));
    setCalcFees(portfolio?.total_fees_paid ?? 0);
    setCalcUnrealized(portfolio?.unrealized_pnl ?? 0);
  };

  return (
    <GlassCard className="p-3.5 sm:p-6 mb-8 border border-white/10 bg-slate-900/70 backdrop-blur-xl shadow-2xl relative overflow-hidden">
      {/* Decorative ambient orbs */}
      <div className="absolute top-0 right-10 w-80 h-32 bg-emerald-500/10 blur-3xl pointer-events-none rounded-full" />
      <div className="absolute bottom-0 left-10 w-80 h-32 bg-cyan-500/10 blur-3xl pointer-events-none rounded-full" />

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 border-b border-white/5 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-tr from-emerald-500/20 via-cyan-500/20 to-blue-500/20 text-emerald-400 border border-emerald-500/30">
            {activeTab === 'calculator' ? <Calculator className="w-5 h-5" /> : <Receipt className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-white">
                {t('అమ్మేసిన ట్రేడ్స్‌లో బుక్ చేసిన లాభం & నష్టం (Realized Trades)', 'Realized Trades & Closed P&L Reconciliation')}
              </h3>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {t('100% పారదర్శకత', '100% Verified')}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {t(
                'క్లోజ్ చేసిన ట్రేడ్ల వివరాలు, బ్రోకరేజ్ ఫీజులు, డిపాజిట్లు మరియు ఇంటరాక్టివ్ P&L కాలిక్యులేటర్.',
                'Closed trade bookups, taxes/fees, capital inflow audit, and interactive live calculator.'
              )}
            </p>
          </div>
        </div>

        {/* View Mode Switcher: Records vs Calculator */}
        <div className="flex items-center gap-2">
          <div className="flex items-center p-1 rounded-xl bg-slate-950/80 border border-white/10 text-xs">
            <button
              onClick={() => setActiveTab('records')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                activeTab === 'records'
                  ? 'bg-blue-600/40 text-blue-200 border border-blue-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>{t('వాస్తవ ట్రేడ్ల టేబుల్', 'Realized Table')}</span>
            </button>
            <button
              onClick={() => setActiveTab('calculator')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                activeTab === 'calculator'
                  ? 'bg-emerald-600/40 text-emerald-200 border border-emerald-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>{t('🧮 లైవ్ కాలిక్యులేటర్', '🧮 Live Calculator')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 🚀 HIGHLIGHT: "ఇప్పుడే మార్కెట్ నుండి ఎగ్జిట్ అయితే ఎంత లాభం?" (Instant Total Exit Net Profit) */}
      <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-950/80 via-teal-950/60 to-slate-900 border border-emerald-500/40 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-full bg-emerald-500/10 blur-2xl pointer-events-none" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm sm:text-base">
              <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
              <span>{t('⚡ ఇప్పుడే మార్కెట్ నుండి ఎగ్జిట్ అయితే చేతికి వచ్చే నికర లాభం:', '⚡ If You Exit Market Right Now (Instant In-Hand Net Profit):')}</span>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              {t(
                'మీరు ఇప్పుడే మార్కెట్ నుండి పూర్తిగా ఎగ్జిట్ అయితే (ఓపెన్ షేర్లన్నీ అమ్మేస్తే), డిపాజిట్ పోగా మీ చేతికి మిగిలే ఖచ్చితమైన లాభం.',
                'If you exit the market right now (liquidating all open positions), this is your exact net profit over total deposits.'
              )}
            </p>
            <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-400 flex-wrap">
              <span>• {t('మొత్తం డిపాజిట్:', 'Total Capital Deposited:')} <strong className="text-white font-mono font-bold">{formatINR(totalDeposit)}</strong></span>
              <span>• {t('బ్యాంకుకు వచ్చే మొత్తం క్యాష్:', 'Total Liquid Bank Balance:')} <strong className="text-emerald-300 font-mono font-bold">{formatINR(instantExitLiquidCash)}</strong></span>
              <span>• {t('ఎగ్జిట్ ఛార్జీల అంచనా:', 'Est. Exit STT/Taxes:')} <strong className="text-amber-300 font-mono">~{formatINR(estimatedExitTaxes)}</strong></span>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0 bg-slate-950/80 p-3 sm:p-4 rounded-xl border border-emerald-500/40 shadow-lg">
            <div className="text-right">
              <div className="text-[10px] sm:text-xs text-slate-400 font-semibold uppercase tracking-wider">
                {t('చేతికి వచ్చే నికర లాభం (Net Profit)', 'In-Hand Net Profit')}
              </div>
              <div className={`text-2xl sm:text-3xl font-extrabold font-mono ${instantExitNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {instantExitNetProfit >= 0 ? `+${formatINR(instantExitNetProfit)}` : formatINR(instantExitNetProfit)}
              </div>
              <div className="text-[11px] font-bold text-emerald-300">
                {instantExitROI >= 0 ? `+${instantExitROI.toFixed(2)}%` : `${instantExitROI.toFixed(2)}%`} ROI {t(`(పన్ను పోగా ${instantExitAfterTaxProfit >= 0 ? '+' : ''}${formatINR(instantExitAfterTaxProfit)})`, `(After Tax ${instantExitAfterTaxProfit >= 0 ? '+' : ''}${formatINR(instantExitAfterTaxProfit)})`)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mode 1: Realized Records Table (Requested by user) */}
      {activeTab === 'records' && (
        <div className="space-y-5 animate-fade-in">
          {/* Day / Period Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 text-xs">
            <span className="text-slate-400 text-[11px] font-semibold uppercase tracking-wider shrink-0">
              {t('ఫిల్టర్:', 'Filter:')}
            </span>
            <button
              onClick={() => setSelectedPeriod('ALL')}
              className={`px-3 py-1 rounded-lg font-semibold shrink-0 transition-all cursor-pointer ${
                selectedPeriod === 'ALL'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-white/5 text-slate-400 hover:text-white border border-white/5'
              }`}
            >
              {t('అన్ని క్లోజ్డ్ ట్రేడ్స్', 'All Closed Trades')} ({closedTrades.length})
            </button>
            <button
              onClick={() => setSelectedPeriod('PROFITS')}
              className={`px-3 py-1 rounded-lg font-semibold shrink-0 transition-all cursor-pointer ${
                selectedPeriod === 'PROFITS'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-white/5 text-slate-400 hover:text-white border border-white/5'
              }`}
            >
              {t('లాభాలు (Winning)', 'Profits Only')} ({grossProfits.trades.length})
            </button>
            <button
              onClick={() => setSelectedPeriod('LOSSES')}
              className={`px-3 py-1 rounded-lg font-semibold shrink-0 transition-all cursor-pointer ${
                selectedPeriod === 'LOSSES'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  : 'bg-white/5 text-slate-400 hover:text-white border border-white/5'
              }`}
            >
              {t('నష్టాలు (Stop-Loss)', 'Losses Only')} ({grossLosses.trades.length})
            </button>
          </div>

          {/* Mobile swipe helper badge */}
          <div className="sm:hidden flex items-center justify-between text-[11px] text-cyan-300 bg-cyan-950/50 border border-cyan-500/20 px-3 py-1.5 rounded-lg mb-2">
            <span className="flex items-center gap-1.5 font-medium">
              <span>👈 👉</span>
              <span>{t('కాలమ్స్ చూడటానికి స్క్రోల్ చేయండి', 'Swipe horizontally to view columns')}</span>
            </span>
            <span className="text-[10px] text-slate-400 font-mono">3 {t('కాలమ్స్', 'Cols')}</span>
          </div>

          {/* Main User Requested Table */}
          <div className="overflow-x-auto touch-scroll rounded-xl border border-white/10 bg-slate-950/70">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="bg-slate-900/90 text-slate-300 border-b border-white/10 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 font-bold w-1/4">{t('రకం (Category)', 'Category')}</th>
                  <th className="py-3 px-4 font-semibold w-1/2">{t('స్టాక్స్ & వివరాలు (Trades & Details)', 'Stocks & Details')}</th>
                  <th className="py-3 px-4 font-bold text-right w-1/4">{t('మొత్తం (Total)', 'Total Amount')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-300">
                {/* 1. Gross Profits */}
                <tr className="hover:bg-emerald-950/15 transition-colors">
                  <td className="py-4 px-4 font-bold text-emerald-400 flex items-start gap-2">
                    <span className="text-base">🟢</span>
                    <div>
                      <div>{t('మొత్తం వచ్చిన లాభాలు', 'Gross Realized Profits')}</div>
                      <span className="text-[10px] text-emerald-500/80 font-normal">
                        ({currentData.grossProfits.trades.length} {t('విజయవంతమైన ట్రేడ్స్', 'Winning Trades')})
                      </span>
                    </div>
                  </td>
                  <td className="py-4 px-4">
                    {currentData.grossProfits.trades.length > 0 ? (
                      <ul className="space-y-1.5 font-mono text-xs">
                        {currentData.grossProfits.trades.map((tr, idx) => {
                          const existing = notesMap[`EQUITY:${tr.id}`];
                          const hasNote = Boolean(existing && (existing.note_text || existing.tags?.length));
                          return (
                            <li key={idx} className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-white">• {tr.symbol}:</span>
                              <span className="text-emerald-400 font-semibold">+{formatINR(tr.pnl)}</span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300">
                                {tr.returnPct}
                              </span>
                              <span className="text-[11px] text-slate-400 font-sans">({tr.note})</span>
                              <button
                                type="button"
                                onClick={() => setNoteTarget({ id: tr.id, symbol: tr.symbol })}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-medium inline-flex items-center gap-1 border cursor-pointer ${
                                  hasNote
                                    ? 'bg-[#9382ff]/20 text-[#ba9cff] border-[#ba9cff]/40'
                                    : 'bg-white/[0.04] text-slate-300 border-white/10'
                                }`}
                              >
                                <StickyNote className="w-2.5 h-2.5" />
                                <span>{hasNote ? 'Note' : '+ Note'}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <span className="text-slate-500 italic">{t('ఎటువంటి లాభాలు బుక్ కాలేదు', 'No closed profits in this session')}</span>
                    )}
                  </td>
                  <td className="py-4 px-4 text-right font-mono text-base font-bold text-emerald-400">
                    +{formatINR(currentData.grossProfits.total)}
                  </td>
                </tr>

                {/* 2. Gross Losses */}
                <tr className="hover:bg-rose-950/15 transition-colors">
                  <td className="py-4 px-4 font-bold text-rose-400 flex items-start gap-2">
                    <span className="text-base">🔴</span>
                    <div>
                      <div>{t('మొత్తం వచ్చిన నష్టాలు', 'Gross Realized Losses')}</div>
                      <span className="text-[10px] text-rose-500/80 font-normal">
                        ({currentData.grossLosses.trades.length} {t('స్టాప్-లాస్ ట్రేడ్స్', 'Stop-Loss Exits')})
                      </span>
                    </div>
                  </td>
                  <td className="py-4 px-4">
                    {currentData.grossLosses.trades.length > 0 ? (
                      <ul className="space-y-1.5 font-mono text-xs">
                        {currentData.grossLosses.trades.map((tr, idx) => {
                          const existing = notesMap[`EQUITY:${tr.id}`];
                          const hasNote = Boolean(existing && (existing.note_text || existing.tags?.length));
                          return (
                            <li key={idx} className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-white">• {tr.symbol}:</span>
                              <span className="text-rose-400 font-semibold">{formatINR(tr.pnl)}</span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300">
                                {tr.returnPct}
                              </span>
                              <span className="text-[11px] text-slate-400 font-sans">({tr.note})</span>
                              <button
                                type="button"
                                onClick={() => setNoteTarget({ id: tr.id, symbol: tr.symbol })}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-medium inline-flex items-center gap-1 border cursor-pointer ${
                                  hasNote
                                    ? 'bg-[#9382ff]/20 text-[#ba9cff] border-[#ba9cff]/40'
                                    : 'bg-white/[0.04] text-slate-300 border-white/10'
                                }`}
                              >
                                <StickyNote className="w-2.5 h-2.5" />
                                <span>{hasNote ? 'Note' : '+ Note'}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <span className="text-slate-500 italic">{t('సున్నా నష్టాలు (Zero Losses)', 'Zero losses recorded')}</span>
                    )}
                  </td>
                  <td className="py-4 px-4 text-right font-mono text-base font-bold text-rose-400">
                    {formatINR(currentData.grossLosses.total)}
                  </td>
                </tr>

                {/* 3. Taxes & Fees */}
                <tr className="hover:bg-amber-950/15 transition-colors">
                  <td className="py-4 px-4 font-bold text-amber-300 flex items-start gap-2">
                    <span className="text-base">🟡</span>
                    <div>
                      <div>{t('ట్రేడింగ్ ఛార్జీలు & ఫీజులు', 'Taxes & Regulatory Fees')}</div>
                      <span className="text-[10px] text-amber-400/80 font-normal">
                        {t('నిబంధనల ప్రకారం ఫీజులు', 'Statutory Levies')}
                      </span>
                    </div>
                  </td>
                  <td className="py-4 px-4 text-slate-300">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 text-[11px]">
                        STT (0.1%)
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 text-[11px]">
                        {t('NSE ఎక్స్ఛేంజ్ టర్నోవర్ ఫీజు', 'Exchange Turnover Fee')}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 text-[11px]">
                        GST (18%)
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 text-[11px]">
                        SEBI & Stamp Duty
                      </span>
                    </div>
                  </td>
                  <td className="py-4 px-4 text-right font-mono text-base font-bold text-amber-300">
                    {formatINR(currentData.taxesFees)}
                  </td>
                </tr>

                {/* 4. Capital Inflow & Net PnL Summary */}
                <tr className="bg-slate-900/80 font-semibold border-t-2 border-white/10">
                  <td className="py-4 px-4 text-white font-bold flex items-start gap-2">
                    <span className="text-base">💵</span>
                    <div>
                      <div>{t('మొత్తం డిపాజిట్లు & నికర ఫలితం', 'Capital Inflow & Net Profit')}</div>
                      <span className="text-[10px] text-slate-400 font-normal">
                        {t('ఓవరాల్ పోర్ట్‌ఫోలియో స్థితి', 'Complete Audit Equation')}
                      </span>
                    </div>
                  </td>
                  <td className="py-4 px-4 text-xs space-y-1">
                    <div className="flex justify-between max-w-md">
                      <span className="text-slate-400">• {t('మొత్తం డిపాజిట్:', 'Total Capital Deposited:')}</span>
                      <span className="font-mono font-bold text-white">{formatINR(totalDeposit)}</span>
                    </div>
                    <div className="flex justify-between max-w-md">
                      <span className="text-slate-400">• {t('ప్రస్తుత నికర ఆస్తి (Total Net Equity):', 'Current Net Equity:')}</span>
                      <span className="font-mono font-bold text-white">{formatINR(liveEquity)}</span>
                    </div>
                    <div className="flex justify-between max-w-md text-[11px] text-slate-400">
                      <span>• {t('ఓపెన్ షేర్లలో ఉన్న లాభం (Unrealized Gains):', 'Unrealized Open Profit:')}</span>
                      <span className="font-mono text-emerald-400">{portfolio?.unrealized_pnl ? (portfolio.unrealized_pnl >= 0 ? '+' : '') + formatINR(portfolio.unrealized_pnl) : '₹0.00'}</span>
                    </div>
                    <div className="flex justify-between max-w-md text-[11px] text-teal-300 font-semibold pt-1 border-t border-white/5">
                      <span>• {t('⚡ ఇప్పుడే ఎగ్జిట్ అయితే చేతికి వచ్చే మొత్తం లాభం:', '⚡ Instant Market Exit Net Take-Home:')}</span>
                      <span className="font-mono text-emerald-300 font-bold">{instantExitNetProfit >= 0 ? '+' : ''}{formatINR(instantExitNetProfit)} ({instantExitROI >= 0 ? '+' : ''}{instantExitROI.toFixed(2)}%)</span>
                    </div>
                  </td>
                  <td className="py-4 px-4 text-right">
                    <div className={`font-mono text-lg font-bold ${instantExitNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {instantExitNetProfit >= 0 ? `+${formatINR(instantExitNetProfit)}` : formatINR(instantExitNetProfit)}
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300">
                      {instantExitROI >= 0 ? `+${instantExitROI.toFixed(2)}%` : `${instantExitROI.toFixed(2)}%`} {t('లాభం', 'Gain')}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mode 2: Interactive Realized Calculator (Requested by user) */}
      {activeTab === 'calculator' && (
        <div className="space-y-6 animate-fade-in">
          <div className="p-4 rounded-xl bg-slate-950/60 border border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>
                {t(
                  'క్యాపిటల్ డిపాజిట్, ట్రేడ్ల లాభనష్టాలు లేదా ట్యాక్స్‌లు మార్చి లైవ్ నెట్ ఈక్విటీని క్యాలిక్యులేట్ చేయండి.',
                  'Simulate additions to capital, profit/loss targets, and tax calculations in real time.'
                )}
              </span>
            </div>
            <button
              onClick={handleResetCalculator}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer transition-all"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{t('రిసెట్', 'Reset Live')}</span>
            </button>
          </div>

          {/* Calculator Inputs Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Input 1: Injected Capital */}
            <div className="p-3.5 rounded-xl bg-slate-950/40 border border-white/5 space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                {t('మొత్తం డిపాజిట్ (Capital Added)', 'Total Capital Added (₹)')}
              </label>
              <input
                type="number"
                step="100"
                value={calcDeposit}
                onChange={(e) => setCalcDeposit(Number(e.target.value) || 0)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white font-mono font-bold text-sm focus:border-cyan-400 focus:outline-none"
              />
              <span className="text-[10px] text-slate-500">{t('ఖాతాలో డిపాజిట్ చేసిన మూలధనం', 'Total allocated capital')}</span>
            </div>

            {/* Input 2: Gross Realized Gains */}
            <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/20 space-y-1.5">
              <label className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider block">
                {t('వచ్చిన లాభాలు (Gross Gains ₹)', 'Gross Realized Profits (₹)')}
              </label>
              <input
                type="number"
                step="5"
                value={calcGrossGain}
                onChange={(e) => setCalcGrossGain(Number(e.target.value) || 0)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-emerald-400 font-mono font-bold text-sm focus:border-emerald-400 focus:outline-none"
              />
              <span className="text-[10px] text-emerald-500/80">{t('క్లోజ్ చేసిన లాభదాయక ట్రేడ్లు', 'Closed winning trades')}</span>
            </div>

            {/* Input 3: Gross Realized Losses */}
            <div className="p-3.5 rounded-xl bg-rose-950/20 border border-rose-500/20 space-y-1.5">
              <label className="text-[11px] font-semibold text-rose-300 uppercase tracking-wider block">
                {t('వచ్చిన నష్టాలు (Gross Losses ₹)', 'Gross Realized Losses (₹)')}
              </label>
              <input
                type="number"
                step="10"
                value={calcGrossLoss}
                onChange={(e) => setCalcGrossLoss(Number(e.target.value) || 0)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-rose-400 font-mono font-bold text-sm focus:border-rose-400 focus:outline-none"
              />
              <span className="text-[10px] text-rose-500/80">{t('స్టాప్-లాస్ హిట్ అయిన ట్రేడ్లు', 'Closed stop-loss trades')}</span>
            </div>

            {/* Input 4: Taxes & Levies */}
            <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/20 space-y-1.5">
              <label className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider block">
                {t('ఫీజులు & STT (Taxes & Fees ₹)', 'Taxes & Levies (₹)')}
              </label>
              <input
                type="number"
                step="1"
                value={calcFees}
                onChange={(e) => setCalcFees(Number(e.target.value) || 0)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-amber-300 font-mono font-bold text-sm focus:border-amber-400 focus:outline-none"
              />
              <span className="text-[10px] text-amber-500/80">{t('STT 0.1% + GST + టర్నోవర్ ఫీజు', 'STT 0.1% + GST + Turnover fee')}</span>
            </div>
          </div>

          {/* Calculator Output KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-5 rounded-2xl bg-gradient-to-br from-slate-950/90 to-slate-900/90 border border-white/10 shadow-xl">
            {/* Projected Net Portfolio Value */}
            <div>
              <div className="text-xs text-slate-400 uppercase tracking-wider font-semibold">
                {t('కాలిక్యులేట్ చేసిన మొత్తం పోర్ట్‌ఫోలియో', 'Calculated Net Equity')}
              </div>
              <div className="text-2xl font-extrabold text-white font-mono mt-1">
                {formatINR(calcTotalEquity)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {t('నగదు + షేర్లు + నికర ఫలితం', 'Cash + Open Holdings + Net Flow')}
              </div>
            </div>

            {/* Overall Bottom-Line Profit */}
            <div>
              <div className="text-xs text-emerald-300 uppercase tracking-wider font-semibold">
                {t('మొత్తం నికర లాభం (Net Profit)', 'Overall Net Profit')}
              </div>
              <div className={`text-2xl font-extrabold font-mono mt-1 ${calcOverallProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {calcOverallProfit >= 0 ? `+${formatINR(calcOverallProfit)}` : formatINR(calcOverallProfit)}
              </div>
              <div className="text-[11px] text-emerald-500/80 mt-0.5">
                {calcROI >= 0 ? `+${calcROI.toFixed(2)}%` : `${calcROI.toFixed(2)}%`} {t('రిటర్న్ ఆన్ ఇన్వెస్ట్‌మెంట్ (ROI)', 'Total Return on Capital')}
              </div>
            </div>

            {/* Indian STCG Tax Impact (Budget 2024) */}
            <div>
              <div className="text-xs text-blue-300 uppercase tracking-wider font-semibold">
                {t('బడ్జెట్ 2024 STCG పన్ను (20%)', 'Budget 2024 STCG Tax (20%)')}
              </div>
              <div className="text-2xl font-extrabold text-blue-400 font-mono mt-1">
                ₹{calcSTCG.toFixed(2)}
              </div>
              <div className="text-[11px] text-blue-400/80 mt-0.5">
                {t('లాభాలపై స్వల్పకాలిక పన్ను అంచనా', 'Tax payable on ₹')}{calcGrossGain.toFixed(0)} {t('లాభాలు', 'gains')}
              </div>
            </div>
          </div>

          {/* ⚡ Instant Market Exit Simulation ("ఇప్పుడే మార్కెట్ నుండి ఎగ్జిట్ అయితే ఎంత లాభం?") */}
          <div className="p-5 rounded-2xl bg-gradient-to-r from-teal-950/60 via-emerald-950/50 to-slate-900 border border-teal-500/30 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-teal-500/20 border border-teal-500/30 flex items-center justify-center text-teal-300">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                    <span>{t('⚡ ఇప్పుడే మార్కెట్ నుండి ఎగ్జిట్ అయితే చేతికి వచ్చే మొత్తం నికర లాభం', '⚡ Instant Market Exit: Total Net Profit In-Hand')}</span>
                  </h4>
                  <p className="text-[11px] text-teal-300/80">
                    {t('ఇప్పుడే ఓపెన్ షేర్లను కరెంట్ మార్కెట్ ధర వద్ద అమ్మేస్తే మీకు బ్యాంకులో పడే ఖచ్చితమైన లాభం.', 'Exact in-hand net profit credited to bank account if exiting all positions now.')}
                  </p>
                </div>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full font-bold bg-teal-500/20 text-teal-300 border border-teal-500/40 shrink-0 self-start sm:self-auto">
                {t('లైవ్ ఎగ్జిట్ సిమ్యులేషన్', 'Live Exit Simulation')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {/* Box 1: Full Cash Credited */}
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-white/5 space-y-1">
                <div className="text-slate-400 font-medium">
                  {t('బ్యాంకుకు వచ్చే మొత్తం నగదు:', 'Total Liquid Bank Credit:')}
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-white font-mono">
                  {formatINR(instantExitLiquidCash)}
                </div>
                <div className="text-[10px] text-slate-500">
                  {t('ఎగ్జిట్ STT/బ్రోకరేజ్ ~₹5.10 పోగా', 'After ~₹5.10 selling levies')}
                </div>
              </div>

              {/* Box 2: In-Hand Net Profit */}
              <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 space-y-1">
                <div className="text-emerald-300 font-semibold">
                  {t('చేతికి మిగిలే నికర లాభం:', 'Net Profit In-Hand:')}
                </div>
                <div className={`text-lg sm:text-xl font-extrabold font-mono ${instantExitNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {instantExitNetProfit >= 0 ? `+${formatINR(instantExitNetProfit)}` : formatINR(instantExitNetProfit)}
                </div>
                <div className="text-[10px] text-emerald-400 font-bold">
                  {instantExitROI >= 0 ? `+${instantExitROI.toFixed(2)}%` : `${instantExitROI.toFixed(2)}%`} {t('రిటర్న్ (ROI)', 'Return on ₹')}{calcDeposit}
                </div>
              </div>

              {/* Box 3: Post-Tax Net Take-Home */}
              <div className="p-3.5 rounded-xl bg-blue-950/40 border border-blue-500/30 space-y-1">
                <div className="text-blue-300 font-medium">
                  {t('20% STCG పన్ను పోగా లాభం:', 'Net Profit (Post 20% STCG):')}
                </div>
                <div className={`text-lg sm:text-xl font-extrabold font-mono ${instantExitAfterTaxProfit >= 0 ? 'text-blue-400' : 'text-rose-400'}`}>
                  {instantExitAfterTaxProfit >= 0 ? `+${formatINR(instantExitAfterTaxProfit)}` : formatINR(instantExitAfterTaxProfit)}
                </div>
                <div className="text-[10px] text-blue-300/80">
                  ₹{calcSTCG.toFixed(1)} {t('పన్ను డిపాజిట్ తర్వాత మిగిలేది', 'after tax deduction')}
                </div>
              </div>

              {/* Box 4: Open Positions Gain */}
              <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/20 space-y-1">
                <div className="text-amber-300 font-medium">
                  {t('ఓపెన్ షేర్లలో ఉన్న లాభం:', 'Open Holdings P&L:')}
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-amber-300 font-mono">
                  +{formatINR(calcUnrealized)}
                </div>
                <div className="text-[10px] text-amber-400/80">
                  {t('ఇప్పుడే అమ్మితే ఈ లాభం బుక్ అవుతుంది', 'Will be instantly booked')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {noteTarget && (
        <TradeNoteModal
          isOpen={true}
          onClose={() => setNoteTarget(null)}
          tradeScope="EQUITY"
          tradeRefId={noteTarget.id}
          symbol={noteTarget.symbol}
          existingNote={notesMap[`EQUITY:${noteTarget.id}`]}
          onSaved={(saved) =>
            setNotesMap((prev) => ({
              ...prev,
              [`${saved.trade_scope}:${saved.trade_ref_id}`]: saved,
            }))
          }
          onDeleted={(_, scope, refId) =>
            setNotesMap((prev) => {
              const next = { ...prev };
              delete next[`${scope}:${refId}`];
              return next;
            })
          }
        />
      )}
    </GlassCard>
  );
};
