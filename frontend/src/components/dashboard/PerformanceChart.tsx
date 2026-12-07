import React, { useState, useEffect, useMemo } from 'react';
import { 
  TrendingUp, 
  HelpCircle, 
  ChevronDown, 
  ChevronUp, 
  ShieldCheck, 
  Calendar,
  Info
} from 'lucide-react';
import { GlassCard } from '../common/GlassCard';
import { useTrading } from '../../context/TradingContext';
import { useLanguage } from '../../context/LanguageContext';
import { formatINR } from '../../utils/currency';
import { api } from '../../services/api';
import { DailyLedgerEntry } from '../../types';

export const PerformanceChart: React.FC = () => {
  const { portfolio, lastPortfolioUpdate } = useTrading();
  const { t } = useLanguage();
  const [ledgerDays, setLedgerDays] = useState<DailyLedgerEntry[]>([]);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [showGuide, setShowGuide] = useState<boolean>(false);

  // Fetch real chronological ledger days from backend
  useEffect(() => {
    let isMounted = true;
    const fetchLedger = async () => {
      try {
        const data = await api.getDailyLedger();
        if (isMounted && data && Array.isArray(data.days)) {
          setLedgerDays(data.days);
        }
      } catch (err) {
        console.error('Error fetching ledger for Equity Trajectory:', err);
      }
    };

    fetchLedger();
    return () => { isMounted = false; };
  }, [lastPortfolioUpdate]);

  const daysData = ledgerDays;

  const currentEquity = portfolio?.total_portfolio_value ?? (portfolio?.cash_balance ?? 0);
  const liquidCash = portfolio?.cash_balance ?? 0;
  const totalDeposited = portfolio?.initial_cash ?? 0;
  const netLifetimeGain = currentEquity - totalDeposited;
  const netLifetimeReturnPct = totalDeposited > 0 ? (netLifetimeGain / totalDeposited) * 100 : 0;

  // Coordinate scaling
  const equityValues = daysData.map(d => d.total_equity || d.closing_capital);
  const minVal = equityValues.length > 0 ? Math.min(0, Math.min(...equityValues)) : 0;
  const maxVal = equityValues.length > 0 ? Math.max(...equityValues, totalDeposited) * 1.1 : 1000;
  const range = maxVal - minVal || 1;

  const points = useMemo(() => {
    const n = daysData.length;
    if (n === 0) return [];
    return daysData.map((d, i) => {
      const eq = d.total_equity || d.closing_capital;
      const x = n > 1 ? (i / (n - 1)) * 100 : 50;
      const y = 100 - ((eq - minVal) / range) * 100;
      
      return {
        ...d,
        index: i,
        equity: eq,
        x,
        y,
        compTargetY: null
      };
    });
  }, [daysData, minVal, range]);

  // Paths
  const netPath = points.length > 0 
    ? points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ')
    : '';
  const areaPath = points.length > 0 ? `${netPath} L 100 100 L 0 100 Z` : '';

  // Hover-only active point (prevents permanently blocking chart curve)
  const activePoint = hoveredIndex !== null && points[hoveredIndex] ? points[hoveredIndex] : null;

  return (
    <GlassCard className="mt-4 overflow-hidden border border-white/[0.06] relative">
      {/* Top Header & Overview */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#9382ff]/15 border border-[#ba9cff]/25 flex items-center justify-center text-[#ba9cff]">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-[#f4f0ff] tracking-wide">
                {t('Equity Trajectory (పోర్ట్‌ఫోలియో ప్రయాణం)', 'Equity Trajectory')}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#9382ff]/15 text-[#ba9cff] border border-[#ba9cff]/25">
                {daysData.length > 0 ? `${daysData.length}-Day Live` : 'Live'}
              </span>
            </div>
            <p className="text-[11px] text-[#efedfd99]">
              {t(
                'Day 1 నుండి నేటి వరకు మీ మొత్తం మూలధనం & లాభాల నిజమైన కాలక్రమం (Day-by-Day Historical Ledger)',
                'Day-by-day historical equity & net P&L progression from Day 1 to today'
              )}
            </p>
          </div>
        </div>

        {/* Action Toggles */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowGuide(!showGuide)}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[#efedfdb3] transition-colors"
            title={t('గ్రాఫ్ ఎలా చూడాలి? వివరణ', 'How to read this performance chart')}
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#ba9cff]" />
            <span className="font-medium">{t('గ్రాఫ్ వివరణ (Guide)', 'Chart Guide')}</span>
            {showGuide ? <ChevronUp className="w-3 h-3 text-[#efedfd99]" /> : <ChevronDown className="w-3 h-3 text-[#efedfd99]" />}
          </button>
        </div>
      </div>

      {/* Financial Health Chips Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        <div className="bg-white/[0.02] rounded-lg p-2.5 border border-white/[0.06]">
          <span className="text-[10px] text-[#efedfd99] block">{t('మొత్తం డిపాజిట్లు (Total Deposits)', 'Total Deposits')}</span>
          <span className="text-xs sm:text-sm font-bold text-[#f4f0ff] font-mono">{formatINR(totalDeposited)}</span>
          <span className="text-[9px] text-[#efedfd99] block">{t('కేటాయించిన మూలధనం', 'Allocated Capital')}</span>
        </div>

        <div className="bg-white/[0.02] rounded-lg p-2.5 border border-white/[0.06]">
          <span className="text-[10px] text-[#efedfd99] block">{t('ప్రస్తుత మొత్తం విలువ (Net Worth)', 'Current Net Worth')}</span>
          <span className="text-xs sm:text-sm font-bold text-[#ba9cff] font-mono">{formatINR(currentEquity)}</span>
          <span className="text-[9px] text-[#efedfd99] block">{t(`క్యాష్ (${formatINR(liquidCash)})`, `Cash (${formatINR(liquidCash)})`)}</span>
        </div>

        <div className="bg-white/[0.02] rounded-lg p-2.5 border border-white/[0.06]">
          <span className="text-[10px] text-[#efedfd99] block">{t('నికర లాభం (Net Return)', 'Net Return')}</span>
          <span className={`text-xs sm:text-sm font-bold font-mono ${netLifetimeGain >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {netLifetimeGain >= 0 ? `+${formatINR(netLifetimeGain)}` : formatINR(netLifetimeGain)}
          </span>
          <span className={`text-[9px] block ${netLifetimeReturnPct >= 0 ? 'text-emerald-400/80' : 'text-rose-400/80'}`}>
            {netLifetimeReturnPct >= 0 ? `+${netLifetimeReturnPct.toFixed(2)}%` : `${netLifetimeReturnPct.toFixed(2)}%`}
          </span>
        </div>

        <div className="bg-white/[0.02] rounded-lg p-2.5 border border-white/[0.06]">
          <span className="text-[10px] text-[#efedfd99] block">{t('రికార్డ్ అయిన రోజులు (Days)', 'Recorded Days')}</span>
          <span className="text-xs sm:text-sm font-bold text-[#ba9cff] font-mono">
            {t(`${daysData.length} రోజులు`, `${daysData.length} Days`)}
          </span>
          <span className="text-[9px] text-[#efedfd99] block">{t('డైలీ సెషన్‌ల చరిత్ర', 'Daily Session History')}</span>
        </div>
      </div>

      {/* Collapsible Explanatory Guide */}
      {showGuide && (
        <div className="mb-4 p-3.5 rounded-lg bg-[#9382ff]/5 border border-[#ba9cff]/20 text-xs text-[#efedfdb3] space-y-2 animate-fadeIn">
          <div className="flex items-center gap-2 font-bold text-[#ba9cff]">
            <Info className="w-4 h-4" />
            <span>{t('ఈ గ్రాఫ్‌ను ఎలా అర్థం చేసుకోవాలి? (How to Read This Equity Trajectory)', 'How to Read This Equity Trajectory')}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] leading-relaxed pt-1">
            <div className="space-y-1.5">
              <p>
                <strong className="text-[#ba9cff]">{t('Violet Line (Net Equity):', 'Violet Line (Net Equity):')}</strong>{' '}
                {t('మీ మొత్తం పోర్ట్‌ఫోలియో అసలు విలువ. ఎక్స్ఛేంజ్ ఛార్జీలు, పన్నులు అన్నీ పోను మీ చేతిలో నికరంగా మిగిలిన మొత్తం (క్యాష్ + షేర్ల విలువ).', 'Your total net portfolio value (liquid cash + holdings) after statutory charges and taxes.')}
              </p>
            </div>
            <div className="space-y-1.5">
              <p>
                <strong className="text-emerald-400">{t('రిస్క్ మేనేజ్‌మెంట్:', 'Risk Management:')}</strong>{' '}
                {t('1:2 రిస్క్-రివార్డ్ క్రమశిక్షణతో కూడిన రక్షణ.', 'Protected with strict 1:2 risk-reward and stop-loss guardrails.')}
              </p>
            </div>
          </div>
        </div>
      )}

      {points.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-center text-[#efedfd99] bg-white/[0.02] rounded-xl border border-white/[0.06] my-4">
          <TrendingUp className="w-10 h-10 text-[#9382ff]/50 mb-2" />
          <p className="text-sm font-semibold text-[#f4f0ff]">{t('చరిత్ర లేదు (No Performance History Yet)', 'No Performance History Yet')}</p>
          <p className="text-xs text-[#efedfd99] mt-1 max-w-sm">
            {t('రోజువారీ మార్కెట్ సెషన్‌లు పూర్తయిన తర్వాత మీ పోర్ట్‌ఫోలియో గ్రోత్ కర్వ్ ఇక్కడ కనిపిస్తుంది.', 'Your portfolio equity growth curve will appear here after daily market sessions are recorded.')}
          </p>
        </div>
      ) : (
        <>
          {/* SVG Interactive Chart Container */}
          <div 
            className="w-full h-56 sm:h-64 relative select-none pt-2 cursor-crosshair"
            onMouseLeave={() => setHoveredIndex(null)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relativeX = (e.clientX - rect.left) / rect.width;
              const targetIndex = Math.min(
                points.length - 1, 
                Math.max(0, Math.round(relativeX * (points.length - 1)))
              );
              setHoveredIndex(targetIndex);
            }}
            onTouchMove={(e) => {
              if (e.touches.length > 0) {
                const rect = e.currentTarget.getBoundingClientRect();
                const relativeX = (e.touches[0].clientX - rect.left) / rect.width;
                const targetIndex = Math.min(
                  points.length - 1, 
                  Math.max(0, Math.round(relativeX * (points.length - 1)))
                );
                setHoveredIndex(targetIndex);
              }
            }}
          >
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full overflow-visible">
              <defs>
                <linearGradient id="equityGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.35" />
                  <stop offset="60%" stopColor="#06B6D4" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Area Fill */}
              <path d={areaPath} fill="url(#equityGrad)" />

              {/* Net Equity Curve */}
              <path
                d={netPath}
                fill="none"
                stroke="#9382ff"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Day Nodes on SVG */}
              {points.map((p) => {
                const isSelected = activePoint && activePoint.day_number === p.day_number;
                const fill = p.net_pnl > 0 ? '#10B981' : p.net_pnl < 0 ? '#F43F5E' : '#ba9cff';

                return (
                  <g key={p.day_number}>
                    {isSelected && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r="4"
                        fill={fill}
                        opacity="0.4"
                        className="animate-ping"
                      />
                    )}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isSelected ? 2.5 : 1.6}
                      fill={fill}
                      stroke="#0F172A"
                      strokeWidth="0.6"
                    />
                  </g>
                );
              })}

              {/* Active Hover Tracking Vertical Line */}
              {activePoint && (
                <g>
                  <line
                    x1={activePoint.x}
                    y1="0"
                    x2={activePoint.x}
                    y2="100"
                    stroke="rgba(186, 156, 255, 0.45)"
                    strokeDasharray="1,1"
                    strokeWidth="0.5"
                  />
                </g>
              )}
            </svg>

            {/* Floating Hover-Only Interactive Tooltip */}
            {activePoint && (
              <div 
                className="absolute top-2 pointer-events-none z-20 transition-all duration-150 ease-out"
                style={{
                  left: `${Math.min(75, Math.max(10, activePoint.x))}%`,
                  transform: 'translateX(-50%)'
                }}
              >
                <div className="bg-[#060314]/95 border border-white/[0.12] rounded-lg p-2.5 shadow-2xl backdrop-blur-md min-w-[210px] text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-1">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#ba9cff]" />
                      <span className="font-semibold text-[#f4f0ff]">Day {activePoint.day_number}</span>
                      <span className="text-[10px] text-[#efedfd99]">({activePoint.date})</span>
                    </div>
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase ${
                      activePoint.discipline_status === 'TARGET_HIT' 
                        ? 'bg-emerald-500/15 text-emerald-400' 
                        : activePoint.discipline_status === 'CAPITAL_PRESERVED' 
                        ? 'bg-[#9382ff]/15 text-[#ba9cff]' 
                        : 'bg-white/[0.05] text-[#efedfd99]'
                    }`}>
                      {activePoint.discipline_status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#efedfd99]">{t('మొత్తం విలువ (Net Equity):', 'Net Equity:')}</span>
                    <span className="font-semibold text-[#ba9cff] font-mono">
                      {formatINR(activePoint.equity)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#efedfd99]">{t('ఆ రోజు నికర ఫలితం (Net PnL):', 'Day Net PnL:')}</span>
                    <span className={`font-semibold font-mono ${
                      activePoint.net_pnl > 0 ? 'text-emerald-400' : activePoint.net_pnl < 0 ? 'text-rose-400' : 'text-[#efedfd99]'
                    }`}>
                      {activePoint.net_pnl > 0 ? `+${formatINR(activePoint.net_pnl)}` : activePoint.net_pnl < 0 ? formatINR(activePoint.net_pnl) : '₹0.00 (Standby)'}
                    </span>
                  </div>

                  {activePoint.stocks_traded && activePoint.stocks_traded !== 'None (Standby)' && activePoint.stocks_traded !== 'None' && (
                    <div className="text-[10px] text-[#efedfdb3] flex items-center gap-1">
                      <span className="text-[#efedfd99]">{t('ట్రేడెడ్ స్టాక్స్:', 'Traded Stocks:')}</span>
                      <span className="font-medium text-[#ba9cff]">{activePoint.stocks_traded}</span>
                    </div>
                  )}

                  {activePoint.ai_decision_summary && (
                    <div className="text-[10px] text-[#efedfd99] italic bg-white/[0.03] p-1.5 rounded border border-white/[0.06] leading-snug">
                      {activePoint.ai_decision_summary}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* X-Axis Timeline Milestones */}
          <div className="flex items-center justify-between text-[10px] font-mono text-[#efedfd99] pt-3 px-2 border-t border-white/[0.06] mt-1">
            <span>Day {points[0].day_number}</span>
            {points.length > 2 && <span>Day {points[Math.floor(points.length / 2)].day_number}</span>}
            <span>Day {points[points.length - 1].day_number}</span>
          </div>
        </>
      )}

      {/* Chart Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-3 mt-2 border-t border-white/[0.06] text-[#efedfd99]">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ba9cff]" />
            <span className="text-[#efedfdb3] font-medium">Net Portfolio Equity</span>
          </div>
        </div>

        <div className="text-[11px] text-slate-500 flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Non-Bypassable Risk Controls Active</span>
        </div>
      </div>
    </GlassCard>
  );
};
