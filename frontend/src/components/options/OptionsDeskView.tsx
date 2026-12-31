import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Zap,
  ShieldCheck,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Clock,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  Scale,
  Sparkles,
  Info,
  DollarSign,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Play,
  Square,
  Cpu,
  Receipt,
  Download,
  FileArchive,
  FileSpreadsheet,
  X,
  BarChart2,
  Lock,
  Anchor,
  Trophy,
  StickyNote
} from 'lucide-react';
import { api } from '../../services/api';
import { exportTradeLogPdf } from '../../utils/pdfReport';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  OptionChainResponse,
  OptionAISignal,
  OptionsPortfolio,
  OptionsComparisonResponse,
  OptionStrikeItem,
  UnderlyingInfo,
  PCRMaxPainData,
  ReflectTradeNote
} from '../../types';
import { TradeNoteModal } from '../journal/TradeNoteModal';
import { PCRMaxPainBar } from './PCRMaxPainBar';
import { HedgedSpreadCard } from './HedgedSpreadCard';
import { CompoundingChallengeWidget } from './CompoundingChallengeWidget';
import { CapitalVaultManager } from './CapitalVaultManager';
import { TradeReplayModal } from './TradeReplayModal';
import { BrokerBridgeModal } from './BrokerBridgeModal';
import { TaxAndChargesModal } from './TaxAndChargesModal';
import { MobileOptionsChainCard } from './MobileOptionsChainCard';
import { OptionsLiveChartCard, ManualOptionOrderInput } from './OptionsLiveChartCard';
import { DipBuyScannerCard } from './DipBuyScannerCard';
import { AiThinkingView } from './AiThinkingView';
import { CollapsibleSection } from '../common/CollapsibleSection';

const OPT_PORTFOLIO_CACHE_KEY = 'autopilot_options_portfolio_cache';
const OPT_COMPARISON_CACHE_KEY = 'autopilot_options_comparison_cache';
const OPT_CHAIN_CACHE_KEY = 'autopilot_options_chain_cache';
const OPT_TAB_ORDER_KEY = 'autopilot_options_desk_tab_order_v1';

type DeskTabId = 'chart' | 'scanner' | 'chain' | 'trades' | 'vault' | 'pcr' | 'spreads' | 'challenge' | 'telemetry' | 'thinking';
const DEFAULT_DESK_TAB_ORDER: DeskTabId[] = [
  'chart',
  'thinking',
  'scanner',
  'chain',
  'trades',
  'vault',
  'pcr',
  'spreads',
  'challenge',
  'telemetry',
];

function readSavedTabOrder(): DeskTabId[] {
  const saved = readCachedJson<string[]>(OPT_TAB_ORDER_KEY);
  if (!Array.isArray(saved)) return DEFAULT_DESK_TAB_ORDER;
  const valid = new Set<string>(DEFAULT_DESK_TAB_ORDER);
  const deduped: DeskTabId[] = [];
  for (const id of saved) {
    if (valid.has(id) && !deduped.includes(id as DeskTabId)) {
      deduped.push(id as DeskTabId);
    }
  }
  for (const id of DEFAULT_DESK_TAB_ORDER) {
    if (!deduped.includes(id)) deduped.push(id);
  }
  return deduped;
}

function readCachedJson<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCachedJson(key: string, value: unknown): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {}
}

