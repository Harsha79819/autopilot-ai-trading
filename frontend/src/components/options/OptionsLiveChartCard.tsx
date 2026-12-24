import React, { useEffect, useMemo, useState } from 'react';
import { BarChart2, RefreshCw, ShoppingBag } from 'lucide-react';
import { api } from '../../services/api';
import { OptionsChartCandle, OptionsChartResponse } from '../../types';
import { useLanguage } from '../../context/LanguageContext';

export interface ManualOptionOrderInput {
  symbol: string;
  underlying: string;
  strike_price: number;
  option_type: 'CE' | 'PE';
  expiry_date?: string;
  lot_size?: number;
}

interface OptionsLiveChartCardProps {
  underlying: string;
  lotSize?: number;
  expiryDate?: string;
  cashBalance?: number;
  hasOpenPosition?: boolean;
  activeStrike?: number;
  activeOptionType?: 'CE' | 'PE';
  activeSymbol?: string;
  actionLoading?: boolean;
  onQuickBuy?: (order: ManualOptionOrderInput) => void;
}

type SeriesMode = 'SPOT' | 'CE' | 'PE';
type ChartType = 'candles' | 'area';

/**
 * Interactive Options Candlestick & Area Chart showing Today's Day Low, Current Buy Price,
 * Day High / Projected Max, and Buy Zone BEFORE placing an option trade.
 */
