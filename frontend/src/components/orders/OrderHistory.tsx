import React, { useEffect, useState } from 'react';
import { LineChart, CheckCircle2, XCircle, Clock, StickyNote } from 'lucide-react';
import { GlassCard } from '../common/GlassCard';
import { EmptyState } from '../common/EmptyState';
import { Order, ReflectTradeNote } from '../../types';
import { api } from '../../services/api';
import { formatINR } from '../../utils/currency';
import { formatTimeOnly } from '../../utils/formatters';
import { TradeNoteModal } from '../journal/TradeNoteModal';

import { useTrading } from '../../context/TradingContext';

export const OrderHistory: React.FC = () => {
  const { lastPortfolioUpdate } = useTrading();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [notesMap, setNotesMap] = useState<Record<string, ReflectTradeNote>>({});
  const [noteTarget, setNoteTarget] = useState<{ id: number; symbol: string } | null>(null);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const [data, notesRes] = await Promise.all([
          api.getOrders(),
          api.getTradeNotes({ scope: 'ORDER' }).catch(() => ({ notes_map: {} })),
        ]);
        setOrders(data);
        setNotesMap(notesRes.notes_map || {});
      } catch (err) {
        console.error('Failed to fetch orders:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, [lastPortfolioUpdate]);

  return (
    <GlassCard className="mt-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-accent-blue/10 border border-accent-blue/20 flex items-center justify-center text-accent-blue">
            <LineChart className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Paper Order Execution Log</h3>
            <p className="text-xs text-slate-400">Virtual order audit log with slippage records</p>
          </div>
        </div>
        <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 font-medium text-slate-300">
          {orders.length} Orders
        </span>
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon={LineChart}
          title="No Orders Submitted Yet"
          description="Your virtual order book is empty. Simulated orders placed manually or via AutoPilot will appear here."
        />
      ) : (
        <div className="overflow-x-auto touch-scroll">
          {/* Mobile swipe helper */}
          <div className="sm:hidden flex items-center justify-between text-[11px] text-cyan-300 bg-cyan-950/40 border border-cyan-500/20 px-2.5 py-1 rounded-lg mb-2">
            <span>👈 👉 Scroll horizontally to view order audit details</span>
            <span className="text-[10px] text-slate-400">8 Cols</span>
          </div>
          <table className="w-full min-w-[620px] text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="pb-3 pl-2">Time</th>
                <th className="pb-3">Instrument</th>
                <th className="pb-3">Side</th>
                <th className="pb-3 text-right">Qty</th>
                <th className="pb-3 text-right">Price</th>
                <th className="pb-3 text-right">Exec Price</th>
                <th className="pb-3 text-center">Status</th>
                <th className="pb-3 pr-2 text-left">Details / Reason</th>
                <th className="pb-3 pr-2 text-right">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {orders.map((o) => {
                const isFilled = o.status === 'FILLED';
                return (
                  <tr key={o.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-2.5 pl-2 text-slate-400 font-mono text-[11px]">
                      {formatTimeOnly(o.created_at)}
                    </td>
                    <td className="py-2.5 font-bold text-white">{o.symbol}</td>
                    <td className="py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          o.side === 'BUY'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        }`}
                      >
                        {o.side}
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-semibold text-slate-200">
                      {o.requested_quantity} sh
                    </td>
                    <td className="py-2.5 text-right text-slate-300">{formatINR(o.price)}</td>
                    <td className="py-2.5 text-right font-bold text-white">
                      {o.executed_price ? formatINR(o.executed_price) : '--'}
                    </td>
                    <td className="py-2.5 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          isFilled
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                        }`}
                      >
                        {isFilled ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        {o.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-2 text-slate-400 text-[11px] max-w-xs truncate">
                      {o.rejection_reason || 'Filled at simulated bid/ask with slippage'}
                    </td>
                    <td className="py-2.5 pr-2 text-right">
                      {(() => {
                        const existing = notesMap[`ORDER:${o.id}`];
                        const hasNote = Boolean(existing && (existing.note_text || existing.tags?.length));
                        return (
                          <button
                            type="button"
                            onClick={() => setNoteTarget({ id: o.id, symbol: o.symbol })}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-medium inline-flex items-center gap-1 border cursor-pointer ${
                              hasNote
                                ? 'bg-[#9382ff]/20 text-[#ba9cff] border-[#ba9cff]/40'
                                : 'bg-white/[0.03] text-[#efedfd99] hover:text-[#f4f0ff] border-white/[0.08]'
                            }`}
                          >
                            <StickyNote className="w-3 h-3" />
                            <span>{hasNote ? 'Note' : '+ Note'}</span>
                          </button>
                        );
                      })()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {noteTarget && (
        <TradeNoteModal
          isOpen={true}
          onClose={() => setNoteTarget(null)}
          tradeScope="ORDER"
          tradeRefId={noteTarget.id}
          symbol={noteTarget.symbol}
          existingNote={notesMap[`ORDER:${noteTarget.id}`]}
          onSaved={(saved) =>
            setNotesMap((prev) => ({
              ...prev,
              [`${saved.trade_scope}:${saved.trade_ref_id}`]: saved,
            }))
          }
          onDeleted={(_, scope, refId) =>
            setNotesMap((prev) => {
              const next = { ...prev };
              delete next[`${scope}:${refId}`];
              return next;
            })
          }
        />
      )}
    </GlassCard>
  );
};
