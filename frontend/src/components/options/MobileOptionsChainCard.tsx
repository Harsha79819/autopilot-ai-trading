import React from 'react';
import { OptionStrikeItem } from '../../types';

interface MobileOptionsChainCardProps {
  strikes: OptionStrikeItem[];
  atmStrike: number;
  onBuyOption: (item: OptionStrikeItem, type: 'CE' | 'PE') => void;
  loading: boolean;
}

export const MobileOptionsChainCard: React.FC<MobileOptionsChainCardProps> = ({
  strikes,
  atmStrike,
  onBuyOption,
  loading
}) => {
  return (
    <div className="space-y-2 md:hidden">
      <div className="flex items-center justify-between px-2 text-[11px] font-bold text-slate-400">
        <span className="text-emerald-400">🟢 CALL (CE)</span>
        <span className="text-slate-300">STRIKE</span>
        <span className="text-rose-400">🔴 PUT (PE)</span>
      </div>

      <div className="space-y-1.5">
        {strikes.map((s) => {
          const isAtm = s.is_atm || Math.abs(s.strike - atmStrike) < 25;
          return (
            <div
              key={s.strike}
              className={`p-2.5 rounded-2xl border transition-all ${
                isAtm
                  ? 'bg-indigo-950/40 border-indigo-500/50 shadow-md ring-1 ring-indigo-500/30'
                  : 'bg-slate-900/90 border-slate-800/80 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                {/* CE Side */}
                <div className="w-[38%] text-left">
                  <div className="flex items-baseline gap-1">
                    <span className="text-xs font-mono font-bold text-white">₹{s.ce.ltp.toFixed(2)}</span>
                    <span className="text-[9px] text-slate-500 font-mono">IV {s.ce.iv.toFixed(0)}%</span>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onBuyOption(s, 'CE')}
                    className="mt-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold text-[10px] border border-emerald-500/30 cursor-pointer disabled:opacity-50 transition-all shadow-sm"
                  >
                    + BUY CE
                  </button>
                </div>

                {/* Center Strike Badge */}
                <div className="w-[24%] text-center">
                  <div
                    className={`px-2 py-1 rounded-xl text-xs font-mono font-black border ${
                      isAtm
                        ? 'bg-indigo-600 text-white border-indigo-400 shadow'
                        : 'bg-slate-800 text-amber-300 border-slate-700'
                    }`}
                  >
                    {s.strike}
                  </div>
                  {isAtm && (
                    <span className="text-[8px] font-bold text-indigo-300 uppercase block mt-0.5 tracking-wider">
                      ATM
                    </span>
                  )}
                </div>

                {/* PE Side */}
                <div className="w-[38%] text-right flex flex-col items-end">
                  <div className="flex items-baseline gap-1">
                    <span className="text-[9px] text-slate-500 font-mono">IV {s.pe.iv.toFixed(0)}%</span>
                    <span className="text-xs font-mono font-bold text-white">₹{s.pe.ltp.toFixed(2)}</span>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onBuyOption(s, 'PE')}
                    className="mt-1 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 font-bold text-[10px] border border-rose-500/30 cursor-pointer disabled:opacity-50 transition-all shadow-sm"
                  >
                    + BUY PE
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
