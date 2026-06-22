import { describe, expect, it } from "vitest";
import { Aggregator } from "../src/server/aggregator";
import { SOFT_TTL_MS } from "../src/server/config";
import { MarketStore } from "../src/server/market-store";
import { D } from "../src/server/money";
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

  it("合成盘传播最大年龄、老化状态，并对来源去重排序", () => {
    const store = new MarketStore();
    store.set({ providerId: "B", pair: "EUR/USD", bid: "1.08490", ask: "1.08510", updatedAt: 1000, feeRate: "0.00005" });
    store.set({ providerId: "A", pair: "USD/JPY", bid: "156.990", ask: "157.010", updatedAt: 2000, feeRate: "0.00002" });
    store.set({ providerId: "B", pair: "USD/JPY", bid: "156.980", ask: "157.020", updatedAt: 2000, feeRate: "0.00005" });
    const aggregator = new Aggregator(store, { now: () => 2500 });

    const quote = new SyntheticBuilder(aggregator).buildEurJpy();

    expect(quote?.ageMs).toBe(1500);
    expect(quote?.status).toBe("aging");
    expect(quote?.sources).toEqual(["A", "B"]);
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
    expect(quote?.roundedBid).toBe("170.303");
    expect(quote?.roundedAsk).toBe("170.387");
    expect(quote && D(quote.roundedBid).lessThan(D(quote.roundedAsk))).toBe(true);
  });

  it("老化合成盘客户报价组合老化扩点与合成扩点", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08510", updatedAt: 1000, feeRate: "0.00002" });
    store.set({ providerId: "A", pair: "USD/JPY", bid: "156.990", ask: "157.010", updatedAt: 1000, feeRate: "0.00002" });
    const aggregator = new Aggregator(store, { now: () => 1000 + SOFT_TTL_MS });
    const pricing = new PricingEngine(aggregator, new SyntheticBuilder(aggregator), () => "0");

    const quote = pricing.quote("EUR/JPY");

    expect(quote?.status).toBe("aging");
    expect(quote?.synthetic).toBe(true);
    expect(quote?.spreadBp).toBe("2.8");
  });

  it("合成腿缺失时合成盘与客户报价均停止报价", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08510", updatedAt: 1000, feeRate: "0.00002" });
    const aggregator = new Aggregator(store, { now: () => 1100 });
    const syntheticBuilder = new SyntheticBuilder(aggregator);
    const pricing = new PricingEngine(aggregator, syntheticBuilder, () => "0");

    expect(syntheticBuilder.buildEurJpy()).toBeUndefined();
    expect(pricing.quote("EUR/JPY")).toBeUndefined();
  });

  it("直接盘客户报价返回非合成报价且不依赖合成路径", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08510", updatedAt: 1000, feeRate: "0.00002" });
    const aggregator = new Aggregator(store, { now: () => 1100 });
    const pricing = new PricingEngine(aggregator, new SyntheticBuilder(aggregator), () => "0");

    const quote = pricing.quote("EUR/USD");

    expect(quote?.pair).toBe("EUR/USD");
    expect(quote?.synthetic).toBe(false);
    expect(quote?.spreadBp).toBe("1.2");
  });
});
