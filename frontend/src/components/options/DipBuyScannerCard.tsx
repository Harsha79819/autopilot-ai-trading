import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, ShoppingBag, Sparkles, TrendingUp, BarChart2, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';
import { DipOptionPick, OptionsDipPicksResponse } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { ManualOptionOrderInput } from './OptionsLiveChartCard';

interface DipBuyScannerCardProps {
  cashBalance: number;
  hasOpenPosition: boolean;
  actionLoading: boolean;
  onQuickBuy: (order: ManualOptionOrderInput) => void;
  onInspectChart: (underlying: string) => void;
}

type FilterTab = 'DIPS' | 'ALL' | 'CE' | 'PE';

/**
 * Least-Price Dip Scanner: ranks all 8 active F&O stocks & indices by how close
 * their ATM CE/PE option premiums are to Today's Day Low, with 1-Click Manual Buy.
 */
export const DipBuyScannerCard: React.FC<DipBuyScannerCardProps> = ({
  cashBalance,
  hasOpenPosition,
  actionLoading,
  onQuickBuy,
  onInspectChart,
}) => {
  const { t } = useLanguage();
  const [data, setData] = useState<OptionsDipPicksResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [filter, setFilter] = useState<FilterTab>('DIPS');

  const loadPicks = async () => {
    try {
      const res = await api.getOptionsDipPicks('5m');
      setData(res);
    } catch (err) {
      console.error('Dip picks fetch failed:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPicks();
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadPicks();
    }, 25000);
    return () => clearInterval(id);
  }, []);

  const filteredPicks = useMemo(() => {
    const picks = data?.picks || [];
    if (filter === 'CE') return picks.filter((p) => p.option_type === 'CE');
    if (filter === 'PE') return picks.filter((p) => p.option_type === 'PE');
    if (filter === 'DIPS') {
      const dips = picks.filter((p) => p.range_pct <= 55);
      return dips.length > 0 ? dips : picks;
    }
    return picks;
  }, [data, filter]);

  const displayedPicks = filteredPicks.slice(0, 8);

  const getZoneBadge = (pick: DipOptionPick) => {
    if (pick.dip_zone === 'LEAST_DIP_BUY') {
      return {
        label: t(`తక్కువ ధర (${pick.range_pct}%)`, `LEAST PRICE • ${pick.range_pct}%`),
        cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      };
    }
    if (pick.dip_zone === 'VALUE_PULLBACK') {
      return {
        label: t(`మంచి డిప్ (${pick.range_pct}%)`, `VALUE DIP • ${pick.range_pct}%`),
        cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
      };
    }
    if (pick.dip_zone === 'PEAK_CAUTION') {
      return {
        label: t(`గరిష్టం దగ్గర (${pick.range_pct}%)`, `NEAR PEAK • ${pick.range_pct}%`),
        cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      };
    }
    return {
      label: t(`మిడ్ రేంజ్ (${pick.range_pct}%)`, `MID RANGE • ${pick.range_pct}%`),
      cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    };
  };

  if (loading && !data) {
    return (
      <div className="p-5 flex items-center justify-center text-xs text-slate-400">
        <RefreshCw className="w-4 h-4 animate-spin mr-2 text-emerald-400" />
        {t('అన్ని స్టాక్స్ కనిష్ట ధరలు స్కాన్ అవుతున్నాయి...', 'Scanning Least-Price Dip Setups across all 8 stocks...')}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Info Strip explaining AutoPilot + Manual Least-Price Strategy */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-950/25 border border-emerald-500/25 rounded-xl px-3 py-2 text-[11px] text-emerald-200/90">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            {t(
              'AutoPilot కూడా ఈ రోజు కనిష్ట ధర (Day Low) దగ్గర బౌన్స్ అయ్యే ఆప్షన్లను ముందుగా ఎంచుకుంటుంది & Day High (>75%) దగ్గర కొనదు.',
              'AutoPilot prioritizes Least-Price dips near Day Low and skips stretched contracts near Day High (>75%). You can also Manual Buy 1-Click below.'
            )}
          </span>
        </div>
        {data?.generated_at_ist && (
          <span className="text-[10px] font-mono text-slate-400 shrink-0">{data.generated_at_ist}</span>
        )}
      </div>

      {/* Filter Pills + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-slate-950/90 p-1 rounded-xl border border-slate-800 text-[11px] font-bold">
          {([
            { id: 'DIPS', label: t('బెస్ట్ డిప్స్ (≤55%)', 'Best Dips') },
            { id: 'ALL', label: t('అన్నీ', 'All 16') },
            { id: 'CE', label: 'Calls (CE)' },
            { id: 'PE', label: 'Puts (PE)' },
          ] as { id: FilterTab; label: string }[]).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                filter === tab.id ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setLoading(true);
            loadPicks();
          }}
          className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-[11px] font-bold text-slate-300 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
          {t('రీఫ్రెష్', 'Refresh')}
        </button>
      </div>

      {/* Grid of Best Dip Picks */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {displayedPicks.map((pick) => {
          const badge = getZoneBadge(pick);
          const totalNeeded = pick.lot_cost + 25;
          const canAfford = cashBalance >= totalNeeded;
          const btnDisabled = actionLoading || hasOpenPosition || !canAfford;

          return (
            <div
              key={pick.symbol}
              className={`rounded-xl border p-3.5 space-y-2.5 transition ${
                pick.dip_zone === 'LEAST_DIP_BUY'
                  ? 'bg-emerald-950/15 border-emerald-500/35'
                  : pick.dip_zone === 'PEAK_CAUTION'
                  ? 'bg-slate-950/60 border-rose-500/20 opacity-85'
                  : 'bg-slate-950/70 border-slate-800'
              }`}
            >
              {/* Top Row: Symbol + Type + Zone Pill */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-black font-mono text-white">{pick.symbol}</span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        pick.option_type === 'CE' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {pick.option_type}
                    </span>
                    {typeof pick.rise_chance_pct === 'number' && (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                          pick.candle_verdict === 'STRONG_RISE_SETUP'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : pick.candle_verdict === 'MODERATE_BOUNCE'
                            ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {pick.candle_verdict === 'STRONG_RISE_SETUP'
                          ? t(`📈 పెరిగే ఛాన్స్: ${pick.rise_chance_pct}%`, `📈 Rise Chance: ${pick.rise_chance_pct}%`)
                          : pick.candle_verdict === 'MODERATE_BOUNCE'
                          ? t(`↗ బౌన్స్ ఛాన్స్: ${pick.rise_chance_pct}%`, `↗ Bounce: ${pick.rise_chance_pct}%`)
                          : t(`⚠ వెయిట్ (${pick.rise_chance_pct}%)`, `⚠ Weak (${pick.rise_chance_pct}%)`)}
                      </span>
                    )}
                    {pick.is_bouncing && pick.dip_zone !== 'PEAK_CAUTION' && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 flex items-center gap-0.5">
                        <TrendingUp className="w-3 h-3" /> Bounce ↑
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                    {pick.underlying} Spot: ₹{pick.spot_price.toLocaleString('en-IN')} (
                    <span className={pick.spot_change_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {pick.spot_change_pct >= 0 ? `+${pick.spot_change_pct}%` : `${pick.spot_change_pct}%`}
                    </span>
                    )
                  </div>
                </div>

                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>

              {/* 4-Stage Price Journey: Start (Open) -> Peak (High) -> Least (Low) -> Current Now */}
              <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] font-mono">
                <div className="bg-slate-900/90 rounded-lg py-1.5 px-1 border border-slate-800/80">
                  <div className="text-[9px] text-slate-400">{t('ప్రారంభం', 'Start (Open)')}</div>
                  <div className="font-bold text-slate-200">₹{pick.day_open.toFixed(2)}</div>
                  <div className="text-[8px] text-slate-500">{t('ఓపెన్ ధర', 'Day Start')}</div>
                </div>
                <div className="bg-slate-900/90 rounded-lg py-1.5 px-1 border border-slate-800/80">
                  <div className="text-[9px] text-slate-400">{t('ఎంత పెరిగింది', 'Peak (High)')}</div>
                  <div className="font-bold text-emerald-300">₹{pick.day_high.toFixed(2)}</div>
                  <div className="text-[8px] text-emerald-400/90">
                    {pick.high_vs_open_pct >= 0 ? `+${pick.high_vs_open_pct.toFixed(0)}%` : `${pick.high_vs_open_pct.toFixed(0)}%`}
                  </div>
                </div>
                <div className="bg-rose-950/25 rounded-lg py-1.5 px-1 border border-rose-500/25">
                  <div className="text-[9px] text-rose-300">{t('అతి తక్కువ', 'Least (Low)')}</div>
                  <div className="font-bold text-rose-300">₹{pick.day_low.toFixed(2)}</div>
                  <div className="text-[8px] text-rose-400/90">
                    {pick.low_vs_open_pct >= 0 ? `+${pick.low_vs_open_pct.toFixed(0)}%` : `${pick.low_vs_open_pct.toFixed(0)}%`}
                  </div>
                </div>
                <div className="bg-indigo-950/45 rounded-lg py-1.5 px-1 border border-indigo-500/40">
                  <div className="text-[9px] text-indigo-300">{t('ప్రస్తుతం', 'Current')}</div>
                  <div className="font-black text-white">₹{pick.current_premium.toFixed(2)}</div>
                  <div className={`text-[8px] ${pick.from_open_pct >= 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {pick.from_open_pct >= 0 ? `+${pick.from_open_pct.toFixed(0)}%` : `${pick.from_open_pct.toFixed(0)}%`}
                  </div>
                </div>
              </div>

              {/* Range Bar */}
              <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-cyan-500 to-rose-500 rounded-full"
                  style={{ width: `${Math.max(6, pick.range_pct)}%` }}
                />
              </div>

              {/* Margin + Target/SL + Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="text-[10px] text-slate-400 font-mono">
                  <div>
                    {t('1 లాట్', '1 Lot')} ({pick.lot_size}):{' '}
                    <strong className={canAfford ? 'text-white' : 'text-rose-400'}>
                      ₹{pick.lot_cost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </strong>
                  </div>
                  <div className="text-[9px]">
                    <span className="text-rose-400">SL ₹{pick.stop_loss_premium.toFixed(2)}</span> •{' '}
                    <span className="text-emerald-400">TP ₹{pick.target_premium.toFixed(2)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onInspectChart(pick.underlying)}
                    className="px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-bold text-cyan-300 flex items-center gap-1 cursor-pointer"
                    title={t('ఈ స్టాక్ చార్ట్ చూడండి', 'Inspect Live Chart')}
                  >
                    <BarChart2 className="w-3 h-3" />
                    {t('చార్ట్', 'Chart')}
                  </button>

                  <button
                    type="button"
                    disabled={btnDisabled}
                    onClick={() =>
                      onQuickBuy({
                        symbol: pick.symbol,
                        underlying: pick.underlying,
                        strike_price: pick.strike_price,
                        option_type: pick.option_type,
                        expiry_date: pick.expiry_date,
                        lot_size: pick.lot_size,
                      })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      pick.dip_zone === 'PEAK_CAUTION'
                        ? 'bg-amber-700 hover:bg-amber-600 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow'
                    }`}
                  >
                    {pick.dip_zone === 'PEAK_CAUTION' ? (
                      <AlertTriangle className="w-3 h-3" />
                    ) : (
                      <ShoppingBag className="w-3 h-3" />
                    )}
                    {hasOpenPosition
                      ? t('1 ఓపెన్ ఉంది', 'Open Active')
                      : !canAfford
                      ? t('క్యాష్ లేదు', 'Low Cash')
                      : t('BUY 1 LOT', 'BUY 1 LOT')}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
