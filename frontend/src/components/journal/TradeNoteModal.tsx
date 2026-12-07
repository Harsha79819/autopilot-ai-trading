import React, { useEffect, useState } from 'react';
import { X, StickyNote, Trash2, Sparkles, Tag, Link2, Check } from 'lucide-react';
import { api } from '../../services/api';
import { ReflectTradeNote, TradeEmotionTag, TradeNoteScope } from '../../types';
import { useLanguage } from '../../context/LanguageContext';

interface TradeNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  tradeScope: TradeNoteScope;
  tradeRefId: string | number;
  symbol: string;
  existingNote?: ReflectTradeNote | null;
  onSaved?: (saved: ReflectTradeNote) => void;
  onDeleted?: (noteId: number, scope: TradeNoteScope, refId: string) => void;
}

const EMOTIONS: { value: TradeEmotionTag; label: string }[] = [
  { value: 'DISCIPLINED', label: 'Disciplined' },
  { value: 'PATIENT', label: 'Patient' },
  { value: 'FOMO', label: 'FOMO' },
  { value: 'GREED', label: 'Greed' },
  { value: 'FEAR', label: 'Fear' },
  { value: 'OVERCONFIDENT', label: 'Overconfident' },
];

const QUICK_TAGS = ['#dip-buy', '#stop-loss', '#1510-exit', '#trailing-sl', '#fomo', '#patient-entry'];

export const TradeNoteModal: React.FC<TradeNoteModalProps> = ({
  isOpen,
  onClose,
  tradeScope,
  tradeRefId,
  symbol,
  existingNote,
  onSaved,
  onDeleted,
}) => {
  const { t } = useLanguage();
  const [noteText, setNoteText] = useState('');
  const [emotionTag, setEmotionTag] = useState<TradeEmotionTag | ''>('DISCIPLINED');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  useEffect(() => {
    if (isOpen) {
      setNoteText(existingNote?.note_text || '');
      setEmotionTag(existingNote?.emotion_tag || 'DISCIPLINED');
      setError(null);
    }
  }, [isOpen, existingNote, tradeRefId]);

  if (!isOpen) return null;

  const insertToken = (token: string) => {
    setNoteText((prev) => {
      const trimmed = prev.trimEnd();
      if (trimmed.includes(token)) return prev;
      return trimmed ? `${trimmed} ${token}` : token;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const saved = await api.upsertTradeNote(tradeScope, String(tradeRefId), {
        symbol,
        note_text: noteText,
        emotion_tag: emotionTag || null,
      });
      onSaved?.(saved);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save trade note');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!existingNote?.id) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteTradeNote(existingNote.id);
      onDeleted?.(existingNote.id, tradeScope, String(tradeRefId));
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete trade note');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#030014]/80 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-lg rounded-2xl border border-white/[0.1] bg-[#060314] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#9382ff]/15 border border-[#ba9cff]/30 flex items-center justify-center">
              <StickyNote className="w-4 h-4 text-[#ba9cff]" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#f4f0ff] flex items-center gap-2">
                <span>{symbol}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-[#efedfdb3]">
                  {tradeScope} #{tradeRefId}
                </span>
              </h3>
              <p className="text-[11px] text-[#efedfd99]">
                {t('ట్రేడ్ సెటప్, ఎమోషన్ & #tags నోట్ చేయండి', 'Capture setup rationale, lesson, #tags & [[backlinks]]')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#efedfd99] hover:text-[#f4f0ff] hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {error}
            </div>
          )}

          {/* Emotion / Discipline Selector */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-[#efedfdb3] flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-[#ba9cff]" />
              <span>{t('ట్రేడ్ ఎమోషన్ / డిసిప్లిన్', 'Emotion / Discipline Tag')}</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EMOTIONS.map((em) => {
                const active = emotionTag === em.value;
                return (
                  <button
                    key={em.value}
                    type="button"
                    onClick={() => setEmotionTag(em.value)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-[#9382ff]/20 border-[#ba9cff]/45 text-[#f4f0ff]'
                        : 'bg-white/[0.03] border-white/[0.07] text-[#efedfd99] hover:text-[#f4f0ff]'
                    }`}
                  >
                    {em.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Markdown Note Input */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-[#efedfdb3]">
              {t('ట్రేడ్ నోట్ (Markdown, #tags, [[లింక్స్]])', 'Trade Note (Markdown, #tags, [[links]])')}
            </label>
            <textarea
              rows={4}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder={t(
                'ఉదా: Day low దగ్గర బౌన్స్ ఎంట్రీ. 15:10 IST ఎగ్జిట్ నియమం పాటించాను. #dip-buy [[2026-12-07]]',
                'e.g. Dip bounce near day low, respected -20% SL and 15:10 IST square-off. #dip-buy [[NIFTY]]'
              )}
              className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-[#ba9cff]/50 focus:outline-none p-3 text-xs text-[#f4f0ff] placeholder-[#efedfd99]/60 leading-relaxed"
            />
          </div>

          {/* Quick-Insert #Tags & [[Backlinks]] */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-[#efedfd99] flex items-center gap-1 mr-1">
                <Tag className="w-3 h-3 text-[#ba9cff]" /> Tags:
              </span>
              {QUICK_TAGS.map((tg) => (
                <button
                  key={tg}
                  type="button"
                  onClick={() => insertToken(tg)}
                  className="px-2 py-0.5 rounded-md bg-white/[0.04] hover:bg-[#9382ff]/15 border border-white/[0.07] text-[10px] font-mono text-[#ba9cff] cursor-pointer"
                >
                  {tg}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-[#efedfd99] flex items-center gap-1 mr-1">
                <Link2 className="w-3 h-3 text-[#ba9cff]" /> Links:
              </span>
              {[`[[${todayIst}]]`, `[[${symbol}]]`, '[[NIFTY]]', '[[BANKNIFTY]]'].map((lk) => (
                <button
                  key={lk}
                  type="button"
                  onClick={() => insertToken(lk)}
                  className="px-2 py-0.5 rounded-md bg-white/[0.04] hover:bg-[#9382ff]/15 border border-white/[0.07] text-[10px] font-mono text-[#efedfdb3] cursor-pointer"
                >
                  {lk}
                </button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
            {existingNote?.id ? (
              <button
                type="button"
                disabled={deleting || saving}
                onClick={handleDelete}
                className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? 'Deleting...' : 'Delete'}</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-[#efedfdb3] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded-lg reflect-btn text-xs font-semibold text-[#f4f0ff] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5 text-[#ba9cff]" />
                <span>{saving ? 'Saving...' : 'Save Note'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
