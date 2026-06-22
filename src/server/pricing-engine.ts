import type { ClientQuote, Pair } from "../shared/types";
import { AGING_WIDEN_BP, BASE_SPREAD_BP, PAIR_PRECISION, SYNTHETIC_HOP_WIDEN_BP } from "./config";
import { Aggregator } from "./aggregator";
import { D, bpToRate, roundAsk, roundBid } from "./money";
import { SyntheticBuilder } from "./synthetic-builder";

export type SkewReader = (pair: Pair) => string;

export class PricingEngine {
  constructor(
    private readonly aggregator: Aggregator,
    private readonly syntheticBuilder: SyntheticBuilder,
    private readonly skewReader: SkewReader
  ) {}

  quote(pair: Pair): ClientQuote | undefined {
    const baseQuote = pair === "EUR/JPY" ? this.syntheticBuilder.buildEurJpy() : this.aggregator.aggregate(pair);
    if (!baseQuote) return undefined;

    let spreadBp = D(BASE_SPREAD_BP);
    if (baseQuote.status === "aging") spreadBp = spreadBp.plus(D(AGING_WIDEN_BP));
    if (baseQuote.synthetic) spreadBp = spreadBp.plus(D(SYNTHETIC_HOP_WIDEN_BP));

    const baseBid = D(baseQuote.bid);
    const baseAsk = D(baseQuote.ask);
    const skew = D(this.skewReader(pair));
    const spreadRate = bpToRate(spreadBp);
    const halfSpread = spreadRate.div(D("2"));
    const rawBid = baseBid.mul(D("1").minus(halfSpread)).plus(skew);
    const rawAsk = baseAsk.mul(D("1").plus(halfSpread)).plus(skew);
    const protectedBid = rawBid.lessThan(baseBid) ? rawBid : baseBid;
    const protectedAsk = rawAsk.greaterThan(baseAsk) ? rawAsk : baseAsk;
    const precision = PAIR_PRECISION[pair];

    return {
      ...baseQuote,
      spreadBp: spreadBp.toString(),
      roundedBid: roundBid(protectedBid, precision).toFixed(precision),
      roundedAsk: roundAsk(protectedAsk, precision).toFixed(precision),
      skew: skew.toString()
    };
  }
}