export const OptionsLiveChartCard: React.FC<OptionsLiveChartCardProps> = ({
  underlying,
  lotSize,
  expiryDate,
  cashBalance,
  hasOpenPosition = false,
  activeStrike,
  activeOptionType,
  activeSymbol,
  actionLoading = false,
  onQuickBuy,
}) => {
  const { t } = useLanguage();
  const [timeframe, setTimeframe] = useState<'1m' | '5m' | '15m'>('5m');
  const [seriesMode, setSeriesMode] = useState<SeriesMode>(activeOptionType || 'CE');
  const [chartType, setChartType] = useState<ChartType>('candles');
  const [lockToPosition, setLockToPosition] = useState<boolean>(true);
  const [data, setData] = useState<OptionsChartResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showGuide, setShowGuide] = useState<boolean>(false);

  const effectiveStrike = lockToPosition && activeStrike ? activeStrike : undefined;

  useEffect(() => {
    if (activeStrike && activeOptionType) {
      setLockToPosition(true);
      setSeriesMode(activeOptionType);
    }
  }, [activeStrike, activeOptionType, underlying]);

  const inFlightRef = React.useRef<boolean>(false);

  const loadChart = async (sym: string, tf: '1m' | '5m' | '15m', strike?: number) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await api.getOptionsChart(sym, tf, strike);
      setData(res);
    } catch (err) {
      console.error('Options chart fetch failed:', err);
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading((prev) => (data?.underlying === underlying ? prev : true));
    setHoveredIdx(null);
    loadChart(underlying, timeframe, effectiveStrike);
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadChart(underlying, timeframe, effectiveStrike);
    }, 10000);
    return () => clearInterval(id);
  }, [underlying, timeframe, effectiveStrike]);

  const seriesCandles = useMemo(() => {
    if (!data?.candles) return [];
    return data.candles.map((c: OptionsChartCandle) => {
      if (seriesMode === 'CE') {
        return { timestamp: c.timestamp, open: c.ce_open, high: c.ce_high, low: c.ce_low, close: c.ce_close };
      }
      if (seriesMode === 'PE') {
        return { timestamp: c.timestamp, open: c.pe_open, high: c.pe_high, low: c.pe_low, close: c.pe_close };
      }
      return { timestamp: c.timestamp, open: c.open, high: c.high, low: c.low, close: c.close };
    });
  }, [data, seriesMode]);

  const { minVal, maxVal, span } = useMemo(() => {
    if (seriesCandles.length === 0) return { minVal: 0, maxVal: 100, span: 100 };
    const lows = seriesCandles.map((c) => c.low);
    const highs = seriesCandles.map((c) => c.high);
    const lo = Math.min(...lows);
    const hi = Math.max(...highs);
    const pad = Math.max((hi - lo) * 0.08, lo * 0.002, 0.25);
    return { minVal: lo - pad, maxVal: hi + pad, span: hi - lo + 2 * pad || 1 };
  }, [seriesCandles]);

  const activeRange = useMemo(() => {
    if (!data) return null;
    if (seriesMode === 'CE') {
      return {
        label: data.ce_summary.symbol,
        dayOpen: data.ce_summary.day_open,
        dayLow: data.ce_summary.day_low,
        current: data.ce_summary.current,
        dayHigh: data.ce_summary.day_high,
        projectedMax: data.ce_summary.projected_max,
        stopLoss: data.ce_summary.stop_loss,
      };
    }
    if (seriesMode === 'PE') {
      return {
        label: data.pe_summary.symbol,
        dayOpen: data.pe_summary.day_open,
        dayLow: data.pe_summary.day_low,
        current: data.pe_summary.current,
        dayHigh: data.pe_summary.day_high,
        projectedMax: data.pe_summary.projected_max,
        stopLoss: data.pe_summary.stop_loss,
      };
    }
    return {
      label: `${data.underlying} SPOT`,
      dayOpen: undefined as number | undefined,
      dayLow: data.spot_day_low,
      current: data.spot_current,
      dayHigh: data.spot_day_high,
      projectedMax: data.spot_day_high,
      stopLoss: null as number | null,
    };
  }, [data, seriesMode]);

  const rangePositionPct = useMemo(() => {
    if (!activeRange) return 50;
    const width = Math.max(activeRange.dayHigh - activeRange.dayLow, 0.01);
    return Math.round(Math.max(0, Math.min(100, ((activeRange.current - activeRange.dayLow) / width) * 100)));
  }, [activeRange]);

  const hoveredCandle = hoveredIdx !== null ? seriesCandles[hoveredIdx] : seriesCandles[seriesCandles.length - 1];

  // SVG dimensions
  const width = 640;
  const height = 210;
  const padX = 12;
  const padY = 14;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const toY = (val: number) => padY + ((maxVal - val) / span) * plotH;

  const linePath = useMemo(() => {
    if (seriesCandles.length === 0) return '';
    return seriesCandles
      .map((c, idx) => {
        const x = padX + ((idx + 0.5) / seriesCandles.length) * plotW;
        const y = toY(c.close);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [seriesCandles, maxVal, span]);

  const areaPath = useMemo(() => {
    if (!linePath || seriesCandles.length === 0) return '';
    const lastX = padX + ((seriesCandles.length - 0.5) / seriesCandles.length) * plotW;
    const firstX = padX + (0.5 / seriesCandles.length) * plotW;
    return `${linePath} L${lastX.toFixed(1)},${(height - padY).toFixed(1)} L${firstX.toFixed(1)},${(height - padY).toFixed(1)} Z`;
  }, [linePath, seriesCandles]);

  const formatTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
    } catch {
      return '';
    }
  };

  if (loading && !data) {
    return (
      <div className="p-6 flex items-center justify-center text-xs text-slate-400">
        <RefreshCw className="w-4 h-4 animate-spin mr-2 text-cyan-400" />
        {t('ఆప్షన్ క్యాండిల్ చార్ట్ లోడ్ అవుతోంది...', 'Loading Live Option Candlestick Chart...')}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Controls Row: Spot vs Call (CE) vs Put (PE), Candles vs Area, Timeframe */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 bg-slate-950/90 p-1 rounded-xl border border-slate-800 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setSeriesMode('CE')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                seriesMode === 'CE' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              {data?.chart_strike ?? data?.atm_strike ?? ''} CE
            </button>
            <button
              type="button"
              onClick={() => setSeriesMode('PE')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                seriesMode === 'PE' ? 'bg-rose-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              {data?.chart_strike ?? data?.atm_strike ?? ''} PE
            </button>
            <button
              type="button"
              onClick={() => setSeriesMode('SPOT')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                seriesMode === 'SPOT' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              {data?.underlying || underlying} Spot
            </button>
          </div>

          {activeStrike && (
            <button
              type="button"
              onClick={() => setLockToPosition((prev) => !prev)}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                lockToPosition
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
              }`}
              title={t('మీ ఓపెన్ పొజిషన్ స్ట్రైక్ మరియు లైవ్ ATM మధ్య మారండి', 'Toggle between your Open Position strike and current live ATM strike')}
            >
              {lockToPosition
                ? `🔒 ${activeSymbol || `${underlying}${activeStrike}${activeOptionType || ''}`}`
                : `ATM ${data?.atm_strike || ''}`}
            </button>
          )}

          {data?.is_synthetic && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
              {t('సిమ్యులేటెడ్ క్యాండిల్స్', 'Simulated Fallback')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5 bg-slate-950/90 p-1 rounded-xl border border-slate-800 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setChartType('candles')}
              className={`px-2 py-1 rounded-lg cursor-pointer ${chartType === 'candles' ? 'bg-indigo-600 text-white' : 'text-slate-400'}`}
            >
              Candles
            </button>
            <button
              type="button"
              onClick={() => setChartType('area')}
              className={`px-2 py-1 rounded-lg cursor-pointer ${chartType === 'area' ? 'bg-indigo-600 text-white' : 'text-slate-400'}`}
            >
              Graph
            </button>
          </div>

          <div className="flex items-center gap-0.5 bg-slate-950/90 p-1 rounded-xl border border-slate-800 text-[10px] font-mono font-bold">
            {(['1m', '5m', '15m'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2 py-1 rounded-lg cursor-pointer ${
                  timeframe === tf ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40' : 'text-slate-400'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            aria-label="Candle chart analysis guide"
            title={t('క్యాండిల్ చార్ట్ & బై జోన్ అనాలిసిస్ వివరణ', 'Candle Chart & Buy Zone Analysis Guide')}
            className={`w-6 h-6 rounded-full border text-xs font-black flex items-center justify-center transition cursor-pointer ${
              showGuide
                ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-md shadow-cyan-500/30'
                : 'bg-cyan-500/15 text-cyan-300 border-cyan-400/50 hover:bg-cyan-500/30'
            }`}
          >
            !
          </button>
        </div>
      </div>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-slate-900 border border-cyan-500/40 shadow-2xl p-4 sm:p-5 space-y-4 text-slate-200 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-cyan-500 text-slate-950 font-black text-xs flex items-center justify-center">
                  !
                </span>
                <h3 className="text-sm font-bold text-white">
                  {t('క్యాండిల్ చార్ట్ & బై జోన్ విజువల్ గైడ్', 'Candle Chart & Buy Zone Visual Guide')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
              >
                ✕ {t('మూసివేయి', 'Close')}
              </button>
            </div>

            {/* 1. Visual Green vs Red Candle SVG */}
            <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 space-y-2">
              <div className="text-xs font-bold text-cyan-300">
                1. {t('క్యాండిల్ ఎలా చదవాలి? (Green vs Red Candle)', 'How to Read a Candle (Green vs Red)')}
              </div>
              <svg viewBox="0 0 420 135" className="w-full h-32">
                {/* Green Bullish Candle */}
                <g transform="translate(20, 10)">
                  <line x1="55" y1="10" x2="55" y2="105" stroke="#10B981" strokeWidth="2.5" />
                  <rect x="40" y="30" width="30" height="50" rx="3" fill="#10B981" />
                  <text x="82" y="16" fill="#94a3b8" fontSize="9.5" fontFamily="sans-serif">High (గరిష్టం)</text>
                  <text x="82" y="36" fill="#34d399" fontSize="9.5" fontWeight="bold" fontFamily="sans-serif">Close ↑ (లాభం)</text>
                  <text x="82" y="80" fill="#cbd5e1" fontSize="9.5" fontFamily="sans-serif">Open</text>
                  <text x="82" y="106" fill="#94a3b8" fontSize="9.5" fontFamily="sans-serif">Low (కనిష్టం)</text>
                  <text x="55" y="122" textAnchor="middle" fill="#10B981" fontSize="10" fontWeight="bold">
                    GREEN = ధర పెరిగింది
                  </text>
                </g>

                {/* Divider */}
                <line x1="210" y1="12" x2="210" y2="122" stroke="#1e293b" strokeWidth="1" strokeDasharray="3 3" />

                {/* Red Bearish Candle */}
                <g transform="translate(225, 10)">
                  <line x1="55" y1="10" x2="55" y2="105" stroke="#F43F5E" strokeWidth="2.5" />
                  <rect x="40" y="30" width="30" height="50" rx="3" fill="#F43F5E" />
                  <text x="82" y="16" fill="#94a3b8" fontSize="9.5" fontFamily="sans-serif">High (గరిష్టం)</text>
                  <text x="82" y="36" fill="#cbd5e1" fontSize="9.5" fontFamily="sans-serif">Open</text>
                  <text x="82" y="80" fill="#fb7185" fontSize="9.5" fontWeight="bold" fontFamily="sans-serif">Close ↓ (తగ్గింది)</text>
                  <text x="82" y="106" fill="#94a3b8" fontSize="9.5" fontFamily="sans-serif">Low (కనిష్టం)</text>
                  <text x="55" y="122" textAnchor="middle" fill="#F43F5E" fontSize="10" fontWeight="bold">
                    RED = ధర తగ్గింది
                  </text>
                </g>
              </svg>
            </div>

            {/* 2. Visual Buy Zone vs Peak Caution Bar */}
            <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 space-y-2">
              <div className="text-xs font-bold text-emerald-300">
                2. {t('ఎక్కడ కొంటుంది? ఎక్కడ ఆగుతుంది? (Buy Zone Map)', 'Where AutoPilot Buys vs Waits')}
              </div>
              <svg viewBox="0 0 420 92" className="w-full h-24">
                <defs>
                  <linearGradient id="guideZoneGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#10B981" />
                    <stop offset="45%" stopColor="#06B6D4" />
                    <stop offset="70%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#F43F5E" />
                  </linearGradient>
                </defs>
                <text x="12" y="18" fill="#34d399" fontSize="10" fontWeight="bold">0% Day Low</text>
                <text x="200" y="18" textAnchor="middle" fill="#22d3ee" fontSize="10">45% Pullback</text>
                <text x="408" y="18" textAnchor="end" fill="#fb7185" fontSize="10" fontWeight="bold">100% Day High</text>
                <rect x="12" y="25" width="396" height="14" rx="7" fill="url(#guideZoneGrad)" />
                {/* Dip Buy Marker */}
                <path d="M90,42 L84,52 L96,52 Z" fill="#10B981" />
                <text x="90" y="66" textAnchor="middle" fill="#34d399" fontSize="10" fontWeight="bold">
                  ✓ BUY DIP (0–45%)
                </text>
                <text x="90" y="80" textAnchor="middle" fill="#94a3b8" fontSize="8.5">
                  తక్కువ ధర + గ్రీన్ బౌన్స్
                </text>
                {/* Peak Avoid Marker */}
                <path d="M350,42 L344,52 L356,52 Z" fill="#F43F5E" />
                <text x="350" y="66" textAnchor="middle" fill="#fb7185" fontSize="10" fontWeight="bold">
                  ✕ AVOID PEAK (65%+)
                </text>
                <text x="350" y="80" textAnchor="middle" fill="#94a3b8" fontSize="8.5">
                  హై ప్రైస్‌లో కొనదు (ఆగుతుంది)
                </text>
              </svg>
            </div>

            {/* 3. Visual CE vs PE Trend Alignment */}
            <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 space-y-2">
              <div className="text-xs font-bold text-amber-300">
                3. {t('CE vs PE దిశ (ట్రెండ్ రూల్)', 'CE vs PE Direction Rule')}
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2">
                  <span className="text-lg">📈</span>
                  <div>
                    <div className="font-bold text-emerald-300">Market UP (+) → BUY CE</div>
                    <div className="text-[10px] text-slate-400">
                      {t('గ్రీన్ మార్కెట్‌లో CE మాత్రమే', 'Only CE when market is rising')}
                    </div>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 flex items-center gap-2">
                  <span className="text-lg">📉</span>
                  <div>
                    <div className="font-bold text-rose-300">Market DOWN (-) → BUY PE</div>
                    <div className="text-[10px] text-slate-400">
                      {t('రెడ్ మార్కెట్‌లో PE మాత్రమే', 'Only PE when market is falling')}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Before-You-Buy Day Low / Current Buy Price / Day High & Projected Max Strip */}
      {activeRange && (
        <div className="bg-slate-950/75 border border-slate-800/80 rounded-xl p-3 space-y-2">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-slate-900/90 rounded-lg p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400 uppercase">{t('ఈ రోజు కనిష్టం (Low)', 'Day Low')}</div>
              <div className="text-xs sm:text-sm font-mono font-bold text-rose-300">
                ₹{activeRange.dayLow.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="bg-indigo-950/40 rounded-lg p-2 border border-indigo-500/40">
              <div className="text-[10px] text-indigo-300 uppercase">{t('ప్రస్తుత కొనుగోలు ధర', 'Current Price')}</div>
              <div className="text-xs sm:text-sm font-mono font-black text-white">
                ₹{activeRange.current.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                {typeof activeRange.dayOpen === 'number' && (
                  <span className="block text-[9px] font-normal text-slate-300">
                    {t('ప్రారంభం:', 'Start:')} ₹{activeRange.dayOpen.toFixed(2)}
                  </span>
                )}
              </div>
            </div>
            <div className="bg-slate-900/90 rounded-lg p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400 uppercase">
                {seriesMode === 'SPOT' ? t('ఈ రోజు గరిష్టం (High)', 'Day High') : t('గరిష్ట అంచనా (+18%)', 'Day High / Target (+18%)')}
              </div>
              <div className="text-xs sm:text-sm font-mono font-bold text-emerald-300">
                ₹{activeRange.dayHigh.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                {seriesMode !== 'SPOT' && (
                  <span className="block text-[9px] text-emerald-400/90">Target: ₹{activeRange.projectedMax.toFixed(2)}</span>
                )}
              </div>
            </div>
          </div>

          {/* Visual Range Position Meter */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-400">
                {activeRange.label} • {t('రోజు రేంజ్‌లో స్థానం:', 'Intraday Range Position:')} <strong className="text-white">{rangePositionPct}%</strong>
              </span>
              <span className={`font-bold px-2 py-0.5 rounded-full ${
                rangePositionPct <= 35
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : rangePositionPct >= 75
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-cyan-500/20 text-cyan-300'
              }`}>
                {rangePositionPct <= 35
                  ? t('తక్కువ ధర జోన్ (Good Dip)', 'Near Day Low (Dip Zone)')
                  : rangePositionPct >= 75
                  ? t('గరిష్ట ధర దగ్గర (Caution)', 'Near Day High (Wait Dip)')
                  : t('మధ్యస్థ రేంజ్ (Momentum)', 'Mid Range (Active)')}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 relative overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-cyan-500 to-amber-500 rounded-full"
                style={{ width: `${Math.max(6, rangePositionPct)}%` }}
              />
            </div>
          </div>

          {/* 1-Click Manual Buy Bar (shown when viewing CE or PE contract) */}
          {onQuickBuy && data && seriesMode !== 'SPOT' && (
            <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-slate-300 font-mono flex flex-wrap items-center gap-x-3 gap-y-0.5">
                {lotSize && (
                  <span>
                    {t('1 లాట్:', '1 Lot:')} <strong className="text-white">₹{(activeRange.current * lotSize).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong>
                  </span>
                )}
                {activeRange.stopLoss !== null && (
                  <span className="text-rose-300">SL: ₹{activeRange.stopLoss.toFixed(2)}</span>
                )}
                <span className="text-emerald-300">TP: ₹{activeRange.projectedMax.toFixed(2)}</span>
              </div>

              <button
                type="button"
                disabled={
                  actionLoading ||
                  hasOpenPosition ||
                  (typeof cashBalance === 'number' && typeof lotSize === 'number' && cashBalance < activeRange.current * lotSize + 25)
                }
                onClick={() =>
                  onQuickBuy({
                    symbol: activeRange.label,
                    underlying: data.underlying,
                    strike_price: data.chart_strike ?? data.atm_strike,
                    option_type: seriesMode,
                    expiry_date: expiryDate,
                    lot_size: lotSize,
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  rangePositionPct <= 35
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/40'
                    : rangePositionPct >= 75
                    ? 'bg-amber-600 hover:bg-amber-500 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                {hasOpenPosition
                  ? t('1 పొజిషన్ ఓపెన్‌లో ఉంది', '1 Position Open')
                  : typeof cashBalance === 'number' && typeof lotSize === 'number' && cashBalance < activeRange.current * lotSize + 25
                  ? t('క్యాష్ సరిపోదు', 'Low Cash')
                  : rangePositionPct <= 35
                  ? t(`డిప్ లో BUY ${activeRange.label} @ ₹${activeRange.current.toFixed(2)}`, `BUY DIP ${activeRange.label} @ ₹${activeRange.current.toFixed(2)}`)
                  : t(`BUY 1 LOT ${activeRange.label} @ ₹${activeRange.current.toFixed(2)}`, `BUY 1 LOT ${activeRange.label} @ ₹${activeRange.current.toFixed(2)}`)}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Selected / Hovered OHLC Bar */}
      {hoveredCandle && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800/70 text-[10px] font-mono text-slate-300">
          <span className="text-cyan-300 font-bold">{formatTime(hoveredCandle.timestamp)} IST</span>
          <span>O: <strong className="text-white">₹{hoveredCandle.open.toFixed(2)}</strong></span>
          <span>H: <strong className="text-emerald-400">₹{hoveredCandle.high.toFixed(2)}</strong></span>
          <span>L: <strong className="text-rose-400">₹{hoveredCandle.low.toFixed(2)}</strong></span>
          <span>C: <strong className="text-white">₹{hoveredCandle.close.toFixed(2)}</strong></span>
        </div>
      )}

      {/* Responsive SVG Candlestick / Area Chart */}
      <div className="w-full bg-slate-950/80 border border-slate-800 rounded-xl p-2 overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 sm:h-56 select-none touch-pan-y">
          <defs>
            <linearGradient id="optChartArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={seriesMode === 'PE' ? '#F43F5E' : '#10B981'} stopOpacity="0.35" />
              <stop offset="100%" stopColor={seriesMode === 'PE' ? '#F43F5E' : '#10B981'} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines */}
          {[0.2, 0.5, 0.8].map((frac) => {
            const y = padY + frac * plotH;
            const priceLabel = (maxVal - frac * span).toFixed(seriesMode === 'SPOT' ? 0 : 2);
            return (
              <g key={frac}>
                <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
                <text x={width - padX - 2} y={y - 3} textAnchor="end" fill="#64748b" fontSize="9" fontFamily="monospace">
                  ₹{priceLabel}
                </text>
              </g>
            );
          })}

          {chartType === 'area' ? (
            <>
              <path d={areaPath} fill="url(#optChartArea)" />
              <path
                d={linePath}
                fill="none"
                stroke={seriesMode === 'PE' ? '#FB7185' : seriesMode === 'CE' ? '#34D399' : '#22D3EE'}
                strokeWidth="2.2"
              />
            </>
          ) : (
            seriesCandles.map((c, idx) => {
              const slotW = plotW / Math.max(seriesCandles.length, 1);
              const cx = padX + (idx + 0.5) * slotW;
              const candleW = Math.max(3, Math.min(10, slotW * 0.62));
              const isBull = c.close >= c.open;
              const color = isBull ? '#10B981' : '#F43F5E';
              const yHigh = toY(c.high);
              const yLow = toY(c.low);
              const yOpen = toY(c.open);
              const yClose = toY(c.close);
              const bodyTop = Math.min(yOpen, yClose);
              const bodyH = Math.max(2, Math.abs(yClose - yOpen));
              return (
                <g
                  key={idx}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onClick={() => setHoveredIdx(idx)}
                  className="cursor-pointer"
                >
                  <line x1={cx} y1={yHigh} x2={cx} y2={yLow} stroke={color} strokeWidth="1.3" />
                  <rect
                    x={cx - candleW / 2}
                    y={bodyTop}
                    width={candleW}
                    height={bodyH}
                    rx="1"
                    fill={color}
                    opacity={hoveredIdx === idx ? 1 : 0.88}
                  />
                </g>
              );
            })
          )}
        </svg>
      </div>
    </div>
  );
};
