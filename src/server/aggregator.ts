import type { AggregatedQuote, Pair, RawQuote, QuoteStatus } from "../shared/types";
import { HARD_TTL_MS, SOFT_TTL_MS } from "./config";
import { MarketStore } from "./market-store";
import { D, maxD, minD } from "./money";

export interface Clock {
  now(): number;
}

export class Aggregator {
  constructor(
    private readonly store: MarketStore,
    private readonly clock: Clock = { now: () => Date.now() }
  ) {}

  aggregate(pair: Pair): AggregatedQuote | undefined {
    const now = this.clock.now();
    const valid = this.store
      .listByPair(pair)
      .filter((quote) => this.isValidQuote(quote, now));

    if (valid.length === 0) return undefined;

    const bid = maxD(valid.map((quote) => D(quote.bid)));
    const ask = minD(valid.map((quote) => D(quote.ask)));
    if (bid.greaterThanOrEqualTo(ask)) return undefined;

    const bidQuote = valid.reduce((best, quote) => (D(quote.bid).greaterThan(D(best.bid)) ? quote : best));
    const askQuote = valid.reduce((best, quote) => (D(quote.ask).lessThan(D(best.ask)) ? quote : best));
    const maxAgeMs = Math.max(...valid.map((quote) => now - quote.updatedAt));
    const status: QuoteStatus = maxAgeMs >= SOFT_TTL_MS ? "aging" : "fresh";

    return {
      pair,
      bid: bidQuote.bid,
      ask: askQuote.ask,
      mid: bid.plus(ask).div(D("2")).toString(),
      ageMs: maxAgeMs,
      status,
      sources: valid.map((quote) => quote.providerId).sort(),
      synthetic: false
    };
  }

  private isValidQuote(quote: RawQuote, now: number): boolean {
    const ageMs = now - quote.updatedAt;
    return ageMs >= 0 && ageMs < HARD_TTL_MS && D(quote.bid).lessThan(D(quote.ask));
  }
}
