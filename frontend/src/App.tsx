import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { TradingProvider, useTrading } from './context/TradingContext';
import { Navbar } from './components/layout/Navbar';
import { MobileHeader } from './components/layout/MobileHeader';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { LoginModal } from './components/auth/LoginModal';
import { WelcomeLoginGate } from './components/auth/WelcomeLoginGate';
import { AccountModal } from './components/layout/AccountModal';
import { HeroPortfolioCard } from './components/dashboard/HeroPortfolioCard';
import { ThreeOptionCards } from './components/dashboard/ThreeOptionCards';
import { OpenPositionsCard } from './components/dashboard/OpenPositionsCard';
import { MarketScannerCard } from './components/dashboard/MarketScannerCard';
import { BottomStatusGrid } from './components/dashboard/BottomStatusGrid';
import { DailySummaryCard } from './components/dashboard/DailySummaryCard';
import { AutoPilotBanner } from './components/dashboard/AutoPilotBanner';
import { PerformanceChart } from './components/dashboard/PerformanceChart';
import { LiveStockChart } from './components/dashboard/LiveStockChart';
import { DashboardDailyLedgerCard } from './components/dashboard/DashboardDailyLedgerCard';
import { RealizedPnLCard } from './components/dashboard/RealizedPnLCard';
import { AiDailyLearningCard } from './components/dashboard/AiDailyLearningCard';
import { useLanguage } from './context/LanguageContext';
import { ScannerTable } from './components/scanner/ScannerTable';
import { StrategyCard } from './components/strategies/StrategyCard';
import { CostGateWidget } from './components/strategies/CostGateWidget';
import { OrderForm } from './components/orders/OrderForm';
import { OrderHistory } from './components/orders/OrderHistory';
import { AuditLogView } from './components/orders/AuditLogView';
import { BacktestRunner } from './components/backtest/BacktestRunner';
import { CommandPaletteModal } from './components/common/CommandPaletteModal';
import { RiskSettingsModal } from './components/risk/RiskSettingsModal';
import { InvestModal } from './components/modals/InvestModal';
import { WithdrawModal } from './components/modals/WithdrawModal';
import { CostBreakdownModal } from './components/dashboard/CostBreakdownModal';
import { DiagnosticsModal } from './components/modals/DiagnosticsModal';
import { AiChatModal } from './components/chat/AiChatModal';
import { FloatingChatButton } from './components/chat/FloatingChatButton';
import { VoiceConversationModal } from './components/voice/VoiceConversationModal';
import { TradingJournalModal } from './components/journal/TradingJournalModal';
import { PWAInstallBanner } from './components/common/PWAInstallBanner';
const JournalNotesView = lazy(() => import('./components/journal/JournalNotesView').then(m => ({ default: m.JournalNotesView })));
const AiAdviserFullView = lazy(() => import('./components/views/AiAdviserFullView').then(m => ({ default: m.AiAdviserFullView })));
const MarketsView = lazy(() => import('./components/views/MarketsView').then(m => ({ default: m.MarketsView })));
const WatchlistView = lazy(() => import('./components/views/WatchlistView').then(m => ({ default: m.WatchlistView })));
const RiskCentreView = lazy(() => import('./components/views/RiskCentreView').then(m => ({ default: m.RiskCentreView })));
const NewsResearchView = lazy(() => import('./components/views/NewsResearchView').then(m => ({ default: m.NewsResearchView })));
const FinancialPlannerView = lazy(() => import('./components/views/FinancialPlannerView').then(m => ({ default: m.FinancialPlannerView })));
const AlertsManagerView = lazy(() => import('./components/views/AlertsManagerView').then(m => ({ default: m.AlertsManagerView })));
const DocumentsView = lazy(() => import('./components/views/DocumentsView').then(m => ({ default: m.DocumentsView })));
const ReportsView = lazy(() => import('./components/views/ReportsView').then(m => ({ default: m.ReportsView })));
const SettingsView = lazy(() => import('./components/views/SettingsView').then(m => ({ default: m.SettingsView })));
const OrderBlockView = lazy(() => import('./components/views/OrderBlockView').then(m => ({ default: m.OrderBlockView })));
const MarketDeskView = lazy(() => import('./components/views/MarketDeskView').then(m => ({ default: m.MarketDeskView })));
const AiLearningView = lazy(() => import('./components/views/AiLearningView').then(m => ({ default: m.AiLearningView })));
const OptionsDeskView = lazy(() => import('./components/options/OptionsDeskView').then(m => ({ default: m.OptionsDeskView })));
import { ProductTourModal } from './components/onboarding/ProductTourModal';
import { ProCommandBar } from './components/dashboard/ProCommandBar';
import { StrategyInfo } from './types';
import { api } from './services/api';
import { Sliders, TrendingUp, BarChart2, Layers, Receipt, Table, ShoppingCart, Radio, Sparkles, Activity, Columns, Zap, BookOpen, X, Search, Calendar } from 'lucide-react';