export const OptionsDeskView: React.FC = () => {
  const { user } = useAuth();
  const isOwnerDemo = user?.email === 'demo@autopilot.ai';
  const { language, t } = useLanguage();
  const [selectedUnderlying, setSelectedUnderlying] = useState<string>('NIFTY');
  const [deskTabOrder, setDeskTabOrder] = useState<DeskTabId[]>(() => readSavedTabOrder());
  const [activeDeskTab, setActiveDeskTab] = useState<DeskTabId>(() => readSavedTabOrder()[0] ?? 'chart');
  const deskTabBarRef = useRef<HTMLDivElement | null>(null);

  const handleSelectDeskTab = useCallback((tabId: DeskTabId) => {
    setActiveDeskTab(tabId);
    setDeskTabOrder((prev) => {
      const next = [tabId, ...prev.filter((id) => id !== tabId)];
      writeCachedJson(OPT_TAB_ORDER_KEY, next);
      return next;
    });
    if (deskTabBarRef.current) {
      deskTabBarRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
  }, []);
  const [tradeSearch, setTradeSearch] = useState<string>('');
  const [tradeOutcomeFilter, setTradeOutcomeFilter] = useState<'ALL' | 'PROFIT' | 'LOSS'>('ALL');
  const [tradeDateFilter, setTradeDateFilter] = useState<string>('');
  const [underlyings, setUnderlyings] = useState<UnderlyingInfo[]>([]);
  const [chain, setChain] = useState<OptionChainResponse | null>(() => readCachedJson<OptionChainResponse>(OPT_CHAIN_CACHE_KEY));
  const [signal, setSignal] = useState<OptionAISignal | null>(null);
  const [portfolio, setPortfolio] = useState<OptionsPortfolio | null>(() => readCachedJson<OptionsPortfolio>(OPT_PORTFOLIO_CACHE_KEY));
  const [comparison, setComparison] = useState<OptionsComparisonResponse | null>(() => readCachedJson<OptionsComparisonResponse>(OPT_COMPARISON_CACHE_KEY));
  const [pcrData, setPcrData] = useState<PCRMaxPainData | null>(null);
  const [loading, setLoading] = useState<boolean>(() => !readCachedJson<OptionChainResponse>(OPT_CHAIN_CACHE_KEY));
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [showRulesGuide, setShowRulesGuide] = useState<boolean>(false);
  const [orderFeedback, setOrderFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isBrokerModalOpen, setIsBrokerModalOpen] = useState<boolean>(false);
  const [isTaxModalOpen, setIsTaxModalOpen] = useState<boolean>(false);
  const [selectedReplayTradeId, setSelectedReplayTradeId] = useState<number | null>(null);
  const [tradeNotesMap, setTradeNotesMap] = useState<Record<string, ReflectTradeNote>>({});
  const [noteModalTarget, setNoteModalTarget] = useState<{ id: number; symbol: string } | null>(null);
  const [isWeeklyArchiveModalOpen, setIsWeeklyArchiveModalOpen] = useState<boolean>(false);
  const [weeklyArchives, setWeeklyArchives] = useState<Array<{ week: string; filename: string; trade_count: number; file_size_kb: number; modified_at: string }>>([]);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [isScrolledPastHero, setIsScrolledPastHero] = useState<boolean>(false);
  const [dismissedTickerPosId, setDismissedTickerPosId] = useState<number | null>(null);
  const isFetchingRef = useRef<boolean>(false);
  const activeUnderlyingRef = useRef<string>(selectedUnderlying);

  useEffect(() => {
    const onScroll = () => setIsScrolledPastHero(window.scrollY > 280);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleOpenWeeklyArchives = async () => {
    setIsWeeklyArchiveModalOpen(true);
    try {
      const data = await api.getOptionsAuditWeeks();
      setWeeklyArchives(data.archives || []);
    } catch (err) {
      console.error('Failed to load weekly archives:', err);
    }
  };

  const handleDownloadFullCsv = async () => {
    try {
      setIsDownloading(true);
      await api.downloadOptionsAuditCsv();
    } catch (err) {
      console.error('Failed to download full CSV:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDownloadWeek = async (week: string) => {
    try {
      await api.downloadOptionsAuditWeek(week);
    } catch (err) {
      console.error(`Failed to download week ${week}:`, err);
    }
  };

  const fetchUnderlyings = async () => {
    try {
      const data = await api.getOptionsUnderlyings();
      setUnderlyings(data);
    } catch (err) {
      console.error('Error fetching underlyings:', err);
    }
  };

  const fetchData = async (underlyingSymbol?: string, force: boolean = false) => {
    const sym = underlyingSymbol || activeUnderlyingRef.current;
    if (isFetchingRef.current && !force) return;
    isFetchingRef.current = true;
    try {
      // Fetch and render Option Chain immediately so UI never blocks on slower portfolio/analytics calls
      const chainPromise = api.getOptionsChain(sym).then((chainData) => {
        if (activeUnderlyingRef.current === sym) {
          setChain(chainData);
          if (sym === 'NIFTY') writeCachedJson(OPT_CHAIN_CACHE_KEY, chainData);
          setLoading(false);
        }
        return chainData;
      });

      const portfolioPromise = api.getOptionsPortfolio().then((portData) => {
        setPortfolio(portData);
        writeCachedJson(OPT_PORTFOLIO_CACHE_KEY, portData);
        return portData;
      });

      const results = await Promise.allSettled([
        chainPromise,
        api.getOptionsSignal(sym),
        portfolioPromise,
        api.getOptionsComparison(),
        api.getPCRMaxPain(sym)
      ]);

      if (activeUnderlyingRef.current !== sym) return;
      if (results[1].status === 'fulfilled') setSignal(results[1].value);
      if (results[3].status === 'fulfilled') {
        setComparison(results[3].value);
        writeCachedJson(OPT_COMPARISON_CACHE_KEY, results[3].value);
      }
      if (results[4].status === 'fulfilled' && results[4].value) setPcrData(results[4].value);
    } catch (err: any) {
      console.error('Error fetching options data:', err);
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUnderlyings();
    api.getTradeNotes({ scope: 'OPTIONS' })
      .then((res) => setTradeNotesMap(res.notes_map || {}))
      .catch(() => {});
  }, []);

  const hasOpenPosition = Boolean(portfolio?.open_positions && portfolio.open_positions.length > 0);
  const syncedPositionIdRef = useRef<number | null>(null);
  const portfolioInFlightRef = useRef<boolean>(false);
  const [livePrediction, setLivePrediction] = useState<{ direction: 'UP' | 'DOWN' | 'SIDEWAYS'; confidence: number } | null>(null);

  // Fast independent 3s Live Guardian Monitor poll (never blocked by slow PCR/Comparison calls)
  useEffect(() => {
    const pollFast = async () => {
      if (portfolioInFlightRef.current) return;
      portfolioInFlightRef.current = true;
      try {
        const portData = await api.getOptionsPortfolio();
        setPortfolio(portData);
        writeCachedJson(OPT_PORTFOLIO_CACHE_KEY, portData);
      } catch {
        // ignore transient errors
      } finally {
        portfolioInFlightRef.current = false;
      }
    };
    const fastMs = hasOpenPosition ? 6000 : 20000;
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      pollFast();
    }, fastMs);
    return () => clearInterval(id);
  }, [hasOpenPosition]);

  useEffect(() => {
    const openPos = portfolio?.open_positions && portfolio.open_positions.length > 0
      ? portfolio.open_positions[0]
      : null;
    if (!openPos) {
      setLivePrediction(null);
      return;
    }
    let cancelled = false;
    const computePred = async () => {
      try {
        const ch = await api.getOptionsChart(openPos.underlying, '5m', openPos.strike_price);
        if (cancelled || !ch?.candles || ch.candles.length < 2) return;
        const recent = ch.candles.slice(-4);
        const isCE = openPos.option_type === 'CE';
        let green = 0;
        for (const c of recent) {
          const o = isCE ? c.ce_open : c.pe_open;
          const cl = isCE ? c.ce_close : c.pe_close;
          if (cl >= o) green += 1;
        }
        const last = recent[recent.length - 1];
        const prev = recent[recent.length - 2];
        const lastCl = isCE ? last.ce_close : last.pe_close;
        const prevCl = isCE ? prev.ce_close : prev.pe_close;
        const lastLo = isCE ? last.ce_low : last.pe_low;
        const prevLo = isCE ? prev.ce_low : prev.pe_low;
        const trendAligned = isCE ? ch.spot_change_pct >= 0 : ch.spot_change_pct <= 0;

        let score = 40;
        if (lastCl >= (isCE ? last.ce_open : last.pe_open)) score += 16;
        if (lastCl > prevCl) score += 14;
        if (lastLo >= prevLo) score += 10;
        if (green >= 2) score += 8;
        if (trendAligned) score += 8;
        else score -= 12;

        const conf = Math.max(15, Math.min(92, score));
        const direction: 'UP' | 'DOWN' | 'SIDEWAYS' = conf >= 58 ? 'UP' : conf <= 42 ? 'DOWN' : 'SIDEWAYS';
        setLivePrediction({ direction, confidence: conf });
      } catch {
        // ignore transient errors
      }
    };
    computePred();
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      computePred();
    }, 20000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [portfolio?.open_positions?.[0]?.id, portfolio?.open_positions?.[0]?.underlying, portfolio?.open_positions?.[0]?.strike_price]);

  useEffect(() => {
    const openPos = portfolio?.open_positions && portfolio.open_positions.length > 0
      ? portfolio.open_positions[0]
      : null;
    if (openPos && openPos.id !== syncedPositionIdRef.current) {
      syncedPositionIdRef.current = openPos.id;
      if (openPos.underlying && openPos.underlying !== selectedUnderlying) {
        activeUnderlyingRef.current = openPos.underlying;
        setSelectedUnderlying(openPos.underlying);
      }
    } else if (!openPos) {
      syncedPositionIdRef.current = null;
    }
  }, [portfolio?.open_positions, selectedUnderlying]);

  useEffect(() => {
    activeUnderlyingRef.current = selectedUnderlying;
    fetchData(selectedUnderlying, true);
    const pollMs = hasOpenPosition ? 20000 : 45000;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchData(selectedUnderlying, false);
    }, pollMs);
    return () => clearInterval(interval);
  }, [selectedUnderlying, hasOpenPosition]);

  const handleSelectUnderlying = (sym: string) => {
    if (sym === selectedUnderlying) return;
    activeUnderlyingRef.current = sym;
    setSelectedUnderlying(sym);
  };

  const executeManualOptionBuy = async (order: ManualOptionOrderInput) => {
    const expiry = order.expiry_date || chain?.expiry_date;
    if (!expiry) return;

    setActionLoading(true);
    setOrderFeedback(null);
    try {
      const res = await api.placeOptionOrder({
        symbol: order.symbol,
        underlying: order.underlying,
        strike_price: order.strike_price,
        option_type: order.option_type,
        expiry_date: expiry,
        quantity: order.lot_size,
      });
      setOrderFeedback({
        type: 'success',
        message: res.message || t(
          `${order.symbol} 1 లాట్ ఆర్డర్ విజయవంతంగా ఎగ్జిక్యూట్ అయ్యింది!`,
          `Successfully executed 1 lot of ${order.symbol}!`
        )
      });
      await fetchData(order.underlying);
    } catch (err: any) {
      setOrderFeedback({
        type: 'error',
        message: err.message || t(
          'ఆర్డర్ ఎగ్జిక్యూషన్‌లో సమస్య ఎదురైంది.',
          'Error executing option order.'
        )
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleBuy = async (item: OptionStrikeItem, type: 'CE' | 'PE') => {
    const greeks = type === 'CE' ? item.ce : item.pe;
    if (!chain) return;

    await executeManualOptionBuy({
      symbol: greeks.symbol,
      underlying: chain.underlying,
      strike_price: item.strike,
      option_type: type,
      expiry_date: chain.expiry_date,
      lot_size: chain.lot_size,
    });
  };

  const [holdNowTs, setHoldNowTs] = useState<number>(() => Date.now());
  const [holdLoading, setHoldLoading] = useState<boolean>(false);
  const [showAiLiveScreen, setShowAiLiveScreen] = useState<boolean>(false);

  useEffect(() => {
    const heldPos = (portfolio?.open_positions || []).find((p) => p.hold_until);
    const resumeAt = portfolio?.autopilot_live_status?.resume_at;
    if (!heldPos?.hold_until && !resumeAt) return;
    const timer = window.setInterval(() => setHoldNowTs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [portfolio?.open_positions, portfolio?.autopilot_live_status?.resume_at]);

  const handleToggleHold = async (positionId: number, currentlyHeld: boolean, addOneMin: boolean = false) => {
    setHoldLoading(true);
    setOrderFeedback(null);
    try {
      const res = await api.holdOptionPosition(positionId, addOneMin ? 1 : currentlyHeld ? 0 : 5, addOneMin);
      setHoldNowTs(Date.now());
      setPortfolio((prev) =>
        prev
          ? {
              ...prev,
              open_positions: (prev.open_positions || []).map((p) =>
                p.id === positionId
                  ? { ...p, hold_until: res.hold_until, hold_remaining_seconds: res.hold_remaining_seconds }
                  : p
              ),
            }
          : prev
      );
      setOrderFeedback({
        type: 'success',
        message: addOneMin
          ? t('+1 నిమిషం హోల్డ్ పెంచబడింది (గరిష్టం 15m).', 'Added +1 min to hold (max 15m).')
          : currentlyHeld
          ? t('హోల్డ్ రద్దు చేయబడింది — ఆటో-ప్రొటెక్షన్ మళ్ళీ ఆన్ అయింది.', 'Hold released — auto-exit protection resumed.')
          : t('5 నిమిషాలు హోల్డ్‌లో పెట్టబడింది (ఆటో-SL తాత్కాలికంగా ఆగింది).', 'Position held for 5 minutes (auto-exit paused; 15:10 EOD still active).'),
      });
    } catch (err: any) {
      setOrderFeedback({
        type: 'error',
        message: err.message || t('హోల్డ్ చేయడం సాధ్యం కాలేదు.', 'Failed to update hold state.'),
      });
    } finally {
      setHoldLoading(false);
    }
  };

  const handleSquareOff = async (positionId: number) => {
    setActionLoading(true);
    setOrderFeedback(null);
    try {
      const res = await api.squareOffOption(positionId);
      setPortfolio((prev) =>
        prev
          ? {
              ...prev,
              open_positions: (prev.open_positions || []).filter((p) => p.id !== positionId),
            }
          : prev
      );
      setOrderFeedback({
        type: 'success',
        message: res.message || t(
          'పొజిషన్ విజయవంతంగా స్క్వేర్-ఆఫ్ చేయబడింది.',
          'Position successfully squared off.'
        )
      });
      await fetchData(selectedUnderlying, false);
    } catch (err: any) {
      setOrderFeedback({
        type: 'error',
        message: err.message || t(
          'స్క్వేర్-ఆఫ్ చేయడంలో సమస్య ఎదురైంది.',
          'Error squaring off position.'
        )
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleAutopilot = async () => {
    setActionLoading(true);
    try {
      const res = await api.toggleOptionsAutopilot();
      setPortfolio(prev => prev ? { ...prev, is_autopilot_enabled: res.is_autopilot_enabled } : null);
      setOrderFeedback({
        type: 'success',
        message: t(
          `ఆప్షన్స్ ఆటోపైలట్ మోడ్ ${res.is_autopilot_enabled ? 'ఆన్ చేయబడింది' : 'ఆఫ్ చేయబడింది'}.`,
          `Options AutoPilot mode is now ${res.is_autopilot_enabled ? 'ENABLED' : 'DISABLED'}.`
        )
      });
    } catch (err: any) {
      setOrderFeedback({
        type: 'error',
        message: err.message || 'Failed to toggle autopilot'
      });
    } finally {
      setActionLoading(false);
    }
  };

  if (loading && !chain) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[450px] p-6 text-slate-400">
        <RefreshCw className="w-8 h-8 animate-spin text-amber-500 mb-3" />
        <p className="text-sm font-medium">
          {t('లైవ్ ఆప్షన్ చైన్ & గ్రీక్స్ లోడ్ అవుతున్నాయి...', 'Loading Live Option Chain & Greeks...')}
        </p>
      </div>
    );
  }

  const activePosition = portfolio?.open_positions && portfolio.open_positions.length > 0
    ? portfolio.open_positions[0]
    : null;

  return (
    <div className="relative w-full max-w-full">
      <div className="reflect-eclipse-halo" />
      <div className="reflect-eclipse-ring" />
      <div className="relative z-10 rounded-2xl border border-white/[0.08] bg-[#060314]/80 backdrop-blur-xl p-4 sm:p-6 space-y-6 sm:space-y-8 pb-16 overflow-x-hidden">
      {/* 1. Reflect Monochrome Header Banner & Statutory Safeguard */}
      <div className="border-b border-white/[0.06] pb-4 sm:pb-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
          <div className="w-full">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h1 className="text-lg sm:text-xl md:text-2xl font-black text-white tracking-tight flex flex-wrap items-center gap-2">
                {chain?.underlying_name || chain?.underlying || 'NIFTY 50'} {t('ఆప్షన్స్ ట్రేడింగ్ డెస్క్', 'Options Trading Desk')}
                <span className="hidden sm:inline text-xs font-normal text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded">
                  {t('(చిన్న & పెద్ద అన్ని స్టాక్స్)', '(Multi-Asset Stock & Index Options)')}
                </span>
              </h1>

              {/* Prominent Auto-Buy Option ON / OFF Switch directly on the Trading Desk header */}
              <button
                type="button"
                onClick={handleToggleAutopilot}
                disabled={actionLoading}
                className={`w-full sm:w-auto px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center justify-between sm:justify-center gap-2.5 cursor-pointer border shadow-md ${
                  portfolio?.is_autopilot_enabled
                    ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border-emerald-400/50 shadow-emerald-950/40'
                    : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border-rose-500/40'
                }`}
                title={t('ఆప్షన్స్ ఆటో-బై ఆన్ లేదా ఆఫ్ చేయండి', 'Turn Auto-Buy Options ON or OFF')}
              >
                <span className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${
                    portfolio?.is_autopilot_enabled ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
                  }`} />
                  <span>{t('ఆటో-బై ఆప్షన్:', 'Auto-Buy Option:')}</span>
                </span>
                <span className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-black ${
                  portfolio?.is_autopilot_enabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-rose-500/30 text-rose-200'
                }`}>
                  {portfolio?.is_autopilot_enabled ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>

            <p className="hidden sm:block text-xs md:text-sm text-slate-300 mt-1.5">
              {t(
                'సెబీ 93% నష్టాల నివారణకు -20% కఠినమైన స్టాప్ లాస్ మరియు 15:10 IST స్క్వేర్-ఆఫ్ తో రక్షించబడిన నిబంధనలు.',
                'Enforces SEBI top-7% investor rules: Strict -20% Stop-Loss, trailing gains, and mandatory 15:10 IST square-off against Theta decay.'
              )}
            </p>
          </div>

          <div className="w-full lg:w-auto flex items-center justify-between lg:justify-end gap-3 bg-slate-900/90 border border-slate-700/60 p-3 sm:p-3.5 rounded-xl shrink-0">
            <div className="text-right">
              <div className="text-xs text-slate-400 font-medium">{chain?.underlying} SPOT</div>
              <div className="text-lg font-black text-white font-mono flex items-center justify-end gap-1.5">
                {chain?.spot_price ? chain.spot_price.toLocaleString('en-IN') : '24,150.00'}
                <span className={`text-xs px-1.5 py-0.5 rounded ${
                  (chain?.change_pct || 0) >= 0 ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                }`}>
                  {(chain?.change_pct || 0) >= 0 ? `+${chain?.change_pct}%` : `${chain?.change_pct}%`}
                </span>
              </div>
            </div>
            <div className="h-8 w-px bg-slate-700 mx-1" />
            <div>
              <div className="text-xs text-slate-400">{t('ఎక్స్‌పైరీ', 'EXPIRY')}</div>
              <div className="text-xs font-bold text-amber-300 font-mono bg-amber-500/10 px-2 py-1 rounded border border-amber-500/30">
                {chain?.expiry_date || 'WEEKLY'}
              </div>
            </div>
          </div>
        </div>

        {/* Feedback alert */}
        {orderFeedback && (
          <div className={`mt-4 p-3 rounded-xl border flex items-center justify-between text-xs font-medium ${
            orderFeedback.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
          }`}>
            <div className="flex items-center gap-2">
              {orderFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-400" />
              )}
              <span>{orderFeedback.message}</span>
            </div>
            <button
              onClick={() => setOrderFeedback(null)}
              className="text-slate-400 hover:text-white px-2 py-0.5 text-xs"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* 2. Multi-Underlying Asset Selector Bar (Moved to top per request — Drives Chart, Day Low/High, PCR & Option Chain) */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 sm:p-3.5 shadow">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-amber-400" />
            {t('స్టాక్ లేదా ఇండెక్స్ ఎంచుకోండి:', 'Select Underlying Asset (Index / Stock):')}
          </span>
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            {t('చిన్న & పెద్ద అన్ని స్టాక్స్ ఆప్షన్స్ చైన్లు', 'All large & mid-cap F&O options chains available')}
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto touch-scroll no-scrollbar py-1">
          {underlyings.map((u) => {
            const isSelected = selectedUnderlying === u.symbol;
            return (
              <button
                key={u.symbol}
                type="button"
                onClick={() => handleSelectUnderlying(u.symbol)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400 shadow-md ring-1 ring-amber-400/50'
                    : 'bg-slate-950/60 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
                }`}
              >
                <span>{u.symbol}</span>
                <span className="text-[11px] font-mono text-slate-300">₹{u.spot_price.toLocaleString('en-IN')}</span>
                <span className={`text-[10px] px-1 py-0.2 rounded font-mono ${
                  u.change_pct >= 0 ? 'text-emerald-400 bg-emerald-500/10' : 'text-rose-400 bg-rose-500/10'
                }`}>
                  {u.change_pct >= 0 ? `+${u.change_pct}%` : `${u.change_pct}%`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Top Metric Cards (Virtual Cash Balance & Live Account Metrics) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {/* Cash Balance */}
        <div className="reflect-card rounded-xl p-3 sm:p-4 min-w-0">
          <div className="text-xs text-slate-400 font-medium">
            {isOwnerDemo ? t('వర్చువల్ క్యాష్ బ్యాలెన్స్', 'Virtual Cash Balance') : t('క్యాష్ బ్యాలెన్స్', 'Available Cash Balance')}
          </div>
          <div className="text-xl md:text-2xl font-bold font-mono text-white mt-1">
            {portfolio ? (
              `₹${portfolio.cash_balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
            ) : (
              <span className="inline-block h-6 w-24 rounded bg-slate-800 animate-pulse align-middle" />
            )}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
            <span>{t('ప్రారంభం: ₹5,000', 'Initial: ₹5,000')}</span>
            <span className="text-emerald-400 font-medium">{t('100% సేఫ్ మోడ్', 'Safe Mode')}</span>
          </div>
        </div>

        {/* Realized P&L */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
              <span>{t('రియలైజ్డ్ లాభనష్టాలు (P&L)', 'Realized P&L')}</span>
              <button
                type="button"
                onClick={() => setIsTaxModalOpen(true)}
                className="text-[10px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 cursor-pointer bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/30"
                title={t('పన్నులు & కట్‌ఆఫ్స్ చూడండి', 'View Taxes & Levies')}
              >
                <Receipt className="w-3 h-3" />
                <span>{t('పన్నులు', 'Taxes')}</span>
              </button>
            </div>
            <div className={`text-xl md:text-2xl font-bold font-mono mt-1 ${
              (portfolio?.realized_pnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}>
              {portfolio ? (
                `${portfolio.realized_pnl >= 0 ? '+' : ''}₹${portfolio.realized_pnl.toFixed(2)}`
              ) : (
                <span className="inline-block h-6 w-20 rounded bg-slate-800 animate-pulse align-middle" />
              )}
            </div>
          </div>
          <div className="text-[11px] text-slate-500 mt-2 flex items-center justify-between pt-1 border-t border-slate-800/80">
            <span>{t('విన్ రేట్:', 'Win Rate:')} {portfolio?.win_rate_pct ?? 0}%</span>
            <span className="text-rose-400 font-mono font-medium">
              {t('ఫీజులు:', 'Levies:')} -₹{(portfolio?.total_fees ?? 0).toFixed(0)}
            </span>
          </div>
        </div>

        {/* Active Position */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow">
          <div className="text-xs text-slate-400 font-medium">
            {t('సక్రియ కాంట్రాక్ట్ (Active Contract)', 'Active 1-Lot Position')}
          </div>
          <div className="text-sm md:text-lg font-bold font-mono mt-1 leading-snug">
            {activePosition ? (
              <span className={activePosition.unrealized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                {activePosition.symbol} ({activePosition.unrealized_pnl >= 0 ? '+' : ''}₹{activePosition.unrealized_pnl.toFixed(2)})
              </span>
            ) : (
              <span className="text-slate-300 font-normal">{t('ఓపెన్ ట్రేడ్లు లేవు', 'No Open Positions')}</span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {activePosition ? (
              <span className="text-amber-400">{t('గరిష్ట రిస్క్: -8% SL', 'Max Risk: -8% Hard SL')}</span>
            ) : (
              <span>{t('మంచి ఆపర్చునిటీ కోసం వెయిటింగ్', 'AI Scanning Opportunities')}</span>
            )}
          </div>
        </div>

        {/* AI Market Bias */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow">
          <div className="text-xs text-slate-400 font-medium">
            {t('AI మొమెంటం సిగ్నల్', 'AI Momentum Bias')}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            <span className={`px-2 py-0.5 rounded text-xs font-bold font-mono ${
              signal?.bias === 'BULLISH'
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                : signal?.bias === 'BEARISH'
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
            }`}>
              {signal?.bias || 'NEUTRAL'}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-400 font-mono">
              {signal?.confidence_pct || 50}% {t('కాన్ఫిడెన్స్', 'Conf')}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1 truncate">
            {!signal?.recommended_type || signal.recommended_type === 'NONE'
              ? t('సైడ్‌వేస్ మార్కెట్ - తీటా డికే రిస్క్', 'Sideways - Theta Decay Risk')
              : `${signal.recommended_type} ${t('స్ట్రైక్ అనుకూలం', 'Contract Favored')}`}
          </div>
        </div>
      </div>

      {/* 2b. Live Guardian Monitor (Placed right on top of Capital Safety Vault per trader request) */}
      {activePosition ? (
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-500/40 rounded-2xl p-5 shadow-2xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 text-xs font-bold rounded animate-pulse">
                  🟢 {t('లైవ్ పొజిషన్ మానిటర్', 'LIVE GUARDIAN MONITOR')}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  {t('పరిమాణం:', 'Size:')} {activePosition.quantity} {t('షేర్లు', 'shares')}
                </span>
              </div>
              <h2 className="text-xl font-black text-white font-mono mt-1">
                {activePosition.symbol} ({activePosition.option_type === 'CE' ? 'CALL OPTION' : 'PUT OPTION'})
              </h2>
              {livePrediction && (
                <div className={`inline-flex items-center gap-1.5 mt-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                  livePrediction.direction === 'UP'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : livePrediction.direction === 'DOWN'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                }`}>
                  <span>
                    {livePrediction.direction === 'UP'
                      ? t(`📈 క్యాండిల్ అంచనా: పైకి వెళ్ళే ఛాన్స్ (${livePrediction.confidence}%)`, `📈 Candle Prediction: Likely UP (${livePrediction.confidence}%)`)
                      : livePrediction.direction === 'DOWN'
                      ? t(`📉 క్యాండిల్ అంచనా: తగ్గే అవకాశం (${livePrediction.confidence}%)`, `📉 Candle Prediction: Likely DOWN (${livePrediction.confidence}%)`)
                      : t(`⚖️ క్యాండిల్ అంచనా: సైడ్‌వేస్ (${livePrediction.confidence}%)`, `⚖️ Candle Prediction: Sideways (${livePrediction.confidence}%)`)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-xs text-slate-400">{t('లైవ్ అన్‌రియలైజ్డ్ P&L', 'Live Unrealized P&L')}</div>
                <div className={`text-2xl font-black font-mono ${
                  activePosition.unrealized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}>
                  {activePosition.unrealized_pnl >= 0 ? '+' : ''}₹{activePosition.unrealized_pnl.toFixed(2)}
                  <span className="text-xs ml-1.5 font-normal">
                    ({activePosition.unrealized_pnl_pct >= 0 ? '+' : ''}{activePosition.unrealized_pnl_pct.toFixed(1)}%)
                  </span>
                </div>
              </div>

              {activePosition.underlying !== selectedUnderlying && (
                <button
                  type="button"
                  onClick={() => handleSelectUnderlying(activePosition.underlying)}
                  className="px-3 py-2 bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/40 text-cyan-200 text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  {t('చార్ట్ చూడండి', 'View Graph')}
                </button>
              )}

              {(() => {
                const holdMs = activePosition.hold_until ? new Date(activePosition.hold_until).getTime() - holdNowTs : 0;
                const holdSecs = holdMs > 0 ? Math.ceil(holdMs / 1000) : 0;
                const isHeld = holdSecs > 0;
                const mm = Math.floor(holdSecs / 60);
                const ss = String(holdSecs % 60).padStart(2, '0');
                return (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={holdLoading || actionLoading}
                      onClick={() => handleToggleHold(activePosition.id, isHeld)}
                      title={
                        isHeld
                          ? t('హోల్డ్ ఆపడానికి క్లిక్ చేయండి', 'Click to release hold & resume auto-SL')
                          : t('ఆటో-SL ఎగ్జిట్ కాకుండా 5 నిమిషాలు హోల్డ్ చేయండి', 'Pause auto-exit (SL / TIME_DECAY) for 5 minutes')
                      }
                      className={`px-3.5 py-2 text-xs font-bold rounded-xl shadow-lg transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50 border ${
                        isHeld
                          ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/60 text-amber-200 animate-pulse'
                          : 'bg-indigo-600/25 hover:bg-indigo-600/40 border-indigo-400/50 text-indigo-200'
                      }`}
                    >
                      {isHeld ? `⏸ ${t('హోల్డ్', 'Held')} ${mm}:${ss}` : `⏸ ${t('హోల్డ్ 5m', 'Hold 5m')}`}
                    </button>
                    {isHeld && (
                      <button
                        type="button"
                        disabled={holdLoading || actionLoading}
                        onClick={() => handleToggleHold(activePosition.id, true, true)}
                        title={t('మరో 1 నిమిషం హోల్డ్ పెంచండి (గరిష్టం 15m)', 'Add +1 minute to current hold (max 15m)')}
                        className="px-2.5 py-2 text-xs font-bold rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/60 text-emerald-200 transition cursor-pointer disabled:opacity-50"
                      >
                        +1m
                      </button>
                    )}
                  </div>
                );
              })()}

              <button
                disabled={actionLoading}
                onClick={() => handleSquareOff(activePosition.id)}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-lg transition flex items-center gap-1.5 cursor-pointer"
              >
                {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                {t('స్క్వేర్-ఆఫ్ (Exit Now)', 'Square-Off (Exit Now)')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 text-xs">
            <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
              <div className="text-slate-400">{t('ఎంట్రీ ప్రీమియం', 'Entry Premium')}</div>
              <div className="text-white font-mono font-bold text-sm mt-0.5">₹{activePosition.entry_premium.toFixed(2)}</div>
              <div className="text-[11px] text-slate-500">{t('మార్జిన్:', 'Margin:')} ₹{activePosition.invested_margin.toFixed(2)}</div>
            </div>

            <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
              <div className="text-slate-400">{t('ప్రస్తుత ప్రీమియం (LTP)', 'Current LTP')}</div>
              <div className="text-white font-mono font-bold text-sm mt-0.5">₹{activePosition.current_premium.toFixed(2)}</div>
              <div className="text-[11px] text-emerald-400">{t('Angel One లైవ్ ధర', 'Live NFO Pricing')}</div>
            </div>

            <div className="bg-slate-950/60 p-3 rounded-xl border border-rose-900/40">
              <div className="text-rose-400 font-medium">{t('హార్డ్ స్టాప్ లాస్ (-8%)', 'Hard Stop Loss (-8%)')}</div>
              <div className="text-rose-300 font-mono font-bold text-sm mt-0.5">₹{activePosition.stop_loss_premium.toFixed(2)}</div>
              <div className="text-[11px] text-slate-500">{t('ఆటోమేటిక్ ఎగ్జిట్ గ్యారంటీ', 'Guaranteed Exit')}</div>
            </div>

            <div className="bg-slate-950/60 p-3 rounded-xl border border-emerald-900/40">
              <div className="text-emerald-400 font-medium">{t('టార్గెట్ 1 (+18%)', 'Target 1 (+18%)')}</div>
              <div className="text-emerald-300 font-mono font-bold text-sm mt-0.5">₹{activePosition.target_premium.toFixed(2)}</div>
              <div className="text-[11px] text-slate-500">
                {t('ట్రెయిలింగ్ SL:', 'Trailing SL:')} {activePosition.trailing_activated ? t('యాక్టివ్', 'Active') : t('వెయిటింగ్', 'Waiting')}
              </div>
            </div>
          </div>

          {/* Visual Risk:Reward Progress Bar (Exact Real-Time Rupee Math) */}
          {(() => {
            const sl = activePosition.stop_loss_premium;
            const entry = activePosition.entry_premium;
            const ltp = activePosition.current_premium;
            const target = activePosition.target_premium;
            const floor = Number((entry * 1.04).toFixed(2));
            const trailSl = activePosition.trailing_stop_premium;
            const span = Math.max(target - sl, 0.01);
            const pctPos = (v: number) => Math.max(0, Math.min(100, ((v - sl) / span) * 100));
            const ltpPos = pctPos(ltp);
            const entryPos = pctPos(entry);
            const floorPos = pctPos(floor);
            const qty = activePosition.quantity;
            const distToSlRs = (ltp - sl) * qty;
            const distToTargetRs = (target - ltp) * qty;
            const isGreen = ltp >= entry;
            return (
              <div className="mt-4 pt-3 border-t border-slate-800/70 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-rose-400">
                    SL ₹{sl.toFixed(2)}{' '}
                    <span className="text-slate-500">({distToSlRs >= 0 ? `+₹${distToSlRs.toFixed(0)} cushion` : `-₹${Math.abs(distToSlRs).toFixed(0)} past`})</span>
                  </span>
                  <span className={`font-bold ${isGreen ? 'text-emerald-300' : 'text-rose-300'}`}>
                    LTP ₹{ltp.toFixed(2)} {activePosition.trailing_activated ? `• Lock ₹${trailSl.toFixed(2)}` : ''}
                  </span>
                  <span className="text-emerald-400">
                    T1 ₹{target.toFixed(2)}{' '}
                    <span className="text-slate-500">({distToTargetRs >= 0 ? `+₹${distToTargetRs.toFixed(0)} left` : 'HIT'})</span>
                  </span>
                </div>
                <div className="relative h-2.5 w-full rounded-full bg-slate-950 border border-slate-800 overflow-visible">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${ltpPos}%`,
                      background: isGreen
                        ? 'linear-gradient(90deg, #10b981 0%, #34d399 100%)'
                        : 'linear-gradient(90deg, #f43f5e 0%, #fb7185 100%)',
                    }}
                  />
                  {/* Entry marker */}
                  <div
                    title={`Entry ₹${entry.toFixed(2)}`}
                    className="absolute top-[-3px] h-4 w-0.5 bg-slate-300/90"
                    style={{ left: `${entryPos}%` }}
                  />
                  {/* Profit Floor (+4%) marker */}
                  <div
                    title={`Profit Floor ₹${floor.toFixed(2)} (+4.0%)`}
                    className="absolute top-[-3px] h-4 w-0.5 bg-amber-400/90"
                    style={{ left: `${floorPos}%` }}
                  />
                  {/* Live LTP dot */}
                  <div
                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-white shadow-lg transition-all duration-300 ${
                      isGreen ? 'bg-emerald-400 shadow-emerald-500/50' : 'bg-rose-400 shadow-rose-500/50'
                    }`}
                    style={{ left: `${ltpPos}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                  <span>{t('SL (-8%)', 'Hard SL (-8%)')}</span>
                  <span>{t('ఎంట్రీ', 'Entry')} ₹{entry.toFixed(2)}</span>
                  <span className="text-amber-300/90">{t('ఫ్లోర్ (+4%)', 'Floor (+4%)')} ₹{floor.toFixed(2)}</span>
                  <span>{t('టార్గెట్ (+18%)', 'Target (+18%)')}</span>
                </div>
              </div>
            );
          })()}
        </div>
      ) : (
        <div className="bg-slate-900/80 border border-indigo-500/30 rounded-2xl p-4 shadow-lg space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
              <span className="inline-flex self-start sm:self-auto items-center gap-1.5 px-2.5 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-xs font-bold rounded-lg font-mono shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                🟢 {t('లైవ్ AI మానిటర్', 'LIVE AI SCANNER')}
              </span>
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                  {t('స్టాండ్‌బై: ఓపెన్ రిస్క్ లేదు (0 పొజిషన్లు)', 'Standby Mode: Zero Open Risk (0 Active Positions)')}
                  {portfolio?.autopilot_live_status?.status && (
                    <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 font-mono text-[10px] font-bold">
                      {portfolio.autopilot_live_status.status}
                    </span>
                  )}
                  {(() => {
                    const ra = portfolio?.autopilot_live_status?.resume_at;
                    if (!ra) return null;
                    const remSecs = Math.max(0, Math.ceil((new Date(ra).getTime() - holdNowTs) / 1000));
                    if (remSecs <= 0) return null;
                    const mm = Math.floor(remSecs / 60);
                    const ss = String(remSecs % 60).padStart(2, '0');
                    return (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 font-mono text-[10px] font-bold animate-pulse">
                        ⏳ {t('మళ్ళీ స్టార్ట్:', 'Resumes in')} {mm}:{ss}
                      </span>
                    );
                  })()}
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  {portfolio?.autopilot_live_status ? (
                    <>
                      <span>{portfolio.autopilot_live_status.message}</span>
                      <span className="text-slate-500 font-mono text-[10px] ml-1.5">({portfolio.autopilot_live_status.updated_at})</span>
                    </>
                  ) : (
                    t(
                      'AI స్కానర్ నిరంతరం లైవ్ NFO ఆప్షన్లను పర్యవేక్షిస్తోంది • మంచి setup రాగానే ఆటోమేటిక్‌గా కొంటుంది',
                      'AI actively scanning live NFO options • Will auto-enter once a clean setup passes all safety shields'
                    )
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => setShowAiLiveScreen((prev) => !prev)}
                className={`px-2.5 py-1 border rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  showAiLiveScreen
                    ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100'
                    : 'bg-slate-950/70 hover:bg-slate-800 border-slate-700 text-cyan-200'
                }`}
              >
                {showAiLiveScreen ? t('▲ AI స్క్రీన్ దాచు', '▲ Hide AI Screen') : t('▼ AI లైవ్ స్క్రీన్', '▼ AI Live Screen')}
              </button>
              <button
                type="button"
                onClick={() => handleSelectDeskTab('thinking')}
                className="px-2.5 py-1 bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/50 text-indigo-200 rounded-lg text-[11px] font-bold cursor-pointer transition"
              >
                🧠 {t('ఏఐ ఆలోచన', 'AI Thinking')}
              </button>
              <span className="px-2.5 py-1 bg-slate-950/70 border border-slate-800 text-slate-300 rounded-lg text-[11px] font-mono">
                🛡️ {t('-8% SL • 14:55 / 15:10 EOD', '-8% SL • 14:55 / 15:10 EOD')}
              </span>
            </div>
          </div>

          {showAiLiveScreen && (
            <div className="bg-slate-950/85 border border-cyan-500/30 rounded-xl p-3 space-y-2.5 text-[11px]">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="font-bold text-cyan-300">
                  {t('⚡ AI లైవ్ డెసిషన్ ఇంజిన్ (ప్రస్తుతం వాడుతున్న ఫీచర్లు)', '⚡ AI Live Decision Engine (Active Signals & Guards)')}
                </span>
                {typeof portfolio?.autopilot_live_status?.vix_value === 'number' && (
                  <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border ${
                    portfolio.autopilot_live_status.vix_value >= 18
                      ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  }`}>
                    India VIX: {portfolio.autopilot_live_status.vix_value.toFixed(2)} {portfolio.autopilot_live_status.vix_value >= 18 ? '(Reduced 30%)' : '(Normal)'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(portfolio?.autopilot_live_status?.active_features || [
                  'LIVE_NFO',
                  'MTF_5M_15M',
                  'VOLUME_OI',
                  'VIX_SIZING',
                  'SMC_ORDER_BLOCK',
                  'FALLING_KNIFE_SHIELD',
                  'SL_8PCT_TRAIL_2PCT',
                  'WATCHDOG_3M',
                ]).map((feat) => (
                  <span
                    key={feat}
                    className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 font-mono text-[10px]"
                  >
                    ● {feat}
                  </span>
                ))}
              </div>
              <div className="text-slate-300">
                <strong className="text-white">{t('ప్రస్తుత స్థితి:', 'Current State:')}</strong>{' '}
                {portfolio?.autopilot_live_status?.message || t('మార్కెట్ స్కాన్ చేస్తోంది...', 'Scanning market setups...')}
              </div>
              <div className="text-slate-400">
                <strong className="text-cyan-300">{t('తదుపరి చర్య:', 'What AI Does Next:')}</strong>{' '}
                {portfolio?.autopilot_live_status?.next_action || t('MTF 5m+15m + Order Block + Volume/OI అన్నీ మ్యాచ్ అయిన బెస్ట్ ఆప్షన్ ని ఆటోమేటిక్‌గా తీసుకుంటుంది.', 'Auto-selects the highest-scoring option matching MTF 5m+15m, Order Block, Volume/OI & Falling-Knife Shield.')}
              </div>
            </div>
          )}

          {(portfolio?.autopilot_live_status?.next_pick || portfolio?.autopilot_live_status?.next_action) && (
            <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
              {portfolio.autopilot_live_status.next_pick ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-amber-300 font-bold">{t('👀 తదుపరి చూస్తున్న ఆప్షన్:', '👀 Next Best Pick:')}</span>
                  <span className="font-mono font-bold text-white">{portfolio.autopilot_live_status.next_pick.symbol}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono text-[10px]">
                    {portfolio.autopilot_live_status.next_pick.strategy}
                  </span>
                  {typeof portfolio.autopilot_live_status.next_pick.confidence_pct === 'number' && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">
                      {portfolio.autopilot_live_status.next_pick.confidence_pct.toFixed(0)}% conf
                    </span>
                  )}
                  {portfolio.autopilot_live_status.next_pick.reason && (
                    <span className="text-slate-400">• {portfolio.autopilot_live_status.next_pick.reason}</span>
                  )}
                </div>
              ) : (
                <span className="text-slate-300">
                  <strong className="text-cyan-300">{t('తదుపరి చర్య:', 'Next Action:')}</strong>{' '}
                  {portfolio.autopilot_live_status.next_action}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Horizontal 1-Row Section Tabs — MRU ordered: last opened tab moves to 1st place */}
      <div
        ref={deskTabBarRef}
        className="bg-slate-950/90 border border-slate-800 rounded-2xl p-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
      >
        {(() => {
          const tabMeta: Record<DeskTabId, { id: DeskTabId; label: string; badge?: string }> = {
            chart: { id: 'chart', label: t('📊 క్యాండిల్ చార్ట్', '📊 Candle Chart'), badge: 'LIVE' },
            scanner: { id: 'scanner', label: t('✨ డిప్ స్కానర్', '✨ Dip Scanner') },
            chain: { id: 'chain', label: t('📈 ఆప్షన్ చైన్', '📈 Option Chain') },
            trades: {
              id: 'trades',
              label: t('🕒 ట్రేడ్ హిస్టరీ', '🕒 Trades'),
              badge: portfolio?.recent_trades?.length ? String(portfolio.recent_trades.length) : undefined,
            },
            vault: { id: 'vault', label: t('🔐 సేఫ్టీ వాల్ట్', '🔐 Vault') },
            pcr: { id: 'pcr', label: t('⚓ PCR / Max Pain', '⚓ PCR') },
            spreads: { id: 'spreads', label: t('🛡️ స్ప్రెడ్స్', '🛡️ Spreads') },
            challenge: { id: 'challenge', label: t('🏆 30D ఛాలెంజ్', '🏆 Challenge') },
            telemetry: { id: 'telemetry', label: t('⚖️ టెలిమెట్రీ', '⚖️ Telemetry') },
            thinking: { id: 'thinking', label: t('🧠 ఏఐ ఆలోచన', '🧠 AI Thinking') },
          };
          return deskTabOrder.map((tabId) => {
            const tab = tabMeta[tabId];
            const isActive = activeDeskTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectDeskTab(tab.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition cursor-pointer ${
                  isActive
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full ${
                    isActive ? 'bg-cyan-500/30 text-cyan-100' : 'bg-slate-800 text-slate-300'
                  }`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          });
        })()}
      </div>

      {/* 3b. Live Candlestick Chart & Intraday Low/High */}
      {activeDeskTab === 'thinking' && (
        <AiThinkingView />
      )}
      {activeDeskTab === 'chart' && (
        <div className="bg-slate-900/90 border border-cyan-500/30 rounded-2xl p-3 sm:p-4 shadow-lg">
          <OptionsLiveChartCard
            underlying={selectedUnderlying}
            lotSize={chain?.underlying === selectedUnderlying ? chain.lot_size : underlyings.find((u) => u.symbol === selectedUnderlying)?.lot_size}
            expiryDate={chain?.expiry_date}
            cashBalance={portfolio?.cash_balance}
            hasOpenPosition={Boolean(activePosition)}
            activeStrike={activePosition?.underlying === selectedUnderlying ? activePosition.strike_price : undefined}
            activeOptionType={activePosition?.underlying === selectedUnderlying ? activePosition.option_type : undefined}
            activeSymbol={activePosition?.underlying === selectedUnderlying ? activePosition.symbol : undefined}
            actionLoading={actionLoading}
            onQuickBuy={executeManualOptionBuy}
          />
        </div>
      )}

      {/* 3b-2. Least-Price Dip Buys & 1-Click Manual Buy Scanner */}
      {activeDeskTab === 'scanner' && (
        <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-3 sm:p-4 shadow-lg">
          <DipBuyScannerCard
            cashBalance={portfolio?.cash_balance ?? 0}
            hasOpenPosition={Boolean(activePosition)}
            actionLoading={actionLoading}
            onQuickBuy={executeManualOptionBuy}
            onInspectChart={(sym) => {
              handleSelectUnderlying(sym);
              setActiveDeskTab('chart');
            }}
          />
        </div>
      )}

      {/* 3c. Capital Safety Vault & PIN-Protected Desk Manager */}
      {activeDeskTab === 'vault' && (
        <div className="bg-slate-900/90 border border-amber-500/25 rounded-2xl p-3 sm:p-4 shadow-lg">
          <CapitalVaultManager onTransferComplete={() => fetchData(selectedUnderlying)} />
        </div>
      )}

      {/* 4. Institutional PCR & Max Pain Gauge */}
      {activeDeskTab === 'pcr' && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 sm:p-4 shadow-lg">
          <PCRMaxPainBar data={pcrData} loading={loading} />
        </div>
      )}

      {/* 4. Educational Guide: Why Options Rules Differ from Equity (Collapsible) */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow">
        <button
          type="button"
          onClick={() => setShowRulesGuide(prev => !prev)}
          className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-800/40 transition cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-400" />
            <span className="text-sm font-bold text-white">
              {t(
                '📖 ఆప్షన్స్ ట్రేడింగ్ రూల్స్ ఈక్విటీ కంటే ఎందుకు పూర్తిగా భిన్నంగా ఉంటాయి? (5 గోల్డెన్ రూల్స్)',
                '📖 Why Options Rules Differ from Equity Cash (The 5 Golden Rules of Options Trading)'
              )}
            </span>
          </div>
          {showRulesGuide ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
        </button>

        {showRulesGuide && (
          <div className="p-4 pt-1 border-t border-slate-800/80 text-xs text-slate-300 space-y-3 bg-slate-950/60 leading-relaxed">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-800">
                <span className="font-bold text-amber-300 block mb-1">
                  1. {t('తీటా డికే (Time Decay):', 'Theta / Time Decay:')}
                </span>
                <p>
                  {t(
                    'ఈక్విటీ షేర్ కదలకుండా ఉంటే నష్టం ఉండదు. కానీ ఆప్షన్లలో స్టాక్ కదలకుండా ఉంటే ప్రతి సెకను ప్రీమియం కరిగి ₹0 కి పడిపోతుంది.',
                    'In equity, flat stocks cause ₹0 loss. In options, a flat stock melts premium to ₹0 over time due to Theta decay.'
                  )}
                </p>
              </div>

              <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-800">
                <span className="font-bold text-indigo-300 block mb-1">
                  2. {t('ఎక్స్‌పైరీ గడువు (Expiry Deadlines):', 'Expiry Deadlines:')}
                </span>
                <p>
                  {t(
                    'ఈక్విటీని సంవత్సరాల తరబడి హోల్డ్ చేయవచ్చు. ఆప్షన్స్ ప్రతి వారం లేదా నెల గురువారం ఎక్స్‌పైర్ అయిపోతాయి.',
                    'Equity shares can be held for years. Options contracts strictly terminate on expiry Thursdays.'
                  )}
                </p>
              </div>

              <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-800">
                <span className="font-bold text-emerald-300 block mb-1">
                  3. {t('భారీ లెవరేజ్ & స్పీడ్ (High Leverage):', 'High Leverage & Speed:')}
                </span>
                <p>
                  {t(
                    'స్టాక్ లో 2% కదలిక వస్తే, ఆప్షన్ ప్రీమియం 50% నుండి 150% వరకు కొన్ని గంటల్లోనే దూసుకుపోతుంది.',
                    'A 2% stock move can generate a 50% to 150% jump in option premium within hours.'
                  )}
                </p>
              </div>

              <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-800">
                <span className="font-bold text-rose-300 block mb-1">
                  4. {t('-20% కఠినమైన స్టాప్ లాస్ (Strict Stop Loss):', 'Strict -20% Stop Loss:')}
                </span>
                <p>
                  {t(
                    'ఆప్షన్లలో "తిరిగి పెరుగుతుందిలే" అని వేచిచూడకూడదు. -20% వద్ద నష్టాన్ని కట్ చేయడం ద్వారా క్యాపిటల్ సురక్షితంగా ఉంటుంది.',
                    'Never hold losing options hoping for miracles. Cutting losses at -20% protects the ₹5,000 capital.'
                  )}
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-950/30 border border-amber-500/30 rounded-xl text-amber-200">
              <strong>5. {t('15:10 IST లోపు తప్పనిసరి స్క్వేర్-ఆఫ్:', 'Mandatory 15:10 IST Square-Off:')}</strong>{' '}
              {t(
                'సెబీ రిపోర్ట్ ప్రకారం 93% మంది నష్టపోయే ప్రధాన కారణం రాత్రికి (Overnight) హోల్డ్ చేయడం. మన ప్లాట్‌ఫామ్ 15:10 IST కి పొజిషన్ క్లోజ్ చేసి ఓవర్‌నైట్ రిస్క్‌ను నివారిస్తుంది.',
                'SEBI reports 93% of retail traders lose primarily due to overnight gap risk. Our platform auto squares off at 15:10 IST.'
              )}
            </div>
          </div>
        )}
      </div>



      {/* 5b. 30-Day ₹5,000 Capital Compounding Challenge */}
      {activeDeskTab === 'challenge' && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 sm:p-4 shadow-lg">
          <CompoundingChallengeWidget />
        </div>
      )}

      {/* 6. AI Recommendation Box */}
      {signal && signal.bias !== 'NEUTRAL' && !activePosition && (
        <div className="bg-indigo-950/30 border border-indigo-500/30 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-400 mt-0.5">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-indigo-300 uppercase tracking-wider flex items-center gap-2">
                {t('AI సూచన:', 'AI Recommendation:')} {signal.bias} SETUP ({chain?.underlying})
                <span className="text-[10px] bg-indigo-500/30 text-indigo-200 px-2 py-0.5 rounded font-mono">
                  {signal.confidence_pct}% Confidence
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">{signal.reason}</p>
            </div>
          </div>

          {chain && signal.recommended_symbol && (
            <div className="flex items-center gap-2 shrink-0">
              {(() => {
                const recStrike = chain.strikes.find(s => s.strike === signal.recommended_strike);
                if (!recStrike) return null;
                const recGreeks = signal.recommended_type === 'CE' ? recStrike.ce : recStrike.pe;
                return (
                  <button
                    disabled={actionLoading}
                    onClick={() => handleBuy(recStrike, signal.recommended_type as 'CE' | 'PE')}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-lg transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    {t('AI సిగ్నల్ ట్రేడ్ తీసుకోండి:', 'Execute AI Signal:')} {signal.recommended_symbol} (₹{recGreeks.ltp})
                  </button>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* 6b. 1-Click Hedged Spreads */}
      {activeDeskTab === 'spreads' && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 sm:p-4 shadow-lg">
          <HedgedSpreadCard
            underlying={chain?.underlying || selectedUnderlying}
            spotPrice={chain?.spot_price || 24150}
            strikeStep={chain?.strike_step || 50}
            lotSize={chain?.lot_size || 25}
            onSpreadExecuted={fetchData}
            disabled={activePosition !== null}
          />
        </div>
      )}

      {/* 7. Option Chain Table */}
      {activeDeskTab === 'chain' && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 sm:p-4 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> ATM Strike
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" /> Calls (CE)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400 inline-block" /> Puts (PE)
            </span>
          </div>
        </div>

        {/* Mobile View: 1-Thumb Touch-Friendly Strike Cards */}
        {chain?.strikes && (
          <div className="mt-3 md:hidden">
            <MobileOptionsChainCard
              strikes={chain.strikes}
              atmStrike={chain.atm_strike}
              onBuyOption={handleBuy}
              loading={actionLoading}
            />
          </div>
        )}

        {/* Desktop View: Wide Greeks Table */}
        <div className="hidden md:block overflow-x-auto mt-4">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-950/80 text-slate-400 border-b border-slate-800">
                <th colSpan={5} className="py-2.5 px-3 text-center text-emerald-400 font-bold border-r border-slate-800">
                  {t('CALL OPTIONS (CE - అప్‌ట్రెండ్)', 'CALL OPTIONS (CE - Bullish)')}
                </th>
                <th className="py-2.5 px-4 text-center font-bold text-white bg-slate-900 border-x border-slate-800">
                  {t('స్ట్రైక్ (STRIKE)', 'STRIKE')}
                </th>
                <th colSpan={5} className="py-2.5 px-3 text-center text-rose-400 font-bold border-l border-slate-800">
                  {t('PUT OPTIONS (PE - డౌన్‌ట్రెండ్)', 'PUT OPTIONS (PE - Bearish)')}
                </th>
              </tr>
              <tr className="bg-slate-950/40 text-slate-400 text-[11px] border-b border-slate-800 font-mono">
                {/* CE Headers */}
                <th className="py-2 px-2 text-center">DELTA</th>
                <th className="py-2 px-2 text-center">THETA/D</th>
                <th className="py-2 px-2 text-right">LTP (₹)</th>
                <th className="py-2 px-2 text-right">MARGIN (₹)</th>
                <th className="py-2 px-2 text-center border-r border-slate-800">ACTION</th>

                {/* Strike Header */}
                <th className="py-2 px-4 text-center bg-slate-900/60 text-white font-bold border-x border-slate-800">
                  PRICE
                </th>

                {/* PE Headers */}
                <th className="py-2 px-2 text-center border-l border-slate-800">ACTION</th>
                <th className="py-2 px-2 text-left">MARGIN (₹)</th>
                <th className="py-2 px-2 text-left">LTP (₹)</th>
                <th className="py-2 px-2 text-center">THETA/D</th>
                <th className="py-2 px-2 text-center">DELTA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
              {chain?.strikes.map((s) => {
                const isAtm = s.is_atm;
                const canAffordCe = (portfolio?.cash_balance || 0) >= (s.ce.margin_required + 20);
                const canAffordPe = (portfolio?.cash_balance || 0) >= (s.pe.margin_required + 20);

                return (
                  <tr
                    key={s.strike}
                    className={`transition ${
                      isAtm ? 'bg-amber-500/10 hover:bg-amber-500/15' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    {/* CE Columns */}
                    <td className="py-2.5 px-2 text-center text-slate-400">{s.ce.delta.toFixed(2)}</td>
                    <td className="py-2.5 px-2 text-center text-rose-400/80">₹{s.ce.theta.toFixed(1)}</td>
                    <td className="py-2.5 px-2 text-right font-bold text-emerald-400">₹{s.ce.ltp.toFixed(2)}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">₹{s.ce.margin_required.toFixed(0)}</td>
                    <td className="py-2.5 px-2 text-center border-r border-slate-800">
                      <button
                        disabled={actionLoading || !!activePosition || !canAffordCe}
                        onClick={() => handleBuy(s, 'CE')}
                        title={
                          activePosition
                            ? t('ఇప్పటికే 1 పొజిషన్ ఓపెన్‌లో ఉంది', 'An active position is already open')
                            : !canAffordCe
                            ? t('సరిపడా క్యాష్ లేదు', 'Insufficient cash balance')
                            : t('కాల్ కొనండి', 'Buy Call Option')
                        }
                        className="px-2.5 py-1 bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-40 disabled:hover:bg-emerald-600/90 text-white text-[11px] font-bold rounded shadow transition cursor-pointer"
                      >
                        BUY CE
                      </button>
                    </td>

                    {/* Strike Center Column */}
                    <td className="py-2.5 px-4 text-center bg-slate-900 font-bold border-x border-slate-800 text-sm">
                      <span className={isAtm ? 'text-amber-400 font-black' : 'text-white'}>
                        {s.strike}
                      </span>
                      {isAtm && (
                        <span className="block text-[9px] text-amber-300/80 font-sans tracking-tight">
                          ATM STRIKE
                        </span>
                      )}
                    </td>

                    {/* PE Columns */}
                    <td className="py-2.5 px-2 text-center border-l border-slate-800">
                      <button
                        disabled={actionLoading || !!activePosition || !canAffordPe}
                        onClick={() => handleBuy(s, 'PE')}
                        title={
                          activePosition
                            ? t('ఇప్పటికే 1 పొజిషన్ ఓపెన్‌లో ఉంది', 'An active position is already open')
                            : !canAffordPe
                            ? t('సరిపడా క్యాష్ లేదు', 'Insufficient cash balance')
                            : t('పుట్ కొనండి', 'Buy Put Option')
                        }
                        className="px-2.5 py-1 bg-rose-600/90 hover:bg-rose-500 disabled:opacity-40 disabled:hover:bg-rose-600/90 text-white text-[11px] font-bold rounded shadow transition cursor-pointer"
                      >
                        BUY PE
                      </button>
                    </td>
                    <td className="py-2.5 px-2 text-left text-slate-300">₹{s.pe.margin_required.toFixed(0)}</td>
                    <td className="py-2.5 px-2 text-left font-bold text-rose-400">₹{s.pe.ltp.toFixed(2)}</td>
                    <td className="py-2.5 px-2 text-center text-rose-400/80">₹{s.pe.theta.toFixed(1)}</td>
                    <td className="py-2.5 px-2 text-center text-slate-400">{s.pe.delta.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </div>
      )}

      {/* 8. Side-by-Side Comparison Matrix (Equity vs Options) */}
      {activeDeskTab === 'telemetry' && comparison && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 sm:p-4 shadow-lg">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Equity Card */}
            <div className="bg-slate-950/70 border border-cyan-500/30 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-cyan-300">💼 {comparison.equity.name}</span>
                </div>
                <span className="text-[10px] bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded font-mono">
                  {comparison.equity.win_rate_pct}% {t('విన్ రేట్', 'Win Rate')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-400">{t('క్యాపిటల్:', 'Capital:')}</span>
                  <div className="text-white font-mono font-bold">₹{comparison.equity.initial_capital.toLocaleString('en-IN')}</div>
                </div>
                <div>
                  <span className="text-slate-400">{t('కరెంట్ ఈక్విటీ:', 'Current Equity:')}</span>
                  <div className="text-white font-mono font-bold">₹{comparison.equity.current_equity.toLocaleString('en-IN')}</div>
                </div>
                <div>
                  <span className="text-slate-400">{t('నెట్ రియలైజ్డ్ P&L:', 'Net Realized P&L:')}</span>
                  <div className={`font-mono font-bold ${comparison.equity.realized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {comparison.equity.realized_pnl >= 0 ? '+' : ''}₹{comparison.equity.realized_pnl.toFixed(2)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">{t('రిటర్న్ (ROI):', 'Return (ROI):')}</span>
                  <div className={`font-mono font-bold ${comparison.equity.roi_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {comparison.equity.roi_pct >= 0 ? '+' : ''}{comparison.equity.roi_pct.toFixed(2)}%
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">{t('ట్రేడ్లు (W/L):', 'Trades (W/L):')}</span>
                  <div className="text-slate-300 font-mono">
                    {comparison.equity.total_trades} ({comparison.equity.winning_trades}W / {comparison.equity.losing_trades}L)
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">{t('ప్రాఫిట్ ఫ్యాక్టర్:', 'Profit Factor:')}</span>
                  <div className="text-slate-300 font-mono font-bold">{comparison.equity.profit_factor}x</div>
                </div>
              </div>

              <div className="text-[11px] text-slate-400 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                <span className="text-cyan-400 font-bold block mb-0.5">
                  {t('హోల్డింగ్ రకం:', 'Holding Type:')} {comparison.equity.holding_type}
                </span>
                {comparison.equity.risk_profile}
              </div>
            </div>

            {/* Options Card */}
            <div className="bg-slate-950/70 border border-amber-500/30 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-amber-300">⚡ {comparison.options.name}</span>
                </div>
                <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-mono">
                  {comparison.options.win_rate_pct}% {t('విన్ రేట్', 'Win Rate')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-400">{t('క్యాపిటల్:', 'Capital:')}</span>
                  <div className="text-white font-mono font-bold">₹{comparison.options.initial_capital.toLocaleString('en-IN')}</div>
                </div>
                <div>
                  <span className="text-slate-400">{t('కరెంట్ ఈక్విటీ:', 'Current Equity:')}</span>
                  <div className="text-white font-mono font-bold">₹{comparison.options.current_equity.toLocaleString('en-IN')}</div>
                </div>
                <div>
                  <span className="text-slate-400">{t('నెట్ రియలైజ్డ్ P&L:', 'Net Realized P&L:')}</span>
                  <div className={`font-mono font-bold ${comparison.options.realized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {comparison.options.realized_pnl >= 0 ? '+' : ''}₹{comparison.options.realized_pnl.toFixed(2)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">{t('రిటర్న్ (ROI):', 'Return (ROI):')}</span>
                  <div className={`font-mono font-bold ${comparison.options.roi_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {comparison.options.roi_pct >= 0 ? '+' : ''}{comparison.options.roi_pct.toFixed(2)}%
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">{t('ట్రేడ్లు (W/L):', 'Trades (W/L):')}</span>
                  <div className="text-slate-300 font-mono">
                    {comparison.options.total_trades} ({comparison.options.winning_trades}W / {comparison.options.losing_trades}L)
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">{t('ప్రాఫిట్ ఫ్యాక్టర్:', 'Profit Factor:')}</span>
                  <div className="text-slate-300 font-mono font-bold">{comparison.options.profit_factor}x</div>
                </div>
              </div>

              <div className="text-[11px] text-slate-400 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                <span className="text-amber-400 font-bold block mb-0.5">
                  {t('హోల్డింగ్ రకం:', 'Holding Type:')} {comparison.options.holding_type}
                </span>
                {comparison.options.risk_profile}
              </div>
            </div>
          </div>

          {/* AI Insight Box */}
          <div className="mt-4 p-4 rounded-xl bg-slate-950/80 border border-slate-700/60 text-xs text-slate-300 space-y-1 whitespace-pre-line">
            {language === 'te' ? comparison.ai_insight_telugu : (
              "💡 **Professional Real Investor Telemetry Report:**\n" +
              "• **Equity:** Downward market swings are recoverable by holding quality companies over time; zero Theta time decay.\n" +
              "• **Options:** High leverage efficiency enables quick upside on low capital (₹5k), but avoiding the 93% retail loss statistic strictly requires non-negotiable -20% stop-losses and zero overnight carryover."
            )}
          </div>
        </div>
      )}

      {/* 9. Recent Options Closed Trades */}
      {activeDeskTab === 'trades' && portfolio?.recent_trades && portfolio.recent_trades.length > 0 && (() => {
        const toIstDateObj = (iso?: string | null) => {
          if (!iso) return null;
          const norm = /(Z|[+-]\d{2}:\d{2})$/.test(iso) ? iso : `${iso}Z`;
          const d = new Date(norm);
          return Number.isNaN(d.getTime()) ? null : d;
        };
        const getIstYmd = (iso?: string | null) => {
          const d = toIstDateObj(iso);
          if (!d) return '';
          return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        };
        const fmtIstDateTime = (entryIso?: string | null, exitIso?: string | null) => {
          const ex = toIstDateObj(exitIso);
          if (!ex) return '—';
          const en = toIstDateObj(entryIso);
          const dateStr = ex.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
          const exTime = ex.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
          const enTime = en ? en.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }) : '';
          return enTime ? `${dateStr} • ${enTime}→${exTime}` : `${dateStr} • ${exTime}`;
        };
        const q = tradeSearch.trim().toUpperCase();
        const filteredTrades = portfolio.recent_trades.filter((tItem) => {
          if (q && !tItem.symbol.toUpperCase().includes(q) && !(tItem.exit_reason || '').toUpperCase().includes(q)) return false;
          if (tradeOutcomeFilter === 'PROFIT' && tItem.realized_pnl < 0) return false;
          if (tradeOutcomeFilter === 'LOSS' && tItem.realized_pnl >= 0) return false;
          if (tradeDateFilter && getIstYmd(tItem.exit_time) !== tradeDateFilter) return false;
          return true;
        });
        const filteredNet = filteredTrades.reduce((acc, item) => acc + (item.realized_pnl || 0), 0);
        const filteredFees = filteredTrades.reduce((acc, item) => acc + (item.fees || 0), 0);
        const filteredGross = filteredNet + filteredFees;
        const todayYmd = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

        // Smart P&L Calendar Heatmap (exact IST date aggregation — click any day to filter)
        const dailyMap: Record<string, { ymd: string; pnl: number; count: number; wins: number }> = {};
        for (const tr of portfolio.recent_trades) {
          const ymd = getIstYmd(tr.exit_time);
          if (!ymd) continue;
          if (!dailyMap[ymd]) dailyMap[ymd] = { ymd, pnl: 0, count: 0, wins: 0 };
          dailyMap[ymd].pnl = Number((dailyMap[ymd].pnl + (tr.realized_pnl || 0)).toFixed(2));
          dailyMap[ymd].count += 1;
          if ((tr.realized_pnl || 0) > 0) dailyMap[ymd].wins += 1;
        }
        const heatmapDays = Object.values(dailyMap).sort((a, b) => a.ymd.localeCompare(b.ymd)).slice(-14);

        return (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 sm:p-4 shadow-lg space-y-3">
          {heatmapDays.length > 0 && (
            <div className="pb-2.5 border-b border-slate-800/80 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-300">
                  {t('📅 రోజువారీ P&L క్యాలెండర్ (ఫిల్టర్ చేయడానికి రోజు క్లిక్ చేయండి)', '📅 Daily P&L Heatmap (Click any day to filter)')}
                </span>
                {tradeDateFilter && (
                  <button
                    type="button"
                    onClick={() => setTradeDateFilter('')}
                    className="text-cyan-300 hover:text-cyan-200 font-bold cursor-pointer"
                  >
                    {t('క్లియర్', 'Clear')} ({tradeDateFilter})
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {heatmapDays.map((d) => {
                  const selected = tradeDateFilter === d.ymd;
                  const win = d.pnl >= 0;
                  const shortDate = d.ymd.slice(5);
                  return (
                    <button
                      key={d.ymd}
                      type="button"
                      onClick={() => setTradeDateFilter(selected ? '' : d.ymd)}
                      className={`shrink-0 px-2.5 py-1.5 rounded-xl border text-left font-mono transition cursor-pointer ${
                        selected
                          ? 'ring-2 ring-cyan-400 border-cyan-400 bg-slate-800'
                          : win
                          ? 'bg-emerald-500/15 border-emerald-500/40 hover:bg-emerald-500/25'
                          : 'bg-rose-500/15 border-rose-500/40 hover:bg-rose-500/25'
                      }`}
                    >
                      <div className="text-[10px] text-slate-300">{shortDate} • {d.count}t</div>
                      <div className={`text-[11px] font-bold ${win ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {win ? '+' : ''}₹{Math.round(d.pnl)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {/* Search & Filter Toolbar (Symbol, Date, Profit / Loss) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
            <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto">
              <input
                type="text"
                value={tradeSearch}
                onChange={(e) => setTradeSearch(e.target.value)}
                placeholder={t('సెర్చ్ (NIFTY, TCS...)', 'Search symbol...')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 w-36 sm:w-44 focus:outline-none focus:border-cyan-500"
              />
              <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-[11px] font-bold">
                {(['ALL', 'PROFIT', 'LOSS'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTradeOutcomeFilter(f)}
                    className={`px-2 py-1 rounded-md cursor-pointer transition ${
                      tradeOutcomeFilter === f
                        ? f === 'PROFIT'
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : f === 'LOSS'
                          ? 'bg-rose-500/25 text-rose-300'
                          : 'bg-cyan-500/25 text-cyan-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {f === 'ALL' ? t('అన్నీ', 'All') : f === 'PROFIT' ? t('లాభం', 'Profit') : t('నష్టం', 'Loss')}
                  </button>
                ))}
              </div>
              <input
                type="date"
                value={tradeDateFilter}
                onChange={(e) => setTradeDateFilter(e.target.value)}
                className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                onClick={() => setTradeDateFilter(tradeDateFilter === todayYmd ? '' : todayYmd)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  tradeDateFilter === todayYmd
                    ? 'bg-amber-500/25 text-amber-300 border-amber-500/40'
                    : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-white'
                }`}
              >
                {t('ఈరోజు', 'Today')}
              </button>
              {(tradeSearch || tradeOutcomeFilter !== 'ALL' || tradeDateFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setTradeSearch('');
                    setTradeOutcomeFilter('ALL');
                    setTradeDateFilter('');
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white text-[11px] cursor-pointer"
                >
                  {t('క్లియర్', 'Reset')}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono text-slate-300 flex flex-wrap items-center gap-1.5">
                <span>{filteredTrades.length} {t('ట్రేడ్లు', 'trades')}</span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-400">
                  {t('గ్రాస్:', 'Gross:')}{' '}
                  <span className={filteredGross >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                    {filteredGross >= 0 ? '+' : ''}₹{filteredGross.toFixed(2)}
                  </span>
                </span>
                <span className="text-slate-600">|</span>
                <span className="text-amber-300">
                  {t('పన్నులు:', 'Tax/Fees:')} -₹{filteredFees.toFixed(2)}
                </span>
                <span className="text-slate-600">|</span>
                <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-700">
                  {t('పన్ను పోగా మిగిలింది:', 'After Tax:')}{' '}
                  <strong className={filteredNet >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    {filteredNet >= 0 ? '+' : ''}₹{filteredNet.toFixed(2)}
                  </strong>
                </span>
              </span>
              <button
                type="button"
                onClick={handleDownloadFullCsv}
                disabled={isDownloading}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-medium text-xs inline-flex items-center gap-1.5 transition-all border border-emerald-500/30 cursor-pointer disabled:opacity-50"
                title={t('పూర్తి ఆడిట్ లాగ్‌ను ఎక్సెల్ CSV గా డౌన్‌లోడ్ చేసుకోండి', 'Download complete audit log as CSV for Excel')}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>{isDownloading ? t('డౌన్‌లోడ్...', 'Exporting...') : 'CSV'}</span>
              </button>
              <button
                type="button"
                onClick={handleOpenWeeklyArchives}
                className="px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 font-medium text-xs inline-flex items-center gap-1.5 transition-all border border-indigo-500/30 cursor-pointer"
                title={t('వారం వారీ కంప్రెస్డ్ (.csv.gz) ఆర్కైవ్‌లను చూడండి', 'View weekly compressed (.csv.gz) archives')}
              >
                <FileArchive className="w-3.5 h-3.5 text-indigo-400" />
                <span>.csv.gz</span>
              </button>
            </div>
          </div>

          {filteredTrades.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-400">
              {t('మీ ఫిల్టర్‌కు సరిపోయే ట్రేడ్లు లేవు.', 'No trades match the selected date / profit-loss filter.')}
            </div>
          )}

          {/* Mobile Card View for Recent Closed Trades */}
          <div className="md:hidden space-y-2">
            {filteredTrades.map((tItem) => (
              <div key={tItem.id} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-white">{tItem.symbol}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      tItem.option_type === 'CE' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                    }`}>
                      {tItem.option_type}
                    </span>
                  </div>
                  <span className={`font-mono font-bold text-xs ${tItem.realized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {tItem.realized_pnl >= 0 ? '+' : ''}₹{tItem.realized_pnl.toFixed(2)} ({tItem.return_pct >= 0 ? '+' : ''}{tItem.return_pct.toFixed(1)}%)
                  </span>
                </div>
                <div className="text-[10px] font-mono text-cyan-300/90">
                  🕒 {fmtIstDateTime(tItem.entry_time, tItem.exit_time)} IST • {tItem.exit_reason}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <span>In: ₹{tItem.entry_premium.toFixed(2)} → Out: ₹{tItem.exit_premium.toFixed(2)}</span>
                  <div className="flex items-center gap-1.5">
                    {(() => {
                      const existingNote = tradeNotesMap[`OPTIONS:${tItem.id}`];
                      const hasNote = Boolean(existingNote && (existingNote.note_text || existingNote.tags?.length));
                      return (
                        <button
                          type="button"
                          onClick={() => setNoteModalTarget({ id: tItem.id, symbol: tItem.symbol })}
                          className={`px-2 py-0.5 rounded-lg font-sans font-semibold text-[10px] inline-flex items-center gap-1 border cursor-pointer ${
                            hasNote
                              ? 'bg-[#9382ff]/20 text-[#ba9cff] border-[#ba9cff]/40'
                              : 'bg-white/[0.04] text-slate-300 border-white/10'
                          }`}
                        >
                          <StickyNote className="w-2.5 h-2.5" />
                          <span>{hasNote ? t('నోట్', 'Note') : '+ Note'}</span>
                        </button>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => setSelectedReplayTradeId(tItem.id)}
                      className="px-2 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-300 font-sans font-semibold text-[10px] inline-flex items-center gap-1 border border-indigo-500/30 cursor-pointer"
                    >
                      <Play className="w-2.5 h-2.5 fill-current" />
                      <span>{t('రిప్లే', 'Replay')}</span>
                    </button>
                  </div>
                </div>
                {tradeNotesMap[`OPTIONS:${tItem.id}`]?.tags?.length ? (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {tradeNotesMap[`OPTIONS:${tItem.id}`].tags.map((tg) => (
                      <span key={tg} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#9382ff]/15 text-[#ba9cff]">
                        {tg}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 px-3">DATE & TIME (IST)</th>
                  <th className="py-2 px-3">SYMBOL</th>
                  <th className="py-2 px-3">TYPE</th>
                  <th className="py-2 px-3 text-right">ENTRY</th>
                  <th className="py-2 px-3 text-right">EXIT</th>
                  <th className="py-2 px-3 text-right">REALIZED P&L</th>
                  <th className="py-2 px-3 text-right">RETURN %</th>
                  <th className="py-2 px-3">EXIT REASON</th>
                  <th className="py-2 px-3 text-center">REPLAY</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40 font-mono">
                {filteredTrades.map((tItem) => (
                  <tr key={tItem.id} className="hover:bg-slate-800/30">
                    <td className="py-2 px-3 text-[11px] text-cyan-300/90 whitespace-nowrap">
                      {fmtIstDateTime(tItem.entry_time, tItem.exit_time)}
                    </td>
                    <td className="py-2 px-3 font-bold text-white">{tItem.symbol}</td>
                    <td className="py-2 px-3">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                        tItem.option_type === 'CE' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                      }`}>
                        {tItem.option_type}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right text-slate-300">₹{tItem.entry_premium.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right text-slate-300">₹{tItem.exit_premium.toFixed(2)}</td>
                    <td className={`py-2 px-3 text-right font-bold ${
                      tItem.realized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}>
                      {tItem.realized_pnl >= 0 ? '+' : ''}₹{tItem.realized_pnl.toFixed(2)}
                    </td>
                    <td className={`py-2 px-3 text-right ${
                      tItem.return_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}>
                      {tItem.return_pct >= 0 ? '+' : ''}{tItem.return_pct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-slate-400 text-[11px] font-sans">
                      {tItem.exit_reason === 'STOP_LOSS_HIT' ? (
                        <span className="text-rose-400 font-medium">🔴 {t('స్టాప్-లాస్ (-8%)', 'Stop-Loss (-8%)')}</span>
                      ) : tItem.exit_reason === 'TARGET_HIT' ? (
                        <span className="text-emerald-400 font-medium">🟢 {t('టార్గెట్ (+18% / +25%)', 'Target (+18% / +25%)')}</span>
                      ) : tItem.exit_reason === 'TRAILING_STOP_HIT' ? (
                        <span className="text-amber-400 font-medium">🟡 {t('ట్రెయిలింగ్ స్టాప్ హిట్', 'Trailing Stop Hit')}</span>
                      ) : tItem.exit_reason === 'MANUAL_EXIT' ? (
                        <span className="text-cyan-400 font-medium">👤 {t('మాన్యువల్ ఎగ్జిట్', 'Manual Exit')}</span>
                      ) : (
                        <span className="text-slate-400 font-medium">⚡ {t('15:10 IST స్క్వేర్-ఆఫ్', '15:10 IST EOD Exit')}</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        {(() => {
                          const existingNote = tradeNotesMap[`OPTIONS:${tItem.id}`];
                          const hasNote = Boolean(existingNote && (existingNote.note_text || existingNote.tags?.length));
                          return (
                            <button
                              type="button"
                              onClick={() => setNoteModalTarget({ id: tItem.id, symbol: tItem.symbol })}
                              className={`px-2 py-1 rounded-lg font-sans font-semibold text-[11px] inline-flex items-center gap-1 transition-all border cursor-pointer ${
                                hasNote
                                  ? 'bg-[#9382ff]/20 hover:bg-[#9382ff]/30 text-[#ba9cff] border-[#ba9cff]/40'
                                  : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border-white/10'
                              }`}
                              title={existingNote?.note_text || t('ట్రేడ్ నోట్ & #tags జోడించండి', 'Add trade note & #tags')}
                            >
                              <StickyNote className="w-3 h-3" />
                              <span>{hasNote ? t('నోట్', 'Note') : '+ Note'}</span>
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => setSelectedReplayTradeId(tItem.id)}
                          className="px-2 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-all border border-indigo-500/30 cursor-pointer"
                          title={t('ఈ ట్రేడ్‌ను టిక్-బై-టిక్ ప్లే చేసి చూడండి', 'Replay this trade tick-by-tick')}
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>{t('రిప్లే', 'Replay')}</span>
                        </button>
                      </div>
                      {tradeNotesMap[`OPTIONS:${tItem.id}`]?.tags?.length ? (
                        <div className="flex flex-wrap justify-center gap-1 mt-1">
                          {tradeNotesMap[`OPTIONS:${tItem.id}`].tags.slice(0, 3).map((tg) => (
                            <span key={tg} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#9382ff]/15 text-[#ba9cff]">
                              {tg}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        );
      })()}

      {/* Advanced Modals */}
      <BrokerBridgeModal
        isOpen={isBrokerModalOpen}
        onClose={() => setIsBrokerModalOpen(false)}
        onConfigSaved={fetchData}
      />

      <TradeReplayModal
        isOpen={selectedReplayTradeId !== null}
        tradeId={selectedReplayTradeId}
        onClose={() => setSelectedReplayTradeId(null)}
      />

      {noteModalTarget && (
        <TradeNoteModal
          isOpen={true}
          onClose={() => setNoteModalTarget(null)}
          tradeScope="OPTIONS"
          tradeRefId={noteModalTarget.id}
          symbol={noteModalTarget.symbol}
          existingNote={tradeNotesMap[`OPTIONS:${noteModalTarget.id}`]}
          onSaved={(saved) =>
            setTradeNotesMap((prev) => ({
              ...prev,
              [`${saved.trade_scope}:${saved.trade_ref_id}`]: saved,
            }))
          }
          onDeleted={(_, scope, refId) =>
            setTradeNotesMap((prev) => {
              const next = { ...prev };
              delete next[`${scope}:${refId}`];
              return next;
            })
          }
        />
      )}

      <TaxAndChargesModal
        isOpen={isTaxModalOpen}
        onClose={() => setIsTaxModalOpen(false)}
      />

      {/* Weekly Compressed Archives Modal */}
      {isWeeklyArchiveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileArchive className="w-5 h-5 text-indigo-400" />
                <h3 className="font-bold text-white text-base">
                  {t('వారం వారీ కంప్రెస్డ్ ఆర్కైవ్‌లు (Gzip .csv.gz)', 'Weekly Compressed Archives (Gzip .csv.gz)')}
                </h3>
              </div>
              <button
                onClick={() => setIsWeeklyArchiveModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400 leading-relaxed">
                {t(
                  '💡 ప్రతి క్లోజ్డ్ ట్రేడ్ మెట్రిక్స్ ఆటోమేటిక్‌గా 85%+ కంప్రెస్ అయి .csv.gz ఫార్మాట్‌లో స్టోర్ చేయబడతాయి. 10,000 ట్రేడ్లు కూడా కేవలం ~150 KB మెమరీలోనే సేవ్ అవుతాయి.',
                  '💡 Every closed trade metric is automatically compressed 85%+ into .csv.gz format. Even 10,000 trades take only ~150 KB of memory.'
                )}
              </div>

              {weeklyArchives.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  {t('ఆర్కైవ్‌లు ఇంకా ఏమీ అందుబాటులో లేవు', 'No weekly archives found yet')}
                </div>
              ) : (
                <div className="space-y-2">
                  {weeklyArchives.map((arch) => (
                    <div
                      key={arch.week}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition-all"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-white">{arch.week}</span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
                            {arch.trade_count} {t('ట్రేడ్లు', 'trades')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {arch.filename} • {arch.file_size_kb} KB
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadWeek(arch.week)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 font-semibold text-xs inline-flex items-center gap-1.5 transition-all border border-indigo-500/30 cursor-pointer"
                        title={t('డౌన్‌లోడ్', 'Download')}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>.csv.gz</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 border-t border-slate-800 flex justify-end bg-slate-900/50">
              <button
                type="button"
                onClick={() => setIsWeeklyArchiveModalOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                {t('మూసివేయి', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Floating Live Mini-Ticker Pill (Shown only when scrolled past main card; dismissible per trade) */}
      {activePosition && isScrolledPastHero && dismissedTickerPosId !== activePosition.id && (
        <div className="fixed bottom-16 sm:bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-1rem)] px-3 py-1.5 rounded-full bg-slate-950/90 backdrop-blur-md border border-slate-700/70 shadow-2xl flex items-center gap-2.5 text-xs whitespace-nowrap transition-opacity">
          <span className={`w-2 h-2 rounded-full animate-pulse shrink-0 ${activePosition.unrealized_pnl >= 0 ? 'bg-emerald-400' : 'bg-rose-400'}`} />
          <span className="font-mono font-bold text-white">{activePosition.symbol}</span>
          <span className="font-mono text-slate-300">₹{activePosition.current_premium.toFixed(2)}</span>
          <span className={`font-mono font-black ${activePosition.unrealized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {activePosition.unrealized_pnl >= 0 ? '+' : ''}₹{activePosition.unrealized_pnl.toFixed(2)}{' '}
            <span className="font-normal text-[11px]">
              ({activePosition.unrealized_pnl_pct >= 0 ? '+' : ''}{activePosition.unrealized_pnl_pct.toFixed(1)}%)
            </span>
          </span>
          <button
            type="button"
            disabled={actionLoading}
            onClick={() => handleSquareOff(activePosition.id)}
            className="px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer transition shrink-0"
          >
            {t('Exit', 'Exit')}
          </button>
          <button
            type="button"
            aria-label={t('ఈ బార్ మూసివేయండి', 'Dismiss live ticker')}
            onClick={() => setDismissedTickerPosId(activePosition.id)}
            className="p-1 -mr-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800/80 transition cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      </div>
    </div>
  );
};
