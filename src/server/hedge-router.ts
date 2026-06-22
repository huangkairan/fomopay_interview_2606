import type { HedgeFill, Pair, RawQuote, Side } from "../shared/types";
import type { Clock } from "./aggregator";
import { HARD_TTL_MS } from "./config";
import { MarketStore } from "./market-store";
import { D, withFeeForBuy, withFeeForSell } from "./money";

export interface HedgeRequest {
  pair: Pair;
  side: Side;
  amount: string;
}

export class HedgeRouter {
  constructor(
    private readonly store: MarketStore,
    private readonly clock: Clock = { now: () => Date.now() }
  ) {}

  route(request: HedgeRequest): HedgeFill | undefined {
    const now = this.clock.now();
    const candidates = this.store
      .listByPair(request.pair)
      .filter((quote) => this.isValidQuote(quote, now))
      .map((quote) => this.toFill(quote, request));

    if (candidates.length === 0) return undefined;

    return candidates.reduce((best, next) => {
      const nextIsBetter =
        request.side === "buy"
          ? D(next.netPrice).lessThan(D(best.netPrice))
          : D(next.netPrice).greaterThan(D(best.netPrice));

      return nextIsBetter ? next : best;
    });
  }

  private isValidQuote(quote: RawQuote, now: number): boolean {
    const ageMs = now - quote.updatedAt;
    return ageMs >= 0 && ageMs < HARD_TTL_MS && D(quote.bid).lessThan(D(quote.ask));
  }

  private toFill(quote: RawQuote, request: HedgeRequest): HedgeFill {
    const rawPrice = request.side === "buy" ? D(quote.ask) : D(quote.bid);
    const feeRate = D(quote.feeRate);
    const netPrice = request.side === "buy" ? withFeeForBuy(rawPrice, feeRate) : withFeeForSell(rawPrice, feeRate);

    return {
      providerId: quote.providerId,
      pair: request.pair,
      side: request.side,
      amount: request.amount,
      rawPrice: rawPrice.toString(),
      feeRate: quote.feeRate,
      netPrice: netPrice.toString()
    };
  }
}
