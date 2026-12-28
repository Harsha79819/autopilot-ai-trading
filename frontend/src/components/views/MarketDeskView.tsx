import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, Globe2, Clock, Coins, DollarSign, AlertTriangle, Settings } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useTrading } from '../../context/TradingContext';
import type { OptionalMarketKey } from '../../utils/marketTabs';

interface CryptoRow {
  id: string;
  symbol: string;
  name: string;
  inr: number;
  change24h: number;
}

interface ForexRow {
  pair: string;
  rate: number;
  note: string;
}

const GLOBAL_WATCHLIST = [
  { symbol: 'NVDA', name: 'NVIDIA Corp.', exchange: 'NASDAQ' },
  { symbol: 'AAPL', name: 'Apple Inc.', exchange: 'NASDAQ' },
  { symbol: 'MSFT', name: 'Microsoft Corp.', exchange: 'NASDAQ' },
  { symbol: 'TSLA', name: 'Tesla Inc.', exchange: 'NASDAQ' },
  { symbol: 'SPY', name: 'S&P 500 ETF', exchange: 'NYSE Arca' },
];

export const MarketDeskView: React.FC<{ market: OptionalMarketKey }> = ({ market }) => {
  const { t } = useLanguage();
  const { setActiveTab } = useTrading();
  const [cryptoRows, setCryptoRows] = useState<CryptoRow[]>([]);
  const [forexRows, setForexRows] = useState<ForexRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>('');

  const fetchMarket = async () => {
    setError(null);
    if (market === 'global') {
      setUpdatedAt(new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST');
      return;
    }
    setLoading(true);
    try {
      if (market === 'crypto') {
        const res = await fetch(
          'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,ripple&vs_currencies=inr&include_24hr_change=true'
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = await res.json();
        const items: Array<[string, string, string]> = [
          ['bitcoin', 'BTC', 'Bitcoin'],
          ['ethereum', 'ETH', 'Ethereum'],
          ['solana', 'SOL', 'Solana'],
          ['ripple', 'XRP', 'XRP'],
        ];
        setCryptoRows(
          items.map(([id, symbol, name]) => ({
            id,
            symbol,
            name,
            inr: Number(d?.[id]?.inr || 0),
            change24h: Number(d?.[id]?.inr_24h_change || 0),
          }))
        );
      } else if (market === 'forex') {
        const res = await fetch('https://open.er-api.com/v6/latest/INR');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = await res.json();
        const rates = d?.rates || {};
        const inv = (code: string) => (rates[code] ? 1 / Number(rates[code]) : 0);
        setForexRows([
          { pair: 'USD/INR', rate: inv('USD'), note: 'US Dollar • RBI/NSE Permitted' },
          { pair: 'EUR/INR', rate: inv('EUR'), note: 'Euro • RBI/NSE Permitted' },
          { pair: 'GBP/INR', rate: inv('GBP'), note: 'British Pound • RBI/NSE Permitted' },
          { pair: 'JPY/INR', rate: inv('JPY') * 100, note: '100 Japanese Yen • RBI/NSE Permitted' },
        ]);
      }
      setUpdatedAt(new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST');
    } catch (e: any) {
      setError(e?.message || 'Unable to load live feed right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMarket();
  }, [market]);

  // US Market Live Clock check (09:30 - 16:00 ET Mon-Fri)
  const usClock = (() => {
    const nowEt = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
    const day = nowEt.getDay();
    const mins = nowEt.getHours() * 60 + nowEt.getMinutes();
    const isOpen = day >= 1 && day <= 5 && mins >= 9 * 60 + 30 && mins < 16 * 60;
    return {
      isOpen,
      label: nowEt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) + ' ET',
    };
  })();

  const meta = {
    crypto: {
      icon: Coins,
      badge: '24/7 FREE LIVE FEED',
      title: t('క్రిప్టో పేపర్ డెస్క్ (24/7)', 'Crypto Paper Desk (24/7)'),
      sub: t(
        'Bitcoin, Ethereum, Solana, XRP — ఉచిత live INR ధరలు (Zero Render bandwidth). India: 30% tax + 1% TDS.',
        'Live INR quotes fetched directly from CoinGecko (zero Render bandwidth). India rule: 30% tax + 1% TDS.'
      ),
      accent: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
    },
    forex: {
      icon: DollarSign,
      badge: 'RBI / FEMA INR PAIRS',
      title: t('ఫారెక్స్ డెస్క్ (INR Pairs)', 'Forex Desk (RBI/FEMA INR Pairs)'),
      sub: t(
        'India లో కేవలం NSE/BSE approved INR pairs మాత్రమే legal (USD/INR, EUR/INR, GBP/INR, JPY/INR).',
        'Showing only RBI/FEMA-compliant Indian INR currency pairs (reference FX rates, zero Render bandwidth).'
      ),
      accent: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10',
    },
    global: {
      icon: Globe2,
      badge: usClock.isOpen ? `US MARKET OPEN (${usClock.label})` : `US MARKET CLOSED (${usClock.label})`,
      title: t('గ్లోబల్ / US స్టాక్స్ డెస్క్', 'Global / US Stocks Desk'),
      sub: t(
        'US Market సమయం: ~19:00–01:30 IST (Mon–Fri). FX conversion charges & LRS tax rules గమనించండి.',
        'US session hours: ~19:00–01:30 IST (Mon–Fri). Live order routing requires a cross-border broker.'
      ),
      accent: usClock.isOpen
        ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10'
        : 'text-indigo-300 border-indigo-500/30 bg-indigo-500/10',
    },
  }[market];

  const Icon = meta.icon;

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-slate-900/90 border border-white/10 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${meta.accent}`}>
              <Icon className="w-3 h-3" />
              {meta.badge}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
              <ShieldCheck className="w-3 h-3" />
              Paper Mode Only
            </span>
          </div>
          <h2 className="text-lg font-black text-white">{meta.title}</h2>
          <p className="text-xs text-slate-400">{meta.sub}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {updatedAt && (
            <span className="text-[10px] font-mono text-slate-400 inline-flex items-center gap-1">
              <Clock className="w-3 h-3" /> {updatedAt}
            </span>
          )}
          <button
            type="button"
            onClick={fetchMarket}
            disabled={loading}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {t('రిఫ్రెష్', 'Refresh')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            {t('సెట్టింగ్స్', 'Settings')}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {market === 'crypto' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {cryptoRows.map((c) => {
            const up = c.change24h >= 0;
            return (
              <div key={c.id} className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-black text-white text-sm">{c.symbol}/INR</span>
                  <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full ${up ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
                    {up ? '+' : ''}{c.change24h.toFixed(2)}%
                  </span>
                </div>
                <div className="text-xs text-slate-400">{c.name}</div>
                <div className="text-lg font-mono font-black text-white">
                  ₹{c.inr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {market === 'forex' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {forexRows.map((f) => (
            <div key={f.pair} className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 space-y-1.5">
              <div className="font-mono font-black text-cyan-300 text-sm">{f.pair}</div>
              <div className="text-lg font-mono font-black text-white">
                ₹{f.rate.toFixed(4)}
              </div>
              <div className="text-[11px] text-slate-400">{f.note}</div>
            </div>
          ))}
        </div>
      )}

      {market === 'global' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {GLOBAL_WATCHLIST.map((g) => (
            <div key={g.symbol} className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 space-y-1">
              <div className="font-mono font-black text-white text-sm">{g.symbol}</div>
              <div className="text-xs text-slate-400">{g.name}</div>
              <div className="text-[10px] font-mono text-indigo-300 pt-1">{g.exchange}</div>
              <div className="text-[10px] text-slate-500">Broker feed not connected</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
