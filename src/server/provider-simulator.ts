import type { Pair, ProviderId, RawQuote } from "../shared/types";
import { DIRECT_PAIRS, PROVIDER_FEES, PROVIDER_INTERVAL_MS, SEED_MIDS } from "./config";
import { D } from "./money";

type QuoteHandler = (quote: RawQuote) => void;

export class ProviderSimulator {
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly handlers: QuoteHandler[] = [];
  private running = false;
  private tick = 0;

  onQuote(handler: QuoteHandler): void {
    this.handlers.push(handler);
  }

  start(): void {
    if (this.running) return;

    this.running = true;
    (Object.keys(PROVIDER_INTERVAL_MS) as ProviderId[]).forEach((providerId) => {
      const timer = setInterval(() => this.emitProvider(providerId), PROVIDER_INTERVAL_MS[providerId]);
      this.timers.push(timer);
      this.emitProvider(providerId);
    });
  }

  stop(): void {
    this.timers.forEach((timer) => clearInterval(timer));
    this.timers.length = 0;
    this.running = false;
    this.tick = 0;
  }

  private emitProvider(providerId: ProviderId): void {
    this.tick += 1;
    for (const pair of DIRECT_PAIRS) {
      if (this.shouldDrop(providerId, pair)) continue;
      if (this.shouldFreeze(providerId)) continue;

      const mid = D(SEED_MIDS[pair]).plus(this.wave(providerId, pair));
      const halfSpread = pair === "USD/JPY" ? D("0.010") : D("0.00008");
      const quote: RawQuote = {
        providerId,
        pair,
        bid: mid.minus(halfSpread).toString(),
        ask: mid.plus(halfSpread).toString(),
        updatedAt: Date.now(),
        feeRate: PROVIDER_FEES[providerId]
      };
      this.handlers.forEach((handler) => handler(quote));
    }
  }

  private wave(providerId: ProviderId, pair: Pair) {
    const providerOffset = providerId.charCodeAt(0) - "A".charCodeAt(0);
    const pairOffset = pair.length;
    return D(Math.sin((this.tick + providerOffset + pairOffset) / 10).toFixed(8)).mul(
      pair === "USD/JPY" ? "0.030" : "0.00030"
    );
  }

  private shouldFreeze(providerId: ProviderId): boolean {
    return providerId === "B" && this.tick % 37 >= 34;
  }

  private shouldDrop(providerId: ProviderId, pair: Pair): boolean {
    return providerId === "C" && pair === "GBP/USD" && this.tick % 29 >= 26;
  }
}
