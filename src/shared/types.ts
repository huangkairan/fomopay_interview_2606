export type Currency = "EUR" | "USD" | "GBP" | "JPY";
export type Pair = "EUR/USD" | "GBP/USD" | "USD/JPY" | "EUR/JPY";
export type ProviderId = "A" | "B" | "C";
export type Side = "buy" | "sell";
export type QuoteStatus = "fresh" | "aging" | "stale";

export interface RawQuote {
  providerId: ProviderId;
  pair: Pair;
  bid: string;
  ask: string;
  updatedAt: number;
  feeRate: string;
}

export interface AggregatedQuote {
  pair: Pair;
  bid: string;
  ask: string;
  mid: string;
  ageMs: number;
  status: QuoteStatus;
  sources: ProviderId[];
  synthetic: boolean;
}

export interface ClientQuote extends AggregatedQuote {
  spreadBp: string;
  roundedBid: string;
  roundedAsk: string;
  skew: string;
}

export interface InventoryRow {
  currency: Currency;
  amount: string;
}

export interface OrderRequest {
  pair: Pair;
  side: Side;
  baseAmount: string;
}

export interface HedgeFill {
  providerId: ProviderId;
  pair: Pair;
  side: Side;
  amount: string;
  rawPrice: string;
  feeRate: string;
  netPrice: string;
}

export interface TradeReceipt {
  id: string;
  order: OrderRequest;
  quotePrice: string;
  internalized: InventoryRow[];
  residual: InventoryRow[];
  hedges: HedgeFill[];
  inventoryAfter: InventoryRow[];
  createdAt: number;
  status: "filled" | "rejected";
  reason?: string;
}
