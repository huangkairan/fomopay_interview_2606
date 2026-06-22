import type { AggregatedQuote, ProviderId } from "../shared/types";
import { Aggregator } from "./aggregator";
import { D } from "./money";

export class SyntheticBuilder {
  constructor(private readonly aggregator: Aggregator) {}

  buildEurJpy(): AggregatedQuote | undefined {
    const eurUsd = this.aggregator.aggregate("EUR/USD");
    const usdJpy = this.aggregator.aggregate("USD/JPY");

    if (!eurUsd || !usdJpy) return undefined;

    const bid = D(eurUsd.bid).mul(D(usdJpy.bid));
    const ask = D(eurUsd.ask).mul(D(usdJpy.ask));
    const sources = [...new Set<ProviderId>([...eurUsd.sources, ...usdJpy.sources])].sort();

    return {
      pair: "EUR/JPY",
      bid: bid.toString(),
      ask: ask.toString(),
      mid: bid.plus(ask).div(D("2")).toString(),
      ageMs: Math.max(eurUsd.ageMs, usdJpy.ageMs),
      status: eurUsd.status === "aging" || usdJpy.status === "aging" ? "aging" : "fresh",
      sources,
      synthetic: true
    };
  }
}
