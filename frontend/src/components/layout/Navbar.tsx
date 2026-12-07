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
  LogOut
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTrading } from '../../context/TradingContext';
import { useLanguage } from '../../context/LanguageContext';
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
  const { language, toggleLanguage, t } = useLanguage();
  const [showAccount, setShowAccount] = useState(false);
  const [showWhatsApp, setShowWhatsApp] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const isStopped = portfolio?.is_kill_switched || riskStatus?.is_emergency_stopped;

  const MORE_HUBS = [
    { id: 'ai-adviser', labelTe: 'AI కోపైలట్', labelEn: 'AI Copilot', icon: BrainCircuit },
    { id: 'markets', labelTe: 'మార్కెట్స్ & స్కానర్', labelEn: 'Markets & Scanner', icon: TrendingUp },
    { id: 'risk-centre', labelTe: 'రిస్క్ & రిపోర్ట్స్', labelEn: 'Risk & Reports', icon: ShieldAlert },
    { id: 'orderblock', labelTe: 'ఆర్డర్ బ్లాక్స్', labelEn: 'Order Blocks', icon: Layers },
    { id: 'ai-learning', labelTe: 'AI లెర్నింగ్', labelEn: 'AI Learning', icon: Sparkles },
    { id: 'planner', labelTe: 'టూల్స్ & ప్లానర్', labelEn: 'Tools & Planner', icon: Sliders },
  ];

  return (
    <header className="hidden md:block sticky top-0 z-40 bg-[#030014]/10 backdrop-blur-xl border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Brand */}
          <div className="flex items-center gap-2.5 cursor-pointer shrink-0" onClick={() => setActiveTab('dashboard')}>
            <div className="w-8 h-8 rounded-xl reflect-btn p-[1px]">
              <div className="w-full h-full bg-[#030014]/80 rounded-[10px] flex items-center justify-center">
                <TrendingUp className="w-4 h-4 text-[#ba9cff]" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm tracking-tight reflect-heading">AutoPilot</span>
                <span className="text-[9px] font-bold tracking-wider uppercase px-1.5 py-0.2 rounded-full bg-[#9382ff]/15 text-[#ba9cff] border border-[#ba9cff]/30">
                  AI Finance
                </span>
              </div>
            </div>
          </div>

          {/* Desktop Navigation: Centered Floating Pill Bar */}
          <nav className="hidden md:flex items-center gap-1.5 bg-[#ffffff05] px-2 py-1 rounded-full border border-white/[0.08] backdrop-blur-md">
            {/* Master Tab 1: Main Equity Trading */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('dashboard');
                setShowMoreMenu(false);
              }}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-[#9382ff]/20 text-[#f4f0ff] border border-[#ba9cff]/40 shadow-[0_0_16px_rgba(147,130,255,0.22)]'
                  : 'text-[#efedfd99] hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-[#ba9cff]" />
              <span>1. {t('మెయిన్ ట్రేడింగ్', 'Main Trading')}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                activeTab === 'dashboard' ? 'bg-[#9382ff]/25 text-[#f4f0ff]' : 'bg-white/5 text-[#efedfd99]'
              }`}>
                {t('ఈక్విటీ', 'Equity')}
              </span>
            </button>

            {/* Master Tab 2: Options F&O Trading */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('options');
                setShowMoreMenu(false);
              }}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'options'
                  ? 'bg-[#9382ff]/20 text-[#f4f0ff] border border-[#ba9cff]/40 shadow-[0_0_16px_rgba(147,130,255,0.22)]'
                  : 'text-[#efedfd99] hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-[#e59cff]" />
              <span>2. {t('ఆప్షన్స్ ట్రేడింగ్', 'Options Trading')}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                activeTab === 'options' ? 'bg-[#9382ff]/25 text-[#f4f0ff]' : 'bg-white/5 text-[#ba9cff]'
              }`}>
                {t('F&O నిఫ్టీ', 'F&O')}
              </span>
            </button>

            {/* More Tools Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMoreMenu(prev => !prev)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  MORE_HUBS.some(h => h.id === activeTab)
                    ? 'bg-[#9382ff]/20 text-[#ba9cff] border border-[#ba9cff]/35'
                    : 'text-[#efedfd99] hover:text-white hover:bg-white/5 border border-transparent'
                }`}
              >
                <span>{t('మరిన్ని టూల్స్', 'More Tools')}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showMoreMenu ? 'rotate-180' : ''}`} />
              </button>

              {showMoreMenu && (
                <div className="absolute top-full left-0 mt-2 w-52 bg-slate-900 border border-white/10 rounded-xl shadow-2xl p-1.5 z-50 animate-fade-in space-y-0.5">
                  {MORE_HUBS.map(({ id, labelTe, labelEn, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveTab(id);
                        setShowMoreMenu(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all ${
                        activeTab === id
                          ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>{t(labelTe, labelEn)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </nav>

          {/* Right Controls: Account, Capital & Emergency Control */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Language Switcher: Telugu ⇄ English */}
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-850 hover:bg-slate-700/80 border border-slate-700 text-slate-200 transition-all cursor-pointer shadow-sm"
              title={t('భాషను మార్చుకోండి (తెలుగు ⇄ English)', 'Switch Language (English ⇄ Telugu)')}
            >
              <Globe className="w-3.5 h-3.5 text-accent-cyan" />
              <span className="font-mono text-[11px] font-bold">{language === 'te' ? 'తెలుగు' : 'EN'}</span>
            </button>

            {/* Guided Tour Launcher */}
            {onOpenTour && (
              <button
                onClick={onOpenTour}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition-all cursor-pointer shadow-sm"
                title={t('గైడెడ్ టూర్ ప్రారంభించు', 'Take Guided Tour')}
              >
                <Compass className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">{t('గైడ్ (ఫీచర్స్)', 'Guide Tour')}</span>
              </button>
            )}

            {/* Global WhatsApp Live Alerts Engine (Owner Only - hides personal phone/telemetry from external users) */}
            {isOwnerDemo && (
              <button
                onClick={() => setShowWhatsApp(true)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 transition-all cursor-pointer shadow-sm"
                title={t('మొబైల్ వాట్సాప్ రియల్-టైమ్ అలర్ట్స్ (అన్ని ట్రేడ్లు)', 'Mobile WhatsApp Real-Time Alerts (All Trades)')}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline font-bold">{t('వాట్సాప్', 'WhatsApp')}</span>
              </button>
            )}

            <button
              onClick={() => setShowAccount(true)}
              title={user?.email || 'Account & Balance'}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-accent-blue/10 hover:bg-accent-blue/20 text-accent-blue border border-accent-blue/20 transition-all cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span className="hidden sm:inline font-bold">
                {formatINR(portfolio?.cash_balance ?? 0)}
              </span>
            </button>

            {/* Kill switch button */}
            <button
              onClick={() => toggleKillSwitch(!isStopped)}
              title={isStopped ? 'Resume Paper Trading' : 'Emergency Stop Paper Trading'}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                isStopped
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30 hover:bg-rose-500/30 animate-pulse'
                  : 'bg-slate-800 text-slate-300 hover:text-rose-400 hover:bg-rose-950/20 border border-white/10'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{isStopped ? 'HALTED' : 'Stop'}</span>
            </button>

            {/* Desktop Logout Button */}
            <button
              type="button"
              onClick={logout}
              title={`Sign out (${user?.email || 'user'})`}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 transition-all cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{t('లాగ్ అవుట్', 'Logout')}</span>
            </button>
          </div>
        </div>
      </div>

      {showAccount && <AccountModal onClose={() => setShowAccount(false)} />}
      <WhatsAppSettingsModal isOpen={showWhatsApp} onClose={() => setShowWhatsApp(false)} />
    </header>
  );
};
