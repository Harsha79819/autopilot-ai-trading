import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Search,
  Tag,
  Link2,
  Save,
  Eye,
  Edit3,
  StickyNote,
  Sparkles,
  CheckCircle2,
  ArrowUpRight,
  BarChart2,
} from 'lucide-react';
import { api } from '../../services/api';
import {
  DailyReflection,
  DailyReflectionDetailResponse,
  NoteAnalyticsResponse,
  ReflectTradeNote,
  TradeNoteScope,
} from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { TradeNoteModal } from './TradeNoteModal';
import { encryptNoteE2EE, decryptNoteE2EE, isEncryptedText } from '../../utils/e2ee';

interface JournalNotesViewProps {
  initialDate?: string;
  onReflectionSaved?: () => void;
}

const MOODS = ['Disciplined', 'Patient', 'Focused', 'Choppy Market', 'FOMO', 'Overtrading'];
const FILTER_TAGS = ['#dip-buy', '#stop-loss', '#1510-exit', '#trailing-sl', '#fomo'];
const QUICK_SYMBOLS = ['NIFTY', 'BANKNIFTY', 'RELIANCE', 'TCS'];

function getTodayIst(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function formatReadableDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return dt.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return dateStr;
  }
}

/**
 * Safe React Markdown + #tag + [[backlink]] renderer (no dangerouslySetInnerHTML).
 */
