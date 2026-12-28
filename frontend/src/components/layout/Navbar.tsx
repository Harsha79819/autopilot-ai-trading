import React, { useState } from 'react';
import {
  Activity,
  Layers,
  LineChart,
  ShieldAlert,
  RotateCcw,
  Radio,
  Sliders,
  TrendingUp,
  User,
  BrainCircuit,
  Star,
  Briefcase,
  PieChart,
  Newspaper,
  Bell,
  FileText,
  Receipt,
  Settings,
  ChevronDown,
  Compass,
  Globe,
  Sparkles,
  MessageSquare,
  LogOut,
  BookOpen
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTrading } from '../../context/TradingContext';
import { useLanguage } from '../../context/LanguageContext';
import { getEnabledMarkets, MARKETS_UPDATED_EVENT, EnabledMarketsConfig } from '../../utils/marketTabs';
import { formatINR } from '../../utils/currency';
import { AccountModal } from './AccountModal';
import { WhatsAppSettingsModal } from '../options/WhatsAppSettingsModal';

interface NavbarProps {
  onOpenTour?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenTour }) => {
  const { user, logout } = useAuth();
  const { portfolio, activeTab, setActiveTab, resetCapital, toggleKillSwitch, riskStatus } = useTrading();
  const isOwnerDemo = user?.email === 'demo@autopilot.ai';
  const { language, t } = useLanguage();
  const [showAccount, setShowAccount] = useState(false);
  const [showWhatsApp, setShowWhatsApp] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [enabledMarkets, setEnabledMarketsState] = useState<EnabledMarketsConfig>(() => getEnabledMarkets());

  React.useEffect(() => {
    const sync = () => setEnabledMarketsState(getEnabledMarkets());
    window.addEventListener(MARKETS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(MARKETS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const isStopped = portfolio?.is_kill_switched || riskStatus?.is_emergency_stopped;

  const MORE_HUBS = [
    { id: 'journal-notes', labelTe: 'జర్నల్ & నోట్స్', labelEn: 'Journal & Notes', icon: BookOpen },
    { id: 'ai-adviser', labelTe: 'AI కోపైలట్', labelEn: 'AI Copilot', icon: BrainCircuit },
    { id: 'markets', labelTe: 'మార్కెట్స్ & స్కానర్', labelEn: 'Markets & Scanner', icon: TrendingUp },
    { id: 'risk-centre', labelTe: 'రిస్క్ & రిపోర్ట్స్', labelEn: 'Risk & Reports', icon: ShieldAlert },
    { id: 'orderblock', labelTe: 'ఆర్డర్ బ్లాక్స్', labelEn: 'Order Blocks', icon: Layers },
    { id: 'ai-learning', labelTe: 'AI లెర్నింగ్', labelEn: 'AI Learning', icon: Sparkles },
    { id: 'planner', labelTe: 'టూల్స్ & ప్లానర్', labelEn: 'Tools & Planner', icon: Sliders },
    { id: 'settings', labelTe: 'ప్రొఫైల్ & సెట్టింగ్స్', labelEn: 'Profile & Settings', icon: Settings },
  ];

  return (
    <header className="hidden md:block sticky top-0 z-40 bg-[#030014]/20 backdrop-blur-xl border-b border-white/[0.06]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Subtle Brand Left */}
          <div className="flex items-center gap-2.5 cursor-pointer shrink-0" onClick={() => setActiveTab('dashboard')}>
            <img src="/vorash-icon.jpg" alt="VORASH Logo" className="w-8 h-8 rounded-xl object-cover shadow-md shadow-cyan-500/25 border border-white/15" />
            <span className="font-bold text-sm tracking-[0.18em] text-[#f4f0ff]">VORASH</span>
          </div>

          {/* Centered Plain-Text Floating Pill Nav */}
          <nav className="hidden md:flex items-center gap-1 bg-[#ffffff05] px-1.5 py-1 rounded-full border border-white/[0.08]">
            <button
              type="button"
              onClick={() => {
                setActiveTab('dashboard');
                setShowMoreMenu(false);
              }}
              className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-[#ffffff0f] text-[#f4f0ff]'
                  : 'text-[#efedfd99] hover:text-[#f4f0ff]'
              }`}
            >
              {t('ఈక్విటీ', 'Equity')}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('options');
                setShowMoreMenu(false);
              }}
              className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'options'
                  ? 'bg-[#ffffff0f] text-[#f4f0ff]'
                  : 'text-[#efedfd99] hover:text-[#f4f0ff]'
              }`}
            >
              {t('ఆప్షన్స్', 'Options')}
            </button>

            {enabledMarkets.crypto && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('crypto');
                  setShowMoreMenu(false);
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === 'crypto'
                    ? 'bg-amber-500/20 text-amber-200'
                    : 'text-[#efedfd99] hover:text-[#f4f0ff]'
                }`}
              >
                {t('క్రిప్టో', 'Crypto')}
              </button>
            )}

            {enabledMarkets.forex && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('forex');
                  setShowMoreMenu(false);
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === 'forex'
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-[#efedfd99] hover:text-[#f4f0ff]'
                }`}
              >
                {t('ఫారెక్స్', 'Forex')}
              </button>
            )}

            {enabledMarkets.global && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('global');
                  setShowMoreMenu(false);
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === 'global'
                    ? 'bg-indigo-500/20 text-indigo-200'
                    : 'text-[#efedfd99] hover:text-[#f4f0ff]'
                }`}
              >
                {t('గ్లోబల్', 'Global')}
              </button>
            )}

            {/* More Tools Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMoreMenu(prev => !prev)}
                className={`flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  MORE_HUBS.some(h => h.id === activeTab)
                    ? 'bg-[#ffffff0f] text-[#ba9cff]'
                    : 'text-[#efedfd99] hover:text-[#f4f0ff]'
                }`}
              >
                <span>{t('మరిన్ని', 'More')}</span>
                <ChevronDown className={`w-3 h-3 transition-transform ${showMoreMenu ? 'rotate-180' : ''}`} />
              </button>

              {showMoreMenu && (
                <div className="absolute top-full left-0 mt-2 w-48 bg-[#09051a]/95 backdrop-blur-xl border border-white/[0.08] rounded-xl shadow-2xl p-1.5 z-50 space-y-0.5">
                  {MORE_HUBS.map(({ id, labelTe, labelEn, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        if (id === 'journal-notes') {
                          window.dispatchEvent(new CustomEvent('open-journal-notes'));
                        } else {
                          setActiveTab(id);
                        }
                        setShowMoreMenu(false);
                      }}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                        activeTab === id
                          ? 'bg-[#9382ff]/15 text-[#ba9cff]'
                          : 'text-[#efedfdb3] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 text-[#ba9cff] shrink-0" />
                      <span>{t(labelTe, labelEn)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </nav>

          {/* Muted Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {isOwnerDemo && (
              <button
                onClick={() => setShowWhatsApp(true)}
                className="p-1.5 rounded-full text-[#efedfd99] hover:text-[#f4f0ff] hover:bg-white/5 transition-colors cursor-pointer"
                title={t('వాట్సాప్ అలర్ట్స్', 'WhatsApp Alerts')}
              >
                <MessageSquare className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={() => setShowAccount(true)}
              title={user?.email || 'Account & Balance'}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-[#f4f0ff] bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] transition-colors cursor-pointer"
            >
              <User className="w-3.5 h-3.5 text-[#ba9cff]" />
              <span className="font-mono">{formatINR(portfolio?.cash_balance ?? 0)}</span>
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              title="Profile & Settings"
              className={`p-1.5 rounded-full border transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'text-[#efedfd99] hover:text-[#f4f0ff] bg-white/[0.03] border-white/[0.08]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => toggleKillSwitch(!isStopped)}
              title={isStopped ? 'Resume Trading' : 'Emergency Stop'}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                isStopped
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/30 animate-pulse'
                  : 'bg-white/[0.03] text-[#efedfd99] hover:text-[#f4f0ff] border-white/[0.08]'
              }`}
            >
              {isStopped ? 'HALTED' : 'Stop'}
            </button>

            <button
              type="button"
              onClick={logout}
              title={`Sign out (${user?.email || 'user'})`}
              className="p-1.5 rounded-full text-[#efedfd99] hover:text-[#f4f0ff] hover:bg-white/5 border border-transparent hover:border-white/[0.08] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {showAccount && <AccountModal onClose={() => setShowAccount(false)} />}
      <WhatsAppSettingsModal isOpen={showWhatsApp} onClose={() => setShowWhatsApp(false)} />
    </header>
  );
};
