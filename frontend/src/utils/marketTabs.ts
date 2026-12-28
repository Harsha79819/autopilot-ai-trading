export type OptionalMarketKey = 'crypto' | 'forex' | 'global';

export interface EnabledMarketsConfig {
  crypto: boolean;
  forex: boolean;
  global: boolean;
}

const STORAGE_KEY = 'autopilot_enabled_markets_v1';
export const MARKETS_UPDATED_EVENT = 'autopilot-markets-updated';

const DEFAULT_CONFIG: EnabledMarketsConfig = {
  crypto: false,
  forex: false,
  global: false,
};

export function getEnabledMarkets(): EnabledMarketsConfig {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_CONFIG };
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<EnabledMarketsConfig>;
    return {
      crypto: Boolean(parsed.crypto),
      forex: Boolean(parsed.forex),
      global: Boolean(parsed.global),
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function setEnabledMarkets(next: EnabledMarketsConfig): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(MARKETS_UPDATED_EVENT, { detail: next }));
  } catch {
    // ignore storage quota errors
  }
}
