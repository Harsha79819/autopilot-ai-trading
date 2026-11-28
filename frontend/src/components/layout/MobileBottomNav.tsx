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
  MessageSquare
} from 'lucide-react';
import { useTrading } from '../../context/TradingContext';
import { useLanguage } from '../../context/LanguageContext';

interface MobileBottomNavProps {
  onOpenWhatsApp?: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenWhatsApp }) => {
  const { activeTab, setActiveTab } = useTrading();
  const { t } = useLanguage();
  const [showDrawer, setShowDrawer] = useState(false);

  const PRIMARY_TABS = [
    { id: 'options', labelTe: 'ఆప్షన్స్', labelEn: 'Options', icon: Zap, highlight: true },
    { id: 'dashboard', labelTe: 'మెయిన్ డెస్క్', labelEn: 'Main Desk', icon: Activity },
    { id: 'markets', labelTe: 'మార్కెట్స్', labelEn: 'Markets', icon: TrendingUp },
    { id: 'ai-adviser', labelTe: 'AI సలహాదారు', labelEn: 'AI Adviser', icon: BrainCircuit },
  ];

  const ALL_DRAWER_VIEWS = [
    { id: 'dashboard', labelTe: '1. ఓవర్‌వ్యూ డ్యాష్‌బోర్డ్', labelEn: 'Overview Dashboard', icon: Activity },
    { id: 'options', labelTe: '2. F&O ఆప్షన్స్ ట్రేడింగ్ డెస్క్', labelEn: 'Options Trading Desk', icon: Zap },
    { id: 'markets', labelTe: 'NSE ఈక్విటీస్ & మార్కెట్స్', labelEn: 'NSE Equities & Markets', icon: TrendingUp },
    { id: 'ai-adviser', labelTe: 'AI ఫైనాన్షియల్ అడ్వైజర్', labelEn: 'AI Financial Adviser', icon: BrainCircuit },
    { id: 'watchlist', labelTe: 'కస్టమ్ వాచ్‌లిస్ట్', labelEn: 'Custom Watchlist', icon: Star },
    { id: 'portfolio', labelTe: 'పోర్ట్‌ఫోలియో ఇంటెలిజెన్స్', labelEn: 'Portfolio Intelligence', icon: Briefcase },
    { id: 'orders', labelTe: 'ఆర్డర్ల చరిత్ర & సిమ్యులేటర్', labelEn: 'Orders & Simulator', icon: LineChart },
    { id: 'risk-centre', labelTe: 'రిస్క్ సెంటర్ & లిమిట్స్', labelEn: 'Risk Centre & Stress Test', icon: ShieldAlert },
    { id: 'orderblock', labelTe: 'ఆర్డర్ బ్లాక్స్ (SMC అనాలిసిస్)', labelEn: 'Order Blocks (SMC)', icon: LineChart },
    { id: 'ai-learning', labelTe: 'AI లెర్నింగ్ మెకానిజం', labelEn: 'AI Learning Logs', icon: BrainCircuit },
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
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex flex-col justify-end p-2.5 animate-fade-in md:hidden">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 max-h-[82vh] overflow-y-auto space-y-3 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="font-bold text-white text-sm">
                {t('అన్ని ప్లాట్‌ఫామ్ విభాగాలు', 'All Platform Views')}
              </span>
              <button
                onClick={() => setShowDrawer(false)}
                className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Guided Tour Launcher */}
            <button
              onClick={() => {
                setShowDrawer(false);
                window.dispatchEvent(new CustomEvent('open-product-tour'));
              }}
              className="w-full flex items-center justify-center gap-2 p-3 rounded-2xl text-xs font-bold text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 transition-all cursor-pointer shadow-md"
            >
              <Compass className="w-4 h-4 text-amber-400" />
              <span>{t('🎓 ఇంటరాక్టివ్ గైడెడ్ టూర్ ప్రారంభించండి', '🎓 Take Interactive Guided Tour')}</span>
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
                <span>{t('📱 వాట్సాప్ అలర్ట్స్ సెట్టింగ్స్', '📱 WhatsApp Alerts Settings')}</span>
              </button>
            )}

            {/* Grid of Views */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              {ALL_DRAWER_VIEWS.map(({ id, labelTe, labelEn, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => {
                    setActiveTab(id);
                    setShowDrawer(false);
                  }}
                  className={`flex items-center gap-2 p-2.5 rounded-xl text-xs font-semibold text-left transition-all cursor-pointer ${
                    activeTab === id
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'bg-slate-950/70 text-slate-300 hover:text-white border border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0 text-cyan-400" />
                  <span className="truncate">{t(labelTe, labelEn)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Fixed Native Mobile Bottom Dock */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#080B12]/95 backdrop-blur-xl border-t border-slate-800/90 px-2 pt-1.5 pb-safe flex items-center justify-around shadow-2xl">
        {PRIMARY_TABS.map(({ id, labelTe, labelEn, icon: Icon, highlight }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-xl transition-all cursor-pointer flex-1 ${
                isActive
                  ? highlight
                    ? 'text-amber-400 font-bold bg-amber-500/10'
                    : 'text-cyan-400 font-bold bg-cyan-500/10'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className={`w-4 h-4 mb-0.5 ${isActive ? (highlight ? 'text-amber-400' : 'text-cyan-400') : 'text-slate-400'}`} />
              <span className="text-[10px] tracking-tight">{t(labelTe, labelEn)}</span>
            </button>
          );
        })}

        {/* More Views Tab */}
        <button
          onClick={() => setShowDrawer(true)}
          className="flex flex-col items-center justify-center py-1.5 px-2 rounded-xl text-slate-400 hover:text-slate-200 transition-all cursor-pointer flex-1"
        >
          <Menu className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] tracking-tight">{t('మరిన్ని', 'More')}</span>
        </button>
      </nav>
    </>
  );
};
