import React, { useState } from 'react';
import {
  Zap,
  Activity,
  TrendingUp,
  BrainCircuit,
  Menu,
  X,
  Compass,
  Briefcase,
  Star,
  LineChart,
  ShieldAlert,
  Newspaper,
  PieChart,
  Bell,
  FileText,
  Receipt,
  Settings,
  MessageSquare,
  User,
  Sparkles,
  BookOpen
} from 'lucide-react';
import { useTrading } from '../../context/TradingContext';
import { useLanguage } from '../../context/LanguageContext';

interface MobileBottomNavProps {
  onOpenWhatsApp?: () => void;
  onOpenProfile?: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenWhatsApp, onOpenProfile }) => {
  const { activeTab, setActiveTab } = useTrading();
  const { t } = useLanguage();
  const [showDrawer, setShowDrawer] = useState(false);

  const ALL_DRAWER_VIEWS = [
    { id: 'dashboard', labelTe: '1. ఓవర్‌వ్యూ డ్యాష్‌బోర్డ్', labelEn: 'Overview Dashboard', icon: Activity },
    { id: 'options', labelTe: '2. F&O ఆప్షన్స్ ట్రేడింగ్ డెస్క్', labelEn: 'Options Trading Desk', icon: Zap },
    { id: 'journal-notes', labelTe: 'జర్నల్ & డైలీ నోట్స్', labelEn: 'Journal & Notes', icon: BookOpen },
    { id: 'ai-adviser', labelTe: 'AI కోపైలట్ & సలహాదారు', labelEn: 'AI Copilot & Advisor', icon: BrainCircuit },
    { id: 'markets', labelTe: 'NSE ఈక్విటీస్ & మార్కెట్స్', labelEn: 'NSE Equities & Markets', icon: TrendingUp },
    { id: 'watchlist', labelTe: 'కస్టమ్ వాచ్‌లిస్ట్', labelEn: 'Custom Watchlist', icon: Star },
    { id: 'portfolio', labelTe: 'పోర్ట్‌ఫోలియో ఇంటెలిజెన్స్', labelEn: 'Portfolio Intelligence', icon: Briefcase },
    { id: 'orders', labelTe: 'ఆర్డర్ల చరిత్ర & సిమ్యులేటర్', labelEn: 'Orders & Simulator', icon: LineChart },
    { id: 'risk-centre', labelTe: 'రిస్క్ సెంటర్ & లిమిట్స్', labelEn: 'Risk Centre & Stress Test', icon: ShieldAlert },
    { id: 'orderblock', labelTe: 'ఆర్డర్ బ్లాక్స్ (SMC అనాలిసిస్)', labelEn: 'Order Blocks (SMC)', icon: LineChart },
    { id: 'ai-learning', labelTe: 'AI లెర్నింగ్ మెకానిజం', labelEn: 'AI Learning Logs', icon: Sparkles },
    { id: 'research', labelTe: 'మార్కెట్ న్యూస్ & రీసెర్చ్', labelEn: 'News & Research', icon: Newspaper },
    { id: 'planner', labelTe: 'పర్సనల్ ఫైనాన్స్ ప్లానర్', labelEn: 'Finance Planner', icon: PieChart },
    { id: 'alerts', labelTe: 'అలర్ట్స్ మేనేజర్', labelEn: 'Alerts Manager', icon: Bell },
    { id: 'documents', labelTe: 'డాక్యుమెంట్ ఇంటెలిజెన్స్', labelEn: 'Document Intelligence', icon: FileText },
    { id: 'reports', labelTe: 'టాక్స్ & P&L రిపోర్ట్స్', labelEn: 'Tax & PnL Reports', icon: Receipt },
    { id: 'settings', labelTe: 'సిస్టమ్ సెట్టింగ్స్', labelEn: 'Platform Settings', icon: Settings },
  ];

  return (
    <>
      {/* Mobile Drawer Slide-up Modal */}
      {showDrawer && (
        <div className="fixed inset-0 z-50 bg-[#030014]/85 backdrop-blur-md flex flex-col justify-end p-3 animate-fade-in md:hidden">
          <div className="bg-[#060314] border border-white/[0.08] rounded-3xl p-4 max-h-[82vh] overflow-y-auto space-y-3 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
              <span className="font-semibold text-[#f4f0ff] text-sm">
                {t('అన్ని ప్లాట్‌ఫామ్ విభాగాలు', 'All Institutional Views & Tools')}
              </span>
              <button
                onClick={() => setShowDrawer(false)}
                className="p-2 rounded-full bg-white/[0.05] text-[#efedfd99] hover:text-[#f4f0ff] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Profile & Settings Trigger inside drawer */}
            {onOpenProfile && (
              <button
                onClick={() => {
                  setShowDrawer(false);
                  onOpenProfile();
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 p-3 rounded-2xl text-xs font-medium text-[#f4f0ff] reflect-btn transition-all cursor-pointer"
              >
                <User className="w-4 h-4 text-[#ba9cff]" />
                <span>{t('👤 యూజర్ ప్రొఫైల్ & సెట్టింగ్స్', '👤 User Profile & Settings')}</span>
              </button>
            )}

            {/* Guided Tour Launcher */}
            <button
              onClick={() => {
                setShowDrawer(false);
                window.dispatchEvent(new CustomEvent('open-product-tour'));
              }}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 p-2.5 rounded-2xl text-xs font-medium text-[#efedfdb3] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] transition-all cursor-pointer"
            >
              <Compass className="w-4 h-4 text-[#ba9cff]" />
              <span>{t('🎓 ఇంటరాక్టివ్ గైడెడ్ టూర్', '🎓 Guided Tour & Feature Walkthrough')}</span>
            </button>

            {/* WhatsApp Live Alerts Trigger */}
            {onOpenWhatsApp && (
              <button
                onClick={() => {
                  setShowDrawer(false);
                  onOpenWhatsApp();
                }}
                className="w-full flex items-center justify-center gap-2 p-2.5 rounded-2xl text-xs font-bold text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 transition-all cursor-pointer shadow-md"
              >
                <MessageSquare className="w-4 h-4 text-emerald-400" />
                <span>{t('📱 వాట్సాప్ అలర్ట్స్ సెట్టింగ్స్', '📱 WhatsApp Telemetry Settings')}</span>
              </button>
            )}

            {/* Grid of Views */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              {ALL_DRAWER_VIEWS.map(({ id, labelTe, labelEn, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => {
                    if (id === 'journal-notes') {
                      window.dispatchEvent(new CustomEvent('open-journal-notes'));
                    } else {
                      setActiveTab(id);
                    }
                    setShowDrawer(false);
                  }}
                  className={`min-h-[44px] flex items-center gap-2 p-2.5 rounded-xl text-xs font-medium text-left transition-all cursor-pointer ${
                    activeTab === id
                      ? 'bg-[#9382ff]/20 text-[#f4f0ff] border border-[#ba9cff]/40'
                      : 'bg-white/[0.03] text-[#efedfdb3] hover:text-[#f4f0ff] border border-white/[0.06]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0 text-[#ba9cff]" />
                  <span className="truncate">{t(labelTe, labelEn)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Fixed Native Mobile Bottom Dock */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#080B12]/95 backdrop-blur-2xl border-t border-white/10 px-2 pt-1.5 pb-safe flex items-center justify-around shadow-2xl">
        
        {/* Tab 1: Options */}
        <button
          onClick={() => setActiveTab('options')}
          className={`flex flex-col items-center justify-center py-1 px-1.5 rounded-xl transition-all cursor-pointer flex-1 ${
            activeTab === 'options'
              ? 'text-cyan-400 font-bold bg-cyan-500/10'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Zap className={`w-4 h-4 mb-0.5 ${activeTab === 'options' ? 'text-cyan-400 fill-cyan-400/20' : 'text-slate-400'}`} />
          <span className="text-[10px] tracking-tight">{t('ఆప్షన్స్', 'Options')}</span>
        </button>

        {/* Tab 2: Portfolio / Dashboard */}
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center justify-center py-1 px-1.5 rounded-xl transition-all cursor-pointer flex-1 ${
            activeTab === 'dashboard'
              ? 'text-cyan-400 font-bold bg-cyan-500/10'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Activity className={`w-4 h-4 mb-0.5 ${activeTab === 'dashboard' ? 'text-cyan-400' : 'text-slate-400'}`} />
          <span className="text-[10px] tracking-tight">{t('పోర్ట్‌ఫోలియో', 'Portfolio')}</span>
        </button>

        {/* Tab 3: CENTERPIECE HERO - AI COPILOT */}
        <button
          onClick={() => setActiveTab('ai-adviser')}
          className="relative -top-2 flex flex-col items-center justify-center cursor-pointer group px-2"
        >
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all shadow-lg ${
            activeTab === 'ai-adviser'
              ? 'bg-gradient-to-tr from-cyan-500 via-blue-600 to-violet-600 ring-2 ring-cyan-300 shadow-cyan-500/50 scale-105'
              : 'bg-gradient-to-tr from-slate-900 to-slate-800 border border-cyan-500/40 text-cyan-400 shadow-cyan-500/20 group-hover:scale-105'
          }`}>
            <BrainCircuit className={`w-5 h-5 ${activeTab === 'ai-adviser' ? 'text-white fill-white/20' : 'text-cyan-400'}`} />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-950 animate-pulse"></span>
          </div>
          <span className={`text-[10px] tracking-tight mt-1 font-extrabold ${
            activeTab === 'ai-adviser' ? 'text-cyan-300' : 'text-slate-400 group-hover:text-cyan-400'
          }`}>
            AI Copilot
          </span>
        </button>

        {/* Tab 4: Markets & Scanner */}
        <button
          onClick={() => setActiveTab('markets')}
          className={`flex flex-col items-center justify-center py-1 px-1.5 rounded-xl transition-all cursor-pointer flex-1 ${
            activeTab === 'markets'
              ? 'text-cyan-400 font-bold bg-cyan-500/10'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <TrendingUp className={`w-4 h-4 mb-0.5 ${activeTab === 'markets' ? 'text-cyan-400' : 'text-slate-400'}`} />
          <span className="text-[10px] tracking-tight">{t('మార్కెట్స్', 'Markets')}</span>
        </button>

        {/* Tab 5: User Profile & Settings */}
        <button
          onClick={() => {
            if (onOpenProfile) {
              onOpenProfile();
            } else {
              setShowDrawer(true);
            }
          }}
          className="flex flex-col items-center justify-center py-1 px-1.5 rounded-xl text-slate-400 hover:text-slate-200 transition-all cursor-pointer flex-1"
        >
          <div className="relative">
            <User className="w-4 h-4 mb-0.5 text-slate-400 hover:text-cyan-400" />
            <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
          </div>
          <span className="text-[10px] tracking-tight">{t('ప్రొఫైల్', 'Profile')}</span>
        </button>

        {/* Drawer Menu Button */}
        <button
          onClick={() => setShowDrawer(true)}
          className="flex flex-col items-center justify-center py-1 px-1 rounded-xl text-slate-500 hover:text-slate-300 transition-all cursor-pointer shrink-0"
          title="All Views"
        >
          <Menu className="w-3.5 h-3.5 mb-0.5" />
          <span className="text-[8px] tracking-tight">More</span>
        </button>
      </nav>
    </>
  );
};
