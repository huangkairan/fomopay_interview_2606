import { describe, expect, it } from "vitest";
import { Aggregator } from "../src/server/aggregator";
import { MarketStore } from "../src/server/market-store";
import { PricingEngine } from "../src/server/pricing-engine";
import { SyntheticBuilder } from "../src/server/synthetic-builder";

describe("合成盘与客户报价", () => {
  it("欧元兑日元买价为两条买价相乘，卖价为两条卖价相乘", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08510", updatedAt: 1000, feeRate: "0.00002" });
    store.set({ providerId: "A", pair: "USD/JPY", bid: "156.990", ask: "157.010", updatedAt: 1000, feeRate: "0.00002" });
    const aggregator = new Aggregator(store, { now: () => 1100 });

    const quote = new SyntheticBuilder(aggregator).buildEurJpy();

    expect(quote?.bid).toBe("170.318451");
    expect(quote?.ask).toBe("170.371551");
  });

  it("客户报价执行买价向下与卖价向上取整", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08510", updatedAt: 1000, feeRate: "0.00002" });
    store.set({ providerId: "A", pair: "USD/JPY", bid: "156.990", ask: "157.010", updatedAt: 1000, feeRate: "0.00002" });
    const aggregator = new Aggregator(store, { now: () => 1100 });
    const pricing = new PricingEngine(aggregator, new SyntheticBuilder(aggregator), () => "0");

    const quote = pricing.quote("EUR/JPY");

    expect(quote?.roundedBid).toMatch(/^\d+\.\d{3}$/);
    expect(quote?.roundedAsk).toMatch(/^\d+\.\d{3}$/);
    expect(quote?.roundedBid).toBe("170.329");
    expect(quote?.roundedAsk).toBe("170.361");
    expect(Number(quote?.roundedBid)).toBeLessThan(Number(quote?.roundedAsk));
  });
});
