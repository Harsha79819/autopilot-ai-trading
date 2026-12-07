import React, { useState } from 'react';
import { ShoppingCart, AlertCircle, ShieldCheck, Check } from 'lucide-react';
import { GlassCard } from '../common/GlassCard';
import { useTrading } from '../../context/TradingContext';
import { useLanguage } from '../../context/LanguageContext';
import { formatINR } from '../../utils/currency';

export const OrderForm: React.FC = () => {
  const { quotes, portfolio, placeOrder } = useTrading();
  const { t } = useLanguage();
  const [symbol, setSymbol] = useState<string>('SUZLON');
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [quantity, setQuantity] = useState<number>(1);
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT'>('MARKET');
  const [limitPrice, setLimitPrice] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const quote = quotes[symbol];
  const curPrice = quote ? quote.current_price : 54.50;
  const cash = portfolio ? portfolio.cash_balance : 3178.75;
  const maxAffordable = Math.floor(cash / curPrice);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      const res = await placeOrder({
        symbol,
        side,
        quantity,
        order_type: orderType,
        price: orderType === 'LIMIT' && limitPrice ? Number(limitPrice) : undefined,
      });

      if (res.status === 'FILLED') {
        setStatusMessage({
          type: 'success',
          text: `Simulated order FILLED: ${side} ${quantity} ${symbol} @ ₹${res.executed_price?.toFixed(2)}`,
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: `Order ${res.status}: ${res.rejection_reason || 'Rejected by simulator'}`,
        });
      }
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to place order',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <GlassCard glow="cyan">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 border-b border-white/5 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-accent-cyan/10 border border-accent-cyan/20 flex items-center justify-center text-accent-cyan">
            <ShoppingCart className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white">
                {t('పేపర్ ఆర్డర్ ఎగ్జిక్యూషన్', 'Manual Paper Order Execution')}
              </h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {t('సిమ్యులేటర్', 'Virtual Simulator')}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {t('వర్చువల్ సిమ్యులేటర్ (మొత్తం షేర్ల నిబంధన)', 'Virtual execution simulator with whole-share enforcement')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
          <span>{t('స్ట్రిక్ట్ పేపర్ ట్రేడింగ్ (రిస్క్ ఫ్రీ)', 'Strict Paper Trading (100% Risk-Free)')}</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 text-xs p-1">
        {/* Stacked Vertical Layout for 280px Sidebar Readability */}
        <div className="flex flex-col gap-3">
          {/* Symbol */}
          <div>
            <label className="block text-[#efedfdb3] font-medium mb-1">
              {t('స్టాక్ ఎంచుకోండి', 'Select Instrument')}
            </label>
            <select
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="w-full bg-[#030014]/80 border border-white/10 hover:border-[#ba9cff]/40 rounded-xl px-3 py-2 text-[#f4f0ff] font-medium focus:outline-none focus:border-[#ba9cff] cursor-pointer transition-colors"
            >
              {Object.keys(quotes).map((sym) => {
                const q = quotes[sym];
                const affordable = q.current_price <= cash;
                return (
                  <option key={sym} value={sym} className="bg-[#09051a] text-white py-1">
                    {sym} - ₹{q.current_price.toFixed(2)} {affordable ? `(${Math.floor(cash / q.current_price)} max)` : `(Low cash)`}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Side (clean 2-column grid, zero overlap) */}
          <div>
            <label className="block text-[#efedfdb3] font-medium mb-1">
              {t('ట్రేడ్ రకం', 'Side')}
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-white/[0.03] rounded-xl border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setSide('BUY')}
                className={`py-2 rounded-lg font-bold transition-all cursor-pointer ${
                  side === 'BUY'
                    ? 'bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/40'
                    : 'text-[#efedfd99] hover:text-white border border-transparent'
                }`}
              >
                BUY
              </button>
              <button
                type="button"
                onClick={() => setSide('SELL')}
                className={`py-2 rounded-lg font-bold transition-all cursor-pointer ${
                  side === 'SELL'
                    ? 'bg-[#F43F5E]/20 text-[#F43F5E] border border-[#F43F5E]/40'
                    : 'text-[#efedfd99] hover:text-white border border-transparent'
                }`}
              >
                SELL
              </button>
            </div>
          </div>

          {/* Quantity */}
          <div>
            <div className="flex justify-between mb-1">
              <label className="text-[#efedfdb3] font-medium">{t('పరిమాణం', 'Quantity')}</label>
              <span className="text-[#efedfd99] font-mono text-[11px]">{t('గరిష్టంగా', 'Max')}: {maxAffordable}</span>
            </div>
            <input
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-full bg-[#030014]/80 border border-white/10 hover:border-[#ba9cff]/40 rounded-xl px-3 py-2 text-[#f4f0ff] font-mono font-bold focus:outline-none focus:border-[#ba9cff]"
            />
          </div>

          {/* Submit */}
          <div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[40px] rounded-xl reflect-btn text-[#f4f0ff] font-semibold text-xs cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? t('ప్రాసెస్ అవుతోంది...', 'Executing...') : `${side} ${symbol} (${quantity} sh)`}
            </button>
          </div>
        </div>

        {/* Cost Preview Bar */}
        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-[#efedfdb3]">
          <div className="flex items-center gap-4 text-xs flex-wrap">
            <span>
              {t('అంచనా టర్నోవర్:', 'Estimated Turnover:')}{' '}
              <strong className="font-semibold text-white font-mono">{formatINR(quantity * curPrice)}</strong>
            </span>
            <span>
              {t('అందుబాటులో ఉన్న నగదు:', 'Available Cash Balance:')}{' '}
              <strong className="font-mono text-emerald-400 font-semibold">{formatINR(cash)}</strong>
            </span>
            <span className="text-[11px] text-slate-400 font-mono">
              (LTP: ₹{curPrice.toFixed(2)} · {quantity} sh)
            </span>
          </div>
        </div>

        {/* Status message */}
        {statusMessage && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <Check className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}
      </form>
    </GlassCard>
  );
};