const MainContent: React.FC = () => {
  const { user } = useAuth();
  const { activeTab, setActiveTab, portfolio, aiStatus } = useTrading();
  const { t } = useLanguage();
  const [guideDismissed, setGuideDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`autopilot_gmail_guide_dismissed_${user?.id || 'guest'}`) === '1';
    } catch {
      return false;
    }
  });
  const [chartViewMode, setChartViewMode] = useState<'equity' | 'live_market' | 'both'>('equity');
  
  // Pro Terminal Sub-Tabs: Instant tab switching & multi-tab split view
  type DashboardSubTab = 'ledger' | 'trading' | 'charts' | 'brain' | 'options' | 'journal-notes' | 'split' | 'all';
  const [selectedJournalDate, setSelectedJournalDate] = useState<string | undefined>(undefined);
  const [reflectionDates, setReflectionDates] = useState<Set<string>>(new Set());
  const [dashboardTab, setDashboardTab] = useState<DashboardSubTab>(() => {
    const isMobileView = typeof window !== 'undefined' && window.innerWidth < 768;
    const saved = localStorage.getItem('autopilot_dashboard_pro_tab') as DashboardSubTab | null;
    if (isMobileView) {
      return saved && saved !== 'all' && saved !== 'split' ? saved : 'trading';
    }
    return saved || 'all';
  });
  const [splitLeftTab, setSplitLeftTab] = useState<'ledger' | 'trading' | 'charts' | 'brain' | 'options'>('ledger');
  const [splitRightTab, setSplitRightTab] = useState<'ledger' | 'trading' | 'charts' | 'brain' | 'options'>('options');
  const [workspaceSearch, setWorkspaceSearch] = useState<string>('');
  const [isExpandedHero, setIsExpandedHero] = useState<boolean>(() => {
    const isMobileView = typeof window !== 'undefined' && window.innerWidth < 768;
    const cached = localStorage.getItem('autopilot_expanded_hero');
    if (isMobileView) return false;
    return cached !== null ? cached === 'true' : true;
  });

  const handleSetDashboardTab = (tab: DashboardSubTab) => {
    setDashboardTab(tab);
    localStorage.setItem('autopilot_dashboard_pro_tab', tab);
  };

  const handleToggleExpandedHero = () => {
    setIsExpandedHero(prev => {
      const next = !prev;
      localStorage.setItem('autopilot_expanded_hero', String(next));
      return next;
    });
  };
  
  // Multi-View Workspace panels: allow users to open multiple sections simultaneously
  const [panels, setPanels] = useState({
    charts: true,
    realizedTable: true,
    dailyLedger: true,
    orders: true,
    scanner: false,
  });

  const togglePanel = (key: keyof typeof panels) => {
    setPanels(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const showAllPanels = () => {
    setPanels({
      charts: true,
      realizedTable: true,
      dailyLedger: true,
      orders: true,
      scanner: true,
    });
  };
  const [strategies, setStrategies] = useState<StrategyInfo[]>([]);
  const [showRiskModal, setShowRiskModal] = useState(false);
  const [showInvestModal, setShowInvestModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [showPortfolioModal, setShowPortfolioModal] = useState(false);
  const [showDiagnosticsModal, setShowDiagnosticsModal] = useState(false);
  const [showAiChatModal, setShowAiChatModal] = useState(false);
  const [showVoiceModal, setShowVoiceModal] = useState(false);

  useEffect(() => {
    const openVoice = () => setShowVoiceModal(true);
    window.addEventListener('open-voice-modal', openVoice);
    return () => window.removeEventListener('open-voice-modal', openVoice);
  }, []);
  const [showJournalModal, setShowJournalModal] = useState(false);
  const [showTourModal, setShowTourModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);

  const refreshReflectionDates = () => {
    api.getDailyReflections()
      .then((res) => setReflectionDates(new Set(res.dates || [])))
      .catch(() => {});
  };

  useEffect(() => {
    api.getStrategies().then(setStrategies).catch(console.error);
    refreshReflectionDates();

    // Event listener for opening the guided tour from anywhere in the app
    const handleOpenTour = () => setShowTourModal(true);
    const handleOpenJournalNotes = (e: Event) => {
      const detail = (e as CustomEvent<{ date?: string }>).detail;
      if (detail?.date) {
        setSelectedJournalDate(detail.date);
      }
      setActiveTab('dashboard');
      handleSetDashboardTab('journal-notes');
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((prev) => !prev);
      }
    };

    window.addEventListener('open-product-tour', handleOpenTour);
    window.addEventListener('open-journal-notes', handleOpenJournalNotes);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('open-product-tour', handleOpenTour);
      window.removeEventListener('open-journal-notes', handleOpenJournalNotes);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Helper to render individual dashboard tab modules
  const renderTabContent = (tabKey: 'ledger' | 'trading' | 'charts' | 'brain' | 'options') => {
    switch (tabKey) {
      case 'ledger':
        return (
          <div className="animate-fade-in space-y-4">
            <DashboardDailyLedgerCard />
          </div>
        );
      case 'trading':
        return (
          <div className="animate-fade-in space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              <OpenPositionsCard />
              <MarketScannerCard />
            </div>
          </div>
        );
      case 'charts':
        return (
          <div className="animate-fade-in space-y-4">
            {/* Chart View Switcher Controls with Distinct Radio Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-white/10 text-xs">
                <button
                  type="button"
                  onClick={() => setChartViewMode('equity')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                    chartViewMode === 'equity'
                      ? 'bg-cyan-500/25 text-cyan-200 font-bold border border-cyan-400/60 shadow-sm ring-1 ring-cyan-400/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${chartViewMode === 'equity' ? 'bg-cyan-400 ring-2 ring-cyan-400/50' : 'border border-slate-500'}`} />
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>{t('ఈక్విటీ ట్రాజెక్టరీ', 'Equity Trajectory')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setChartViewMode('live_market')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                    chartViewMode === 'live_market'
                      ? 'bg-emerald-500/25 text-emerald-200 font-bold border border-emerald-400/60 shadow-sm ring-1 ring-emerald-400/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${chartViewMode === 'live_market' ? 'bg-emerald-400 ring-2 ring-emerald-400/50' : 'border border-slate-500'}`} />
                  <BarChart2 className="w-3.5 h-3.5" />
                  <span>{t('లైవ్ మార్కెట్ చార్ట్', 'Live Stock Market')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setChartViewMode('both')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                    chartViewMode === 'both'
                      ? 'bg-violet-500/25 text-violet-200 font-bold border border-violet-400/60 shadow-sm ring-1 ring-violet-400/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${chartViewMode === 'both' ? 'bg-violet-400 ring-2 ring-violet-400/50' : 'border border-slate-500'}`} />
                  <Layers className="w-3.5 h-3.5" />
                  <span>{t('రెండు చార్టులు (Both)', 'Both Charts')}</span>
                </button>
              </div>

              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>{t('లైవ్ NSE డేటా ఫీడ్ యాక్టివ్', 'Live NSE Data Feeds Active')}</span>
              </div>
            </div>

            {/* Full-Width Spacious HD Charts */}
            <div className="space-y-4">
              {(chartViewMode === 'equity' || chartViewMode === 'both') && <PerformanceChart />}
              {(chartViewMode === 'live_market' || chartViewMode === 'both') && <LiveStockChart />}
            </div>

            {/* Manual Paper Order Execution */}
            <OrderForm />

            {/* Realized P&L Reconciliation & Order History */}
            <RealizedPnLCard />
            <OrderHistory />
          </div>
        );
      case 'brain':
        return (
          <div className="animate-fade-in space-y-4">
            <AutoPilotBanner />
            <AiDailyLearningCard />
            <DailySummaryCard onOpenJournal={() => setShowJournalModal(true)} />
            <BottomStatusGrid onOpenDiagnostics={() => setShowDiagnosticsModal(true)} />
          </div>
        );
      case 'options':
        return (
          <div className="animate-fade-in space-y-4">
            <OptionsDeskView />
          </div>
        );
    }
  };

  return (
    <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 relative z-10 overflow-x-hidden space-y-5 sm:space-y-6">
      {/* Risk modal trigger floating button (Desktop only; mobile accesses via More -> Risk Centre) */}
      <button
        onClick={() => setShowRiskModal(true)}
        className="hidden md:flex fixed right-4 sm:right-6 bottom-20 z-40 p-2.5 rounded-full bg-[#060314]/90 hover:bg-white/[0.08] text-[#efedfdb3] hover:text-[#f4f0ff] border border-white/[0.08] shadow-2xl transition-all cursor-pointer"
        title="Open Risk Settings"
      >
        <Sliders className="w-4 h-4 text-[#ba9cff]" />
      </button>

      {/* Floating AI Chat Assistant & Voice Trigger Button */}
      <FloatingChatButton
        isOpen={showAiChatModal || showVoiceModal}
        onClick={() => setShowAiChatModal(true)}
        onOpenVoice={() => setShowVoiceModal(true)}
      />

      {/* Quick Starter Guide Banner for Gmail Users */}
      {user?.email && user.email !== 'demo@autopilot.ai' && !guideDismissed && (
        <div className="mb-4 rounded-2xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-indigo-950/60 border border-emerald-500/35 p-3.5 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-xs font-black text-white">
                {t(`స్వాగతం ${user.full_name || user.email}! మీ ₹5,000 డెస్క్ గైడ్:`, `Welcome ${user.full_name || user.email}! Quick Guide for Your ₹5,000 Desk:`)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setGuideDismissed(true);
                try {
                  localStorage.setItem(`autopilot_gmail_guide_dismissed_${user.id}`, '1');
                } catch {}
              }}
              className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
              title="Dismiss Guide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2 text-[11px] text-slate-300">
            <div className="bg-slate-950/60 rounded-xl p-2 border border-white/5">
              <strong className="text-emerald-300">1. AutoPilot ON/OFF:</strong>{' '}
              {t('కనిష్ట ధర (Dip) వద్ద ఆటో-బై & -20% SL రక్షణ.', 'Auto-buys Day Low dips with -20% SL & 15:10 IST exit.')}
            </div>
            <div className="bg-slate-950/60 rounded-xl p-2 border border-white/5">
              <strong className="text-cyan-300">2. Manual Dip Scanner:</strong>{' '}
              {t('Start → Peak → Least → Current చూసి 1-క్లిక్ BUY.', 'Compare Start → Peak → Least → Current & 1-click BUY.')}
            </div>
            <div className="bg-slate-950/60 rounded-xl p-2 border border-white/5">
              <strong className="text-amber-300">3. Safety Vault:</strong>{' '}
              {t('వచ్చిన లాభాలను PIN-protected Vault లో సేఫ్ చేయండి.', 'Lock profits in your PIN-protected Capital Vault anytime.')}
            </div>
          </div>
        </div>
      )}

      {/* Compact Monochrome Desk Switcher + Subtle Delayed Data Pill */}
      <div className="hidden md:flex items-center justify-between gap-3 mb-4">
        <div className="inline-flex items-center p-1 rounded-full bg-[#ffffff05] border border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              setActiveTab('dashboard');
              if (dashboardTab === 'split') handleSetDashboardTab('all');
            }}
            className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'dashboard'
                ? 'bg-[#9382ff]/20 text-[#f4f0ff]'
                : 'text-[#efedfd99] hover:text-[#f4f0ff]'
            }`}
          >
            <Activity className={`w-3.5 h-3.5 ${activeTab === 'dashboard' ? 'text-[#a78bfa]' : 'text-[#efedfd99]'}`} />
            <span>{t('ఈక్విటీ డెస్క్', 'Equity')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('options')}
            className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'options'
                ? 'bg-[#9382ff]/20 text-[#f4f0ff]'
                : 'text-[#efedfd99] hover:text-[#f4f0ff]'
            }`}
          >
            <Zap className={`w-3.5 h-3.5 ${activeTab === 'options' ? 'text-[#a78bfa]' : 'text-[#efedfd99]'}`} />
            <span>{t('ఆప్షన్స్ (F&O)', 'Options')}</span>
          </button>
        </div>

        {aiStatus && aiStatus.is_realtime === false && (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] text-[#efedfd99] bg-white/[0.03] border border-white/[0.06]"
            title="Delayed data (about 15 min) — Free Live NSE Feed. Do not use for real trading decisions."
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#ba9cff]/70" />
            <span>Delayed ~15m · NSE Feed</span>
          </span>
        )}
      </div>

      {/* Tab: Dashboard (Single Flat Reflect Workspace Container with 1px Hairline Dividers) */}
      {activeTab === 'dashboard' && (
        <div className="relative">
          <div className="reflect-eclipse-halo" />
          <div className="reflect-eclipse-ring" />
          <div className="relative z-10 rounded-2xl border border-white/[0.08] bg-[#060314]/80 backdrop-blur-xl overflow-hidden">

          {/* Top Pro Command Bar separated by 1px hairline */}
          <div className="relative z-10 p-3 sm:p-4 border-b border-white/[0.06]">
            <ProCommandBar
              onOpenInvest={() => setShowInvestModal(true)}
              onOpenWithdraw={() => setShowWithdrawModal(true)}
              onOpenPortfolio={() => setShowPortfolioModal(true)}
              onOpenDiagnostics={() => setShowDiagnosticsModal(true)}
              onOpenChat={() => setShowAiChatModal(true)}
              onOpenVoice={() => setShowVoiceModal(true)}
              onOpenTour={() => setShowTourModal(true)}
              isExpandedView={isExpandedHero}
              onToggleExpandedView={handleToggleExpandedHero}
            />
          </div>

          {/* Reflect 3-Column Workspace with flat 1px vertical hairline dividers */}
          {dashboardTab !== 'split' ? (
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-white/[0.06] items-stretch">
              {/* LEFT SIDEBAR (3 cols): ⌘K Quick Search + Borderless Vertical Nav + Pinned Status */}
              <aside className="lg:col-span-3 p-5 space-y-5 border-b lg:border-b-0 border-white/[0.06]">
                {/* ⌘K Search Input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#efedfd99] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={workspaceSearch}
                    onChange={(e) => setWorkspaceSearch(e.target.value)}
                    placeholder={t('వెతకండి... (Search)', 'Search...')}
                    className="w-full pl-8 pr-11 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.06] text-xs text-[#f4f0ff] placeholder-[#efedfd99] focus:outline-none focus:border-[#ba9cff]/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCommandPalette(true)}
                    title="Open Command Palette (⌘K)"
                    className="absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-[9px] font-mono bg-white/[0.06] hover:bg-[#9382ff]/25 border border-white/[0.08] text-[#ba9cff] cursor-pointer"
                  >
                    ⌘K
                  </button>
                </div>

                <div className="border-t border-white/[0.06]" />

                {/* Borderless Vertical Dashboard Sub-Tabs */}
                <nav className="space-y-1 text-xs">
                  {[
                    { id: 'all', label: t('అన్ని వ్యూస్ (All)', 'All Views'), icon: Layers },
                    { id: 'ledger', label: t('రోజువారీ లెడ్జర్', 'Daily Ledger'), icon: Table },
                    { id: 'trading', label: t('లైవ్ ట్రేడింగ్', 'Live Trading'), icon: Activity },
                    { id: 'charts', label: t('చార్టులు & ట్రేడ్స్', 'Charts & History'), icon: TrendingUp },
                    { id: 'brain', label: t('AI బ్రెయిన్', 'AI Brain'), icon: Sparkles },
                    { id: 'journal-notes', label: t('జర్నల్ & నోట్స్', 'Journal & Notes'), icon: BookOpen },
                  ]
                    .filter((item) => !workspaceSearch.trim() || item.label.toLowerCase().includes(workspaceSearch.toLowerCase()))
                    .map((item) => {
                      const Icon = item.icon;
                      const active = dashboardTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSetDashboardTab(item.id as DashboardSubTab)}
                          className={`w-full flex items-center gap-2.5 px-2 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                            active
                              ? 'text-[#a78bfa]'
                              : 'text-[#efedfd99] hover:text-[#f4f0ff]'
                          }`}
                        >
                          <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#a78bfa]' : 'text-[#efedfd99]'}`} />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}

                  <button
                    type="button"
                    onClick={() => handleSetDashboardTab('split')}
                    className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg font-medium text-[#efedfd99] hover:text-[#f4f0ff] transition-colors cursor-pointer"
                  >
                    <Columns className="w-3.5 h-3.5 text-[#efedfd99]" />
                    <span>{t('స్ప్లిట్ వ్యూ', 'Split 2 Panes')}</span>
                  </button>
                </nav>

                <div className="border-t border-white/[0.06]" />

                {/* Clean Muted Pinned Links / Status */}
                <div className="space-y-2.5 text-[11px]">
                  <div className="text-[10px] uppercase tracking-wider text-[#efedfd99] font-medium px-1">
                    {t('పిన్ చేసిన స్టేటస్', 'Pinned Status')}
                  </div>
                  <div className="flex items-center justify-between px-1 py-1">
                    <span className="text-[#efedfd99]">AI Engine</span>
                    <span className="font-mono font-medium text-[#a78bfa]">{aiStatus?.status || 'ACTIVE'}</span>
                  </div>
                  <div className="flex items-center justify-between px-1 py-1">
                    <span className="text-[#efedfd99]">Cash</span>
                    <span className="font-mono font-medium text-[#f4f0ff]">
                      ₹{(portfolio?.cash_balance ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('options')}
                    className="w-full py-2 px-3 rounded-lg reflect-btn text-[11px] font-medium text-[#f4f0ff] flex items-center justify-between cursor-pointer mt-2"
                  >
                    <span>{t('ఆప్షన్స్ డెస్క్ తెరవండి', 'Open Options Desk')}</span>
                    <Zap className="w-3.5 h-3.5 text-[#ba9cff]" />
                  </button>
                </div>
              </aside>

              {/* CENTER MAIN PANE (6 cols): Hero + Charts + Ledger / Modules */}
              <div className="lg:col-span-6 p-4 sm:p-6 space-y-6 sm:space-y-5 min-w-0">
                {isExpandedHero && (
                  <div className="space-y-4 animate-fade-in">
                    <HeroPortfolioCard />
                    <ThreeOptionCards
                      onOpenInvest={() => setShowInvestModal(true)}
                      onOpenPortfolio={() => setShowPortfolioModal(true)}
                      onOpenWithdraw={() => setShowWithdrawModal(true)}
                    />
                  </div>
                )}

                {dashboardTab === 'ledger' && <DashboardDailyLedgerCard />}
                {dashboardTab === 'trading' && (
                  <div className="space-y-4 animate-fade-in">
                    <MarketScannerCard />
                  </div>
                )}
                {dashboardTab === 'charts' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="flex items-center gap-1 bg-[#ffffff05] p-1 rounded-full border border-white/10 text-xs w-fit">
                      {(['equity', 'live_market', 'both'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setChartViewMode(m)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                            chartViewMode === m
                              ? 'bg-[#9382ff]/25 text-[#f4f0ff] border border-[#ba9cff]/40'
                              : 'text-[#efedfd99] hover:text-white'
                          }`}
                        >
                          {m === 'equity' ? 'Equity' : m === 'live_market' ? 'Market' : 'Both'}
                        </button>
                      ))}
                    </div>
                    {(chartViewMode === 'equity' || chartViewMode === 'both') && <PerformanceChart />}
                    {(chartViewMode === 'live_market' || chartViewMode === 'both') && <LiveStockChart />}
                    <RealizedPnLCard />
                    <OrderHistory />
                  </div>
                )}
                {dashboardTab === 'brain' && (
                  <div className="space-y-4 animate-fade-in">
                    <AutoPilotBanner />
                    <AiDailyLearningCard />
                    <DailySummaryCard onOpenJournal={() => setShowJournalModal(true)} />
                    <BottomStatusGrid onOpenDiagnostics={() => setShowDiagnosticsModal(true)} />
                  </div>
                )}
                {dashboardTab === 'journal-notes' && (
                  <Suspense fallback={<div className="py-12 text-center text-xs text-[#efedfd99]">Loading Journal &amp; Notes...</div>}>
                    <JournalNotesView
                      initialDate={selectedJournalDate}
                      onReflectionSaved={refreshReflectionDates}
                    />
                  </Suspense>
                )}
                {dashboardTab === 'all' && (
                  <div className="space-y-4 animate-fade-in">
                    <PerformanceChart />
                    <DashboardDailyLedgerCard />
                    <MarketScannerCard />
                    <AutoPilotBanner />
                    <RealizedPnLCard />
                    <OrderHistory />
                  </div>
                )}
              </div>

              {/* RIGHT CONTEXT SIDEBAR (3 cols): Borderless Calendar + OrderForm + Open Positions */}
              <aside className="lg:col-span-3 p-5 space-y-5 border-t lg:border-t-0 border-white/[0.06]">
                {/* Reflect Borderless Trading Calendar / Day Tracker */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#f4f0ff]">
                      <Calendar className="w-3.5 h-3.5 text-[#a78bfa]" />
                      <span>{new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#efedfd99]">
                      LIVE SESSION
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-mono">
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                      <span key={i} className="text-[#efedfd99] py-0.5">{d}</span>
                    ))}
                    {Array.from({ length: 14 }, (_, i) => {
                      const nowIst = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
                      const today = nowIst.getDate();
                      const dayNum = Math.max(1, today - 6 + i);
                      const cellDate = new Date(nowIst.getFullYear(), nowIst.getMonth(), dayNum);
                      const cellDateStr = `${cellDate.getFullYear()}-${String(cellDate.getMonth() + 1).padStart(2, '0')}-${String(cellDate.getDate()).padStart(2, '0')}`;
                      const isToday = dayNum === today;
                      const hasReflection = reflectionDates.has(cellDateStr);
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            setSelectedJournalDate(cellDateStr);
                            handleSetDashboardTab('journal-notes');
                          }}
                          title={`Open Journal & Reflection for ${cellDateStr}`}
                          className={`py-1 rounded-md flex flex-col items-center justify-center transition cursor-pointer ${
                            isToday
                              ? 'bg-[#7c6df0] text-white font-semibold'
                              : 'text-[#efedfdb3] hover:bg-white/[0.06]'
                          }`}
                        >
                          <span>{dayNum}</span>
                          {hasReflection && (
                            <span className={`w-1 h-1 rounded-full mt-0.5 ${isToday ? 'bg-white' : 'bg-[#ba9cff]'}`} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-white/[0.06]" />

                {/* Quick Order Execution & Open Positions */}
                <OrderForm />

                <div className="border-t border-white/[0.06]" />

                <OpenPositionsCard />
              </aside>
            </div>
          ) : (
            /* Multi-Tab Split Mode: 2 Tabs Side-by-Side */
            <div className="p-4 sm:p-5 space-y-4 animate-fade-in">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#f4f0ff]">
                  {t('స్ప్లిట్ 2 ప్యానెల్ వ్యూ', 'Split 2-Pane Workspace')}
                </span>
                <button
                  type="button"
                  onClick={() => handleSetDashboardTab('all')}
                  className="px-3 py-1 rounded-full reflect-btn text-xs font-medium text-[#f4f0ff] cursor-pointer"
                >
                  {t('← అన్ని వ్యూస్ (All Views)', '← Back to All Views')}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-xl reflect-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#ba9cff]">
                    {t('ఎడమ ప్యానెల్ (Left):', 'Left Pane:')}
                  </span>
                  <select
                    value={splitLeftTab}
                    onChange={(e) => setSplitLeftTab(e.target.value as any)}
                    className="bg-[#030014] text-white text-xs rounded-lg px-2.5 py-1 border border-white/10"
                  >
                    <option value="ledger">📑 Daily Ledger</option>
                    <option value="trading">⚡ Live Trading & Scanner</option>
                    <option value="charts">📊 Realized Trades & Charts</option>
                    <option value="brain">🧠 AGI Brain & Automation</option>
                    <option value="options">⚡ NIFTY Options Desk</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#ba9cff]">
                    {t('కుడి ప్యానెల్ (Right):', 'Right Pane:')}
                  </span>
                  <select
                    value={splitRightTab}
                    onChange={(e) => setSplitRightTab(e.target.value as any)}
                    className="bg-[#030014] text-white text-xs rounded-lg px-2.5 py-1 border border-white/10"
                  >
                    <option value="options">⚡ NIFTY Options Desk</option>
                    <option value="trading">⚡ Live Trading & Scanner</option>
                    <option value="ledger">📑 Daily Ledger</option>
                    <option value="charts">📊 Realized Trades & Charts</option>
                    <option value="brain">🧠 AGI Brain & Automation</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div className="space-y-4 min-w-0 overflow-x-auto">
                  {renderTabContent(splitLeftTab)}
                </div>
                <div className="space-y-4 min-w-0 overflow-x-auto">
                  {renderTabContent(splitRightTab)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleSetDashboardTab('all')}
                className="px-3 py-1.5 rounded-full reflect-btn text-xs font-bold text-white cursor-pointer"
              >
                {t('← 3-కాలమ్ వర్క్‌స్పేస్ కు వెళ్ళండి', '← Back to 3-Column Workspace')}
              </button>
            </div>
          )}
          </div>
        </div>
      )}

      {/* Master Tab 2: Options Trading Desk (F&O Virtual Desk) */}
      {activeTab === 'options' && (
        <Suspense fallback={<div className="py-16 text-center text-xs text-[#efedfd99]">Loading Options Desk...</div>}>
          <div className="space-y-6 animate-fade-in">
            <OptionsDeskView />
          </div>
        </Suspense>
      )}

      {/* Tab: AI Adviser & Copilot (Hub 2) */}
      {activeTab === 'ai-adviser' && (
        <Suspense fallback={<div className="py-16 text-center text-xs text-[#efedfd99]">Loading AI Copilot...</div>}>
          <AiAdviserFullView />
        </Suspense>
      )}

      {/* Tab: Market Intelligence (Hub 3 - Consolidates Markets, Scanner, Watchlist, News) */}
      {(activeTab === 'markets' || activeTab === 'scanner' || activeTab === 'watchlist' || activeTab === 'research') && (
        <Suspense fallback={<div className="py-16 text-center text-xs text-[#efedfd99]">Loading Market Intelligence...</div>}>
          <div className="space-y-6 animate-fade-in">
            <MarketsView />
            <ScannerTable />
            <NewsResearchView />
            <WatchlistView />
          </div>
        </Suspense>
      )}

      {/* Tab: Risk & Performance Reports (Hub 4 - Consolidates Risk Centre, Reports, Strategies, Backtesting) */}
      {(activeTab === 'risk-centre' || activeTab === 'reports' || activeTab === 'strategies' || activeTab === 'backtest') && (
        <Suspense fallback={<div className="py-16 text-center text-xs text-[#efedfd99]">Loading Risk &amp; Reports...</div>}>
          <div className="space-y-6 animate-fade-in">
            <RiskCentreView />
            <ReportsView />
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white mb-1">
                {t('క్వాంటిటేటివ్ స్ట్రాటజీ ల్యాబ్ & బ్యాక్‌టెస్ట్', 'Quantitative Strategy Lab & Backtesting')}
              </h2>
              <div className="grid grid-cols-1 gap-4">
                {strategies.map((strat) => (
                  <StrategyCard key={strat.name} strategy={strat} />
                ))}
              </div>
              <CostGateWidget />
            </div>
            <BacktestRunner />
          </div>
        </Suspense>
      )}

      {/* Tab: Financial Tools & Settings (Hub 5 - Consolidates Planner, Alerts, Documents, Settings) */}
      {(activeTab === 'planner' || activeTab === 'alerts' || activeTab === 'documents') && (
        <Suspense fallback={<div className="py-16 text-center text-xs text-[#efedfd99]">Loading Tools...</div>}>
          <div className="space-y-6 animate-fade-in">
            <FinancialPlannerView />
            <AlertsManagerView />
            <DocumentsView />
            <SettingsView />
          </div>
        </Suspense>
      )}

      {/* Tab: Direct Profile & Settings View */}
      {activeTab === 'settings' && (
        <Suspense fallback={<div className="py-16 text-center text-xs text-[#efedfd99]">Loading Settings...</div>}>
          <div className="space-y-6 animate-fade-in">
            <SettingsView />
          </div>
        </Suspense>
      )}

      {/* Tab: Live Order Block & Liquidity Terminal (SMC) */}
      {activeTab === 'orderblock' && (
        <Suspense fallback={<div className="py-16 text-center text-xs text-[#efedfd99]">Loading Order Blocks...</div>}>
          <div className="space-y-6 animate-fade-in">
            <OrderBlockView />
          </div>
        </Suspense>
      )}

      {/* Tab: AI Learning Mechanism & Self-Correction Engine */}
      {activeTab === 'ai-learning' && (
        <Suspense fallback={<div className="py-16 text-center text-xs text-[#efedfd99]">Loading AI Learning...</div>}>
          <div className="space-y-6 animate-fade-in">
            <AiLearningView />
          </div>
        </Suspense>
      )}

      {/* Optional Market Desks (Enabled via Settings) */}
      {(activeTab === 'crypto' || activeTab === 'forex' || activeTab === 'global') && (
        <Suspense fallback={<div className="py-16 text-center text-xs text-[#efedfd99]">Loading Market Desk...</div>}>
          <div className="space-y-6 animate-fade-in">
            <MarketDeskView market={activeTab} />
          </div>
        </Suspense>
      )}


      {/* Modals */}
      {showRiskModal && <RiskSettingsModal onClose={() => setShowRiskModal(false)} />}
      <InvestModal isOpen={showInvestModal} onClose={() => setShowInvestModal(false)} />
      <WithdrawModal isOpen={showWithdrawModal} onClose={() => setShowWithdrawModal(false)} />
      {showPortfolioModal && portfolio && (
        <CostBreakdownModal portfolio={portfolio} onClose={() => setShowPortfolioModal(false)} />
      )}
      <DiagnosticsModal isOpen={showDiagnosticsModal} onClose={() => setShowDiagnosticsModal(false)} />
      <AiChatModal
        isOpen={showAiChatModal}
        onClose={() => setShowAiChatModal(false)}
        onOpenVoice={() => setShowVoiceModal(true)}
        onOpenTour={() => setShowTourModal(true)}
      />
      <VoiceConversationModal
        isOpen={showVoiceModal}
        onClose={() => setShowVoiceModal(false)}
        onOpenTextChat={() => setShowAiChatModal(true)}
      />
      <TradingJournalModal isOpen={showJournalModal} onClose={() => setShowJournalModal(false)} />
      <ProductTourModal
        isOpen={showTourModal}
        onClose={() => setShowTourModal(false)}
        onOpenVoice={() => setShowVoiceModal(true)}
        onOpenChat={() => setShowAiChatModal(true)}
      />
      <CommandPaletteModal
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        onSelectDashboardSubTab={(tab) => handleSetDashboardTab(tab as DashboardSubTab)}
        onSelectMasterTab={(tab) => setActiveTab(tab)}
        onOpenJournalToday={() => {
          const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
          setSelectedJournalDate(todayIst);
          setActiveTab('dashboard');
          handleSetDashboardTab('journal-notes');
        }}
        onOpenInvest={() => setShowInvestModal(true)}
        onOpenRisk={() => setShowRiskModal(true)}
        onOpenChat={() => setShowAiChatModal(true)}
        onOpenVoice={() => setShowVoiceModal(true)}
      />
    </main>
  );
};


const AppShell: React.FC = () => {
  const { user, token, isInitializing } = useAuth();
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-[#0A0F1D] text-slate-200 flex items-center justify-center">
        <div className="text-xs font-mono text-cyan-300 animate-pulse">Loading AutoPilot AI Desk...</div>
      </div>
    );
  }

  if (!token || !user) {
    return <WelcomeLoginGate />;
  }

  return (
    <TradingProvider>
      <div className="min-h-screen bg-[#030014] text-[#f4f0ff] relative overflow-hidden flex flex-col reflect-dashboard">
        {/* Subtle VORASH Ambient Logo Watermark Background (easy to toggle/remove) */}
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-0 flex items-center justify-center overflow-hidden"
        >
          <img
            src="/vorash-logo.jpg"
            alt=""
            className="w-[460px] max-w-[90vw] opacity-[0.075] select-none rounded-full"
            style={{
              WebkitMaskImage: 'radial-gradient(circle, rgba(0,0,0,1) 35%, rgba(0,0,0,0) 75%)',
              maskImage: 'radial-gradient(circle, rgba(0,0,0,1) 35%, rgba(0,0,0,0) 75%)',
            }}
          />
        </div>
        {/* Obsidian Void + Sparse Stars */}
        <div className="reflect-stars" />

        {/* Mobile Native Header (< md) */}
        <MobileHeader
          onOpenAccount={() => setShowAccountModal(true)}
          onOpenLogin={() => setShowLoginModal(true)}
        />

        {/* Desktop Navigation Header (>= md) */}
        <Navbar onOpenTour={() => window.dispatchEvent(new CustomEvent('open-product-tour'))} />

        <MainContent />

        {/* Mobile Native Bottom Dock (< md) */}
        <MobileBottomNav onOpenProfile={() => setShowLoginModal(true)} />

        {/* Modals */}
        {showAccountModal && <AccountModal onClose={() => setShowAccountModal(false)} />}
        <LoginModal isOpen={showLoginModal} onClose={() => setShowLoginModal(false)} />
        <PWAInstallBanner />
      </div>
    </TradingProvider>
  );
};

export const App: React.FC = () => {
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        document.body.classList.add('tab-hidden');
      } else {
        document.body.classList.remove('tab-hidden');
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  return (
    <AuthProvider>
      <LanguageProvider>
        <AppShell />
      </LanguageProvider>
    </AuthProvider>
  );
};

export default App;
