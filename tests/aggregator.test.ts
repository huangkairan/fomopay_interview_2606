import { describe, expect, it } from "vitest";
import { Aggregator } from "../src/server/aggregator";
import { MarketStore } from "../src/server/market-store";

describe("直接盘聚合", () => {
  it("过滤过期报价后选择最高买价与最低卖价", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08520", updatedAt: 1000, feeRate: "0.00002" });
    store.set({ providerId: "B", pair: "EUR/USD", bid: "1.08495", ask: "1.08530", updatedAt: 1000, feeRate: "0.00005" });
    store.set({ providerId: "C", pair: "EUR/USD", bid: "1.08499", ask: "1.08501", updatedAt: -5000, feeRate: "0.00001" });

    const quote = new Aggregator(store, { now: () => 1500 }).aggregate("EUR/USD");

    expect(quote?.bid).toBe("1.08495");
    expect(quote?.ask).toBe("1.08520");
    expect(quote?.sources).toEqual(["A", "B"]);
    expect(quote?.status).toBe("fresh");
  });

  it("所有来源过期时停止报价", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08520", updatedAt: 0, feeRate: "0.00002" });

    const quote = new Aggregator(store, { now: () => 5000 }).aggregate("EUR/USD");

    expect(quote).toBeUndefined();
  });
});
