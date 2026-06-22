import type { Pair, ProviderId, RawQuote } from "../shared/types";

export class MarketStore {
  private readonly quotes = new Map<string, RawQuote>();

  set(quote: RawQuote): void {
    this.quotes.set(this.key(quote.providerId, quote.pair), quote);
  }

  get(providerId: ProviderId, pair: Pair): RawQuote | undefined {
    return this.quotes.get(this.key(providerId, pair));
  }

  listByPair(pair: Pair): RawQuote[] {
    return [...this.quotes.values()].filter((quote) => quote.pair === pair);
  }

  snapshot(): RawQuote[] {
    return [...this.quotes.values()];
  }

  private key(providerId: ProviderId, pair: Pair): string {
    return `${providerId}:${pair}`;
  }
}