function renderReflectMarkdown(
  text: string,
  onClickToken: (token: string) => void
): React.ReactNode {
  if (!text.trim()) {
    return <p className="text-xs text-[#efedfd99] italic">No reflection written for this date yet.</p>;
  }
  const lines = text.split('\n');
  const tokenRegex = /(\[\[[^\[\]]+\]\]|(?<!\w)#[a-zA-Z0-9_-]+|\*\*[^*]+\*\*)/g;

  const renderInline = (line: string, lineKey: number) => {
    const parts = line.split(tokenRegex);
    return parts.map((part, idx) => {
      if (part.startsWith('[[') && part.endsWith(']]')) {
        const target = part.slice(2, -2).trim();
        return (
          <button
            key={`${lineKey}-${idx}`}
            type="button"
            onClick={() => onClickToken(target)}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 mx-0.5 rounded bg-[#9382ff]/20 hover:bg-[#9382ff]/35 border border-[#ba9cff]/30 text-[#ba9cff] font-mono text-[11px] cursor-pointer"
          >
            [[{target}]]
          </button>
        );
      }
      if (part.startsWith('#') && part.length > 1) {
        return (
          <button
            key={`${lineKey}-${idx}`}
            type="button"
            onClick={() => onClickToken(part.toLowerCase())}
            className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded bg-white/[0.06] hover:bg-[#9382ff]/20 text-[#ba9cff] font-mono text-[11px] cursor-pointer"
          >
            {part}
          </button>
        );
      }
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={`${lineKey}-${idx}`} className="font-semibold text-[#f4f0ff]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={`${lineKey}-${idx}`}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-2 text-xs sm:text-sm text-[#efedfdb3] leading-relaxed">
      {lines.map((line, i) => {
        if (line.startsWith('### ')) {
          return (
            <h4 key={i} className="text-sm font-semibold text-[#f4f0ff] pt-1">
              {renderInline(line.slice(4), i)}
            </h4>
          );
        }
        if (line.startsWith('## ') || line.startsWith('# ')) {
          const clean = line.replace(/^#+\s*/, '');
          return (
            <h3 key={i} className="text-base font-semibold text-[#f4f0ff] pt-1">
              {renderInline(clean, i)}
            </h3>
          );
        }
        if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
          return (
            <div key={i} className="flex items-start gap-2 pl-2">
              <span className="text-[#ba9cff] mt-1">•</span>
              <span className="flex-1">{renderInline(line.trim().slice(2), i)}</span>
            </div>
          );
        }
        if (!line.trim()) return <div key={i} className="h-1" />;
        return <p key={i}>{renderInline(line, i)}</p>;
      })}
    </div>
  );
}

export const JournalNotesView: React.FC<JournalNotesViewProps> = ({
  initialDate,
  onReflectionSaved,
}) => {
  const { t } = useLanguage();
  const [selectedDate, setSelectedDate] = useState<string>(() => initialDate || getTodayIst());
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterTarget, setActiveFilterTarget] = useState<string | null>(null);
  const [reflectionsList, setReflectionsList] = useState<DailyReflection[]>([]);
  const [detail, setDetail] = useState<DailyReflectionDetailResponse | null>(null);
  const [backlinkResults, setBacklinkResults] = useState<{
    target: string;
    trade_notes: ReflectTradeNote[];
    reflections: DailyReflection[];
  } | null>(null);

  // Editor state
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState('Disciplined');
  const [isPreview, setIsPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [isAutoDraft, setIsAutoDraft] = useState(false);
  const [e2eePassphrase, setE2eePassphrase] = useState('');

  // Trade Note Modal state for right-column trades
  const [noteModalTarget, setNoteModalTarget] = useState<{
    scope: TradeNoteScope;
    refId: string;
    symbol: string;
  } | null>(null);
  const [tradeNotesMap, setTradeNotesMap] = useState<Record<string, ReflectTradeNote>>({});
  const [analytics, setAnalytics] = useState<NoteAnalyticsResponse | null>(null);

  useEffect(() => {
    if (initialDate) {
      setSelectedDate(initialDate);
    }
  }, [initialDate]);

  const loadListAndNotes = useCallback(async () => {
    try {
      const [refsRes, notesRes, analyticsRes] = await Promise.all([
        api.getDailyReflections(searchQuery.trim() ? { q: searchQuery.trim() } : undefined),
        api.getTradeNotes(),
        api.getNoteAnalytics().catch(() => null),
      ]);
      setReflectionsList(refsRes.reflections || []);
      setTradeNotesMap(notesRes.notes_map || {});
      if (analyticsRes) setAnalytics(analyticsRes);
    } catch (err) {
      console.error('Failed to load reflections list:', err);
    }
  }, [searchQuery]);

  const loadDateDetail = useCallback(async (dateStr: string) => {
    setLoadingDetail(true);
    try {
      const res: DailyReflectionDetailResponse = await api.getDailyReflection(dateStr);
      setDetail(res);
      if (res.reflection) {
        setTitle(res.reflection.title || '');
        const rawContent = res.reflection.content || '';
        const displayContent = isEncryptedText(rawContent)
          ? await decryptNoteE2EE(rawContent, e2eePassphrase)
          : rawContent;
        setContent(displayContent);
        setMood(res.reflection.mood_or_discipline_tag || 'Disciplined');
        setIsAutoDraft(false);
      } else if (res.suggested_draft) {
        setTitle(res.suggested_draft.title || '');
        setContent(res.suggested_draft.content || '');
        setMood(res.suggested_draft.mood_or_discipline_tag || 'Disciplined');
        setIsAutoDraft(true);
      } else {
        setTitle('');
        setContent('');
        setMood('Disciplined');
        setIsAutoDraft(false);
      }
    } catch (err) {
      console.error('Failed to load reflection detail:', err);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadListAndNotes();
  }, [loadListAndNotes]);

  useEffect(() => {
    loadDateDetail(selectedDate);
  }, [selectedDate, loadDateDetail]);

  const handleInspectTarget = async (target: string) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(target)) {
      setActiveFilterTarget(null);
      setBacklinkResults(null);
      setSelectedDate(target);
      return;
    }
    setActiveFilterTarget(target);
    try {
      const res = await api.getNoteBacklinks(target);
      setBacklinkResults(res);
    } catch (err) {
      console.error('Failed to query backlinks:', err);
    }
  };

  const handleSaveReflection = async () => {
    setSaving(true);
    setSaveMsg(null);
    try {
      const payloadContent = e2eePassphrase.trim()
        ? await encryptNoteE2EE(content, e2eePassphrase.trim())
        : content;
      await api.upsertDailyReflection(selectedDate, {
        title: title.trim() || `Market Review — ${selectedDate}`,
        content: payloadContent,
        mood_or_discipline_tag: mood,
      });
      setSaveMsg(t('సేవ్ చేయబడింది', 'Saved'));
      await Promise.all([loadDateDetail(selectedDate), loadListAndNotes()]);
      onReflectionSaved?.();
      setTimeout(() => setSaveMsg(null), 2500);
    } catch (err) {
      console.error('Failed to save reflection:', err);
    } finally {
      setSaving(false);
    }
  };

  const insertToken = (token: string) => {
    setIsPreview(false);
    setContent((prev) => {
      const trimmed = prev.trimEnd();
      if (trimmed.includes(token)) return prev;
      return trimmed ? `${trimmed} ${token}` : token;
    });
  };

  const combinedBacklinks = useMemo(() => {
    if (backlinkResults) return backlinkResults;
    return {
      target: selectedDate,
      trade_notes: detail?.backlinks?.trade_notes || [],
      reflections: detail?.backlinks?.reflections || [],
    };
  }, [backlinkResults, detail, selectedDate]);

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#060314]/80 backdrop-blur-xl overflow-hidden animate-fade-in">
      {/* Top Bar */}
      <div className="px-4 py-2 border-b border-white/[0.06] bg-white/[0.02] flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
          <span>🔐 Client-Side E2EE (AES-256-GCM)</span>
        </span>
        <div className="flex items-center gap-2">
          <input
            type="password"
            value={e2eePassphrase}
            onChange={(e) => setE2eePassphrase(e.target.value)}
            placeholder={t('E2EE కీ (ఐచ్ఛికం)', 'Optional E2EE Passphrase')}
            className="bg-slate-950 border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-white outline-none focus:border-emerald-400 w-44"
          />
          {e2eePassphrase.trim() && (
            <button
              type="button"
              onClick={() => loadDateDetail(selectedDate)}
              className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[10px] font-bold border border-emerald-500/30 cursor-pointer"
            >
              {t('అన్‌లాక్', 'Decrypt')}
            </button>
          )}
        </div>
      </div>
      <div className="px-5 py-3.5 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#9382ff]/15 border border-[#ba9cff]/30 flex items-center justify-center">
            <BookOpen className="w-4 h-4 text-[#ba9cff]" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#f4f0ff]">
              {t('జర్నల్ & డైలీ రిఫ్లెక్షన్స్ (Reflect Notes)', 'Journal & Daily Reflections')}
            </h2>
            <p className="text-[11px] text-[#efedfd99]">
              {t(
                'ప్రతి రోజు మార్కెట్ సమీక్ష, #ట్యాగ్స్ & [[బ్యాక్‌లింక్స్]]',
                'Distraction-free daily market notes, #tags & [[backlinks]]'
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveFilterTarget(null);
            setBacklinkResults(null);
            setSelectedDate(getTodayIst());
          }}
          className="px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-[#f4f0ff] cursor-pointer"
        >
          {t('ఈరోజు (IST)', 'Today (IST)')}
        </button>
      </div>

      {/* 3-Column Reflect Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-white/[0.06]">
        {/* LEFT COLUMN: Search, #Tag Filters, [[Symbol]] Pills & Date List */}
        <aside className="lg:col-span-3 p-4 space-y-5 border-b lg:border-b-0 border-white/[0.06]">
          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#efedfd99] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('నోట్స్ వెతకండి...', 'Search notes & #tags...')}
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.07] text-xs text-[#f4f0ff] placeholder-[#efedfd99] focus:outline-none focus:border-[#ba9cff]/40"
            />
          </div>

          {/* #Tag Filters */}
          <div className="space-y-2">
            <div className="text-[10px] uppercase tracking-wider text-[#efedfd99] font-medium flex items-center gap-1.5">
              <Tag className="w-3 h-3 text-[#ba9cff]" />
              <span>{t('#ట్యాగ్ ఫిల్టర్లు', '#Tag Filters')}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FILTER_TAGS.map((tg) => {
                const active = activeFilterTarget === tg;
                return (
                  <button
                    key={tg}
                    type="button"
                    onClick={() => handleInspectTarget(tg)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-mono border transition cursor-pointer ${
                      active
                        ? 'bg-[#9382ff]/25 border-[#ba9cff]/50 text-[#f4f0ff]'
                        : 'bg-white/[0.03] border-white/[0.07] text-[#ba9cff] hover:bg-white/[0.07]'
                    }`}
                  >
                    {tg}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick [[Symbol]] Backlinks */}
          <div className="space-y-2">
            <div className="text-[10px] uppercase tracking-wider text-[#efedfd99] font-medium flex items-center gap-1.5">
              <Link2 className="w-3 h-3 text-[#ba9cff]" />
              <span>{t('సింబల్ బ్యాక్‌లింక్స్', 'Symbol Backlinks')}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_SYMBOLS.map((sym) => {
                const active = activeFilterTarget === sym;
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => handleInspectTarget(sym)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-mono border transition cursor-pointer ${
                      active
                        ? 'bg-[#9382ff]/25 border-[#ba9cff]/50 text-[#f4f0ff]'
                        : 'bg-white/[0.03] border-white/[0.07] text-[#efedfdb3] hover:text-[#f4f0ff]'
                    }`}
                  >
                    [[{sym}]]
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Saved Reflection Dates */}
          <div className="space-y-2">
            <div className="text-[10px] uppercase tracking-wider text-[#efedfd99] font-medium flex items-center gap-1.5">
              <Calendar className="w-3 h-3 text-[#ba9cff]" />
              <span>{t('సేవ్ చేసిన రోజులు', 'Reflection Dates')}</span>
            </div>
            <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
              {reflectionsList.length === 0 ? (
                <p className="text-[11px] text-[#efedfd99] italic">
                  {t('ఇంకా రిఫ్లెక్షన్లు లేవు.', 'No saved reflections yet.')}
                </p>
              ) : (
                reflectionsList.map((r) => {
                  const active = r.reflection_date === selectedDate;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setActiveFilterTarget(null);
                        setBacklinkResults(null);
                        setSelectedDate(r.reflection_date);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg transition cursor-pointer ${
                        active ? 'bg-[#9382ff]/15 text-[#f4f0ff]' : 'hover:bg-white/[0.04] text-[#efedfdb3]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#ba9cff]" />
                          <span>{r.reflection_date}</span>
                        </span>
                        <span className="text-[10px] text-[#efedfd99]">{r.mood_or_discipline_tag}</span>
                      </div>
                      {r.title && <div className="text-[11px] text-[#efedfd99] truncate mt-0.5">{r.title}</div>}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* CENTER EDITOR PANE: Reflect Daily Note + Linked References */}
        <div className="lg:col-span-6 p-5 sm:p-6 space-y-5 min-w-0">
          {/* Date Header with Vertical Purple Accent Bar */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-stretch gap-3">
              <div className="w-1 rounded-full bg-[#9382ff]" />
              <div>
                <div className="text-lg sm:text-xl font-semibold text-[#f4f0ff] tracking-tight">
                  {formatReadableDate(selectedDate)}
                </div>
                <div className="text-[11px] font-mono text-[#efedfd99] flex items-center gap-2">
                  <span>{selectedDate} · IST</span>
                  {isAutoDraft && (
                    <span className="px-1.5 py-0.5 rounded bg-[#9382ff]/15 border border-[#ba9cff]/30 text-[#ba9cff] text-[10px]">
                      Auto-Draft (15:15 IST)
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-xs text-[#f4f0ff] focus:outline-none"
              >
                {MOODS.map((m) => (
                  <option key={m} value={m} className="bg-[#060314]">
                    {m}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setIsPreview((p) => !p)}
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-[#efedfdb3] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isPreview ? <Edit3 className="w-3.5 h-3.5 text-[#ba9cff]" /> : <Eye className="w-3.5 h-3.5 text-[#ba9cff]" />}
                <span>{isPreview ? 'Edit' : 'Preview'}</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleSaveReflection}
                className="px-3.5 py-1.5 rounded-lg reflect-btn text-xs font-semibold text-[#f4f0ff] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saveMsg ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Save className="w-3.5 h-3.5 text-[#ba9cff]" />}
                <span>{saving ? 'Saving...' : saveMsg || 'Save'}</span>
              </button>
            </div>
          </div>

          {/* Title Input */}
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('శీర్షిక (ఉదా: Market Review — NIFTY Range Day)', 'Title (e.g., Market Review — NIFTY Range Day)')}
            className="w-full bg-transparent border-b border-white/[0.08] focus:border-[#ba9cff]/50 pb-2 text-sm font-medium text-[#f4f0ff] placeholder-[#efedfd99]/60 focus:outline-none"
          />

          {/* Editor or Markdown Preview */}
          {loadingDetail ? (
            <div className="py-12 text-center text-xs text-[#efedfd99]">Loading reflection...</div>
          ) : isPreview ? (
            <div className="min-h-[200px] p-4 rounded-xl bg-white/[0.02] border border-white/[0.06]">
              {renderReflectMarkdown(content, handleInspectTarget)}
            </div>
          ) : (
            <textarea
              rows={9}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={t(
                '- ఈరోజు ఏమి బాగా పనిచేసింది?\n- ఏ తప్పులు నివారించాలి?\n- ఉదా: [[NIFTY]] లో #dip-buy క్రమశిక్షణతో తీసుకున్నాను.',
                '- What worked in [[NIFTY]] / [[BANKNIFTY]] today?\n- Today’s mistake or rule followed?\n- Use #tags and [[SYMBOL]] or [[YYYY-MM-DD]] links...'
              )}
              className="w-full rounded-xl bg-white/[0.02] border border-white/[0.07] focus:border-[#ba9cff]/40 focus:outline-none p-4 text-xs sm:text-sm text-[#f4f0ff] placeholder-[#efedfd99]/50 leading-relaxed"
            />
          )}

          {/* Quick-Insert Chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className="text-[#efedfd99] mr-1">Insert:</span>
            {['#dip-buy', '#stop-loss', '#1510-exit', '[[NIFTY]]', '[[BANKNIFTY]]'].map((tok) => (
              <button
                key={tok}
                type="button"
                onClick={() => insertToken(tok)}
                className="px-2 py-0.5 rounded bg-white/[0.04] hover:bg-[#9382ff]/15 border border-white/[0.07] text-[#ba9cff] font-mono cursor-pointer"
              >
                {tok}
              </button>
            ))}
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Reflect Signature: Linked References / Backlinks */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#f4f0ff] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#ba9cff]" />
                <span>
                  {t('లింక్డ్ రిఫరెన్సులు (Backlinks)', 'Linked References')} ·{' '}
                  <span className="font-mono text-[#ba9cff]">{combinedBacklinks.target}</span>
                </span>
              </h3>
              {backlinkResults && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveFilterTarget(null);
                    setBacklinkResults(null);
                  }}
                  className="text-[11px] text-[#efedfd99] hover:text-[#f4f0ff] cursor-pointer"
                >
                  Clear filter
                </button>
              )}
            </div>

            {combinedBacklinks.trade_notes.length === 0 && combinedBacklinks.reflections.length === 0 ? (
              <p className="text-xs text-[#efedfd99] italic">
                {t(
                  'ఈ తేదీ లేదా ట్యాగ్‌కు ఇంకా బ్యాక్‌లింక్ అయిన నోట్స్ లేవు.',
                  'No linked trade notes or reflections yet for this reference.'
                )}
              </p>
            ) : (
              <div className="space-y-2">
                {combinedBacklinks.trade_notes.map((n) => (
                  <div
                    key={`tn-${n.id}`}
                    className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#f4f0ff] font-mono">
                        {n.symbol} ({n.trade_scope} #{n.trade_ref_id})
                      </span>
                      {n.emotion_tag && (
                        <span className="px-1.5 py-0.5 rounded bg-[#9382ff]/15 text-[#ba9cff] text-[10px]">
                          {n.emotion_tag}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#efedfdb3]">{n.note_text}</p>
                    {n.tags?.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {n.tags.map((tg) => (
                          <button
                            key={tg}
                            type="button"
                            onClick={() => handleInspectTarget(tg)}
                            className="text-[10px] font-mono text-[#ba9cff] hover:underline cursor-pointer"
                          >
                            {tg}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {combinedBacklinks.reflections.map((r) => (
                  <button
                    key={`ref-${r.id}`}
                    type="button"
                    onClick={() => {
                      setActiveFilterTarget(null);
                      setBacklinkResults(null);
                      setSelectedDate(r.reflection_date);
                    }}
                    className="w-full text-left p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.04] border border-white/[0.06] space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#ba9cff] font-mono flex items-center gap-1">
                        {r.reflection_date}
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                      <span className="text-[#efedfd99]">{r.mood_or_discipline_tag}</span>
                    </div>
                    <div className="text-xs font-medium text-[#f4f0ff]">{r.title}</div>
                    <p className="text-[11px] text-[#efedfd99] line-clamp-2">{r.content}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT CONTEXT COLUMN: Trades Executed on Selected IST Date */}
        <aside className="lg:col-span-3 p-4 space-y-3 border-t lg:border-t-0 border-white/[0.06]">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#f4f0ff]">
              {t('ఈ రోజు ట్రేడ్స్', 'Trades on Date')}
            </h3>
            <span className="text-[10px] font-mono text-[#efedfd99]">
              {detail?.trades_on_date?.length || 0}
            </span>
          </div>

          {!detail?.trades_on_date?.length ? (
            <div className="py-6 text-center text-xs text-[#efedfd99] border border-dashed border-white/[0.08] rounded-xl">
              {t('ఈ రోజు ఎటువంటి ట్రేడ్స్ లేవు.', 'No trades executed on this IST date.')}
            </div>
          ) : (
            <div className="space-y-2">
              {detail.trades_on_date.map((tr) => {
                const key = `${tr.scope}:${tr.ref_id}`;
                const existing = tradeNotesMap[key];
                const hasNote = Boolean(existing && (existing.note_text || existing.tags?.length));
                const isPos = tr.pnl >= 0;
                return (
                  <div
                    key={key}
                    className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#f4f0ff] font-mono truncate">
                        {tr.symbol}
                      </span>
                      <span className={`text-xs font-mono font-semibold ${isPos ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isPos ? '+' : ''}₹{tr.pnl.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[#efedfd99]">
                      <span>{tr.scope} #{tr.ref_id}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setNoteModalTarget({
                            scope: tr.scope,
                            refId: tr.ref_id,
                            symbol: tr.symbol,
                          })
                        }
                        className={`px-2 py-0.5 rounded-md inline-flex items-center gap-1 border cursor-pointer ${
                          hasNote
                            ? 'bg-[#9382ff]/20 text-[#ba9cff] border-[#ba9cff]/40'
                            : 'bg-white/[0.04] text-[#efedfdb3] border-white/[0.08]'
                        }`}
                      >
                        <StickyNote className="w-2.5 h-2.5" />
                        <span>{hasNote ? 'Edit Note' : '+ Note'}</span>
                      </button>
                    </div>
                    {existing?.note_text && (
                      <p className="text-[11px] text-[#efedfdb3] line-clamp-2 pt-0.5">
                        {existing.note_text}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Psychology & #Tag Win-Rate Analytics */}
          {analytics && (analytics.by_tag.length > 0 || analytics.by_emotion.length > 0) && (
            <>
              <div className="border-t border-white/[0.06] pt-3" />
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#f4f0ff] flex items-center gap-1.5">
                    <BarChart2 className="w-3.5 h-3.5 text-[#ba9cff]" />
                    <span>{t('#ట్యాగ్ & ఎమోషన్ విన్-రేట్', 'Psychology & #Tag Win-Rate')}</span>
                  </h3>
                  <span className="text-[10px] font-mono text-[#efedfd99]">{analytics.total_notes} notes</span>
                </div>

                {analytics.by_tag.length > 0 && (
                  <div className="space-y-1.5">
                    {analytics.by_tag.slice(0, 4).map((b) => (
                      <button
                        key={b.tag}
                        type="button"
                        onClick={() => b.tag && handleInspectTarget(b.tag)}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.06] text-[11px] cursor-pointer"
                      >
                        <span className="font-mono text-[#ba9cff]">{b.tag}</span>
                        <span className="font-mono text-[#efedfdb3]">
                          {b.win_rate_pct !== null ? `${b.win_rate_pct}%` : `${b.count}x`}
                          {b.matched_trades > 0 && (
                            <span className={`ml-1.5 ${b.total_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              ({b.total_pnl >= 0 ? '+' : ''}₹{b.total_pnl.toFixed(0)})
                            </span>
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {analytics.by_emotion.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {analytics.by_emotion.slice(0, 4).map((e) => (
                      <span
                        key={e.emotion}
                        className="px-2 py-0.5 rounded-md bg-white/[0.03] border border-white/[0.07] text-[10px] font-mono text-[#efedfdb3]"
                      >
                        {e.emotion}: {e.win_rate_pct !== null ? `${e.win_rate_pct}%` : `${e.count}`}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>

      {noteModalTarget && (
        <TradeNoteModal
          isOpen={true}
          onClose={() => setNoteModalTarget(null)}
          tradeScope={noteModalTarget.scope}
          tradeRefId={noteModalTarget.refId}
          symbol={noteModalTarget.symbol}
          existingNote={tradeNotesMap[`${noteModalTarget.scope}:${noteModalTarget.refId}`]}
          onSaved={(saved) => {
            setTradeNotesMap((prev) => ({
              ...prev,
              [`${saved.trade_scope}:${saved.trade_ref_id}`]: saved,
            }));
            loadDateDetail(selectedDate);
          }}
          onDeleted={(_, scope, refId) => {
            setTradeNotesMap((prev) => {
              const next = { ...prev };
              delete next[`${scope}:${refId}`];
              return next;
            });
            loadDateDetail(selectedDate);
          }}
        />
      )}
    </div>
  );
};
