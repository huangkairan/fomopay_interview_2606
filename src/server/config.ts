import type { Currency, Pair, ProviderId } from "../shared/types";

export const DIRECT_PAIRS: Pair[] = ["EUR/USD", "GBP/USD", "USD/JPY"];
export const CLIENT_PAIRS: Pair[] = ["EUR/USD", "GBP/USD", "USD/JPY", "EUR/JPY"];

export const PAIR_PRECISION: Record<Pair, number> = {
  "EUR/USD": 5,
  "GBP/USD": 5,
  "USD/JPY": 3,
  "EUR/JPY": 3
};

export const SEED_MIDS: Record<Pair, string> = {
  "EUR/USD": "1.08500",
  "GBP/USD": "1.27000",
  "USD/JPY": "157.000",
  "EUR/JPY": "170.345"
};

export const PROVIDER_FEES: Record<ProviderId, string> = {
  A: "0.00002",
  B: "0.00005",
  C: "0.00001"
};

export const PROVIDER_INTERVAL_MS: Record<ProviderId, number> = {
  A: 250,
  B: 500,
  C: 1000
};

export const SOFT_TTL_MS = 1200;
export const HARD_TTL_MS = 3000;
export const BASE_SPREAD_BP = "1.2";
export const AGING_WIDEN_BP = "1.0";
export const SYNTHETIC_HOP_WIDEN_BP = "0.6";
export const SKEW_LIMIT_BP = "0.8";
export const MIN_HEDGE_BASE_AMOUNT = "10000";

export const INITIAL_INVENTORY: Record<Currency, string> = {
  EUR: "1500000",
  USD: "-500000",
  GBP: "250000",
  JPY: "-80000000"
};
