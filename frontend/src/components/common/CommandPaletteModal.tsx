import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Layers,
  Table,
  Activity,
  TrendingUp,
  Sparkles,
  BookOpen,
  Zap,
  ShieldAlert,
  BrainCircuit,
  Sliders,
  PlusCircle,
  MessageSquare,
  Mic,
  Calendar,
  CornerDownLeft,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export interface CommandItem {
  id: string;
  label: string;
  category: string;
  keywords?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectDashboardSubTab: (tab: string) => void;
  onSelectMasterTab: (tab: string) => void;
  onOpenJournalToday: () => void;
  onOpenInvest: () => void;
  onOpenRisk: () => void;
  onOpenChat: () => void;
  onOpenVoice: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  onSelectDashboardSubTab,
  onSelectMasterTab,
  onOpenJournalToday,
  onOpenInvest,
  onOpenRisk,
  onOpenChat,
  onOpenVoice,
}) => {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items: CommandItem[] = useMemo(
    () => [
      {
        id: 'journal-today',
        label: t('ఈరోజు రిఫ్లెక్షన్ & నోట్స్ (IST)', "Open Today's Daily Reflection (IST)"),
        category: 'Reflect Notes',
        keywords: 'journal notes reflection diary today backlink',
        icon: Calendar,
        onSelect: onOpenJournalToday,
      },
      {
        id: 'sub-journal',
        label: t('జర్నల్ & నోట్స్ వర్క్‌స్పేస్', 'Journal & Notes Workspace'),
        category: 'Workspace',
        keywords: 'notes tags backlinks reflect',
        icon: BookOpen,
        onSelect: () => {
          onSelectMasterTab('dashboard');
          onSelectDashboardSubTab('journal-notes');
        },
      },
      {
        id: 'master-options',
        label: t('ఆప్షన్స్ ట్రేడింగ్ డెస్క్ (F&O)', 'Options Trading Desk (NIFTY & Stocks F&O)'),
        category: 'Desk',
        keywords: 'options nifty banknifty ce pe chain pdf',
        icon: Zap,
        onSelect: () => onSelectMasterTab('options'),
      },
      {
        id: 'sub-all',
        label: t('అన్ని వ్యూస్ (All Views)', 'Dashboard: All Views'),
        category: 'Workspace',
        keywords: 'overview dashboard home',
        icon: Layers,
        onSelect: () => {
          onSelectMasterTab('dashboard');
          onSelectDashboardSubTab('all');
        },
      },
      {
        id: 'sub-ledger',
        label: t('రోజువారీ ట్రేడింగ్ లెడ్జర్', 'Daily Trading Ledger'),
        category: 'Workspace',
        keywords: 'ledger excel csv history',
        icon: Table,
        onSelect: () => {
          onSelectMasterTab('dashboard');
          onSelectDashboardSubTab('ledger');
        },
      },
      {
        id: 'sub-trading',
        label: t('లైవ్ ట్రేడింగ్ & స్కానర్', 'Live Trading & Market Scanner'),
        category: 'Workspace',
        keywords: 'scanner live stocks dip',
        icon: Activity,
        onSelect: () => {
          onSelectMasterTab('dashboard');
          onSelectDashboardSubTab('trading');
        },
      },
      {
        id: 'sub-charts',
        label: t('చార్టులు & రియలైజ్డ్ ట్రేడ్స్', 'Charts & Realized Trades'),
        category: 'Workspace',
        keywords: 'equity trajectory pnl chart orders',
        icon: TrendingUp,
        onSelect: () => {
          onSelectMasterTab('dashboard');
          onSelectDashboardSubTab('charts');
        },
      },
      {
        id: 'sub-brain',
        label: t('AI బ్రెయిన్ & సెల్ఫ్-లెర్నింగ్', 'AI Brain & Daily Learning'),
        category: 'Workspace',
        keywords: 'ai brain summary diagnostics',
        icon: Sparkles,
        onSelect: () => {
          onSelectMasterTab('dashboard');
          onSelectDashboardSubTab('brain');
        },
      },
      {
        id: 'hub-ai',
        label: t('AI కోపైలట్ ఫుల్ వ్యూ', 'AI Copilot & Advisor'),
        category: 'Hubs',
        keywords: 'copilot chat advisor',
        icon: BrainCircuit,
        onSelect: () => onSelectMasterTab('ai-adviser'),
      },
      {
        id: 'hub-risk',
        label: t('రిస్క్ సెంటర్ & రిపోర్ట్స్', 'Risk Centre & Reports'),
        category: 'Hubs',
        keywords: 'risk stop loss drawdown',
        icon: ShieldAlert,
        onSelect: () => onSelectMasterTab('risk-centre'),
      },
      {
        id: 'act-invest',
        label: t('క్యాపిటల్ జోడించండి (+ Add)', 'Add Capital / Deposit Funds'),
        category: 'Actions',
        keywords: 'add money deposit capital',
        icon: PlusCircle,
        onSelect: onOpenInvest,
      },
      {
        id: 'act-risk',
        label: t('రిస్క్ సెట్టింగ్స్ తెరవండి', 'Open Risk Settings Modal'),
        category: 'Actions',
        keywords: 'sl stop loss settings',
        icon: Sliders,
        onSelect: onOpenRisk,
      },
      {
        id: 'act-chat',
        label: t('AI చాట్ అసిస్టెంట్', 'Open AI Chat Assistant'),
        category: 'Actions',
        keywords: 'ask ai bot',
        icon: MessageSquare,
        onSelect: onOpenChat,
      },
      {
        id: 'act-voice',
        label: t('వాయిస్ కోపైలట్', 'Open Voice Copilot'),
        category: 'Actions',
        keywords: 'voice mic hey darling',
        icon: Mic,
        onSelect: onOpenVoice,
      },
    ],
    [
      t,
      onOpenJournalToday,
      onSelectDashboardSubTab,
      onSelectMasterTab,
      onOpenInvest,
      onOpenRisk,
      onOpenChat,
      onOpenVoice,
    ]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.label.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        (it.keywords && it.keywords.toLowerCase().includes(q))
    );
  }, [items, query]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].onSelect();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-[#030014]/80 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-white/[0.12] bg-[#060314]/95 shadow-[0_24px_80px_rgba(0,0,0,0.85),0_0_40px_rgba(147,130,255,0.18)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.08]">
          <Search className="w-4 h-4 text-[#ba9cff] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('వెతకండి లేదా కమాండ్ టైప్ చేయండి...', 'Jump to view, reflection date, or action...')}
            className="w-full bg-transparent text-sm text-[#f4f0ff] placeholder-[#efedfd99] focus:outline-none"
          />
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-white/[0.05] border border-white/[0.08] text-[#efedfd99]">
            ESC
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-white/[0.04] p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#efedfd99]">
              No matching commands found.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.onSelect();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#9382ff]/20 text-[#f4f0ff]' : 'text-[#efedfdb3] hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#ba9cff]' : 'text-[#efedfd99]'}`} />
                    <span className="text-xs font-medium truncate">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono text-[#efedfd99]">{item.category}</span>
                    {isSelected && <CornerDownLeft className="w-3 h-3 text-[#ba9cff]" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
