import { describe, expect, it } from "vitest";
import { HARD_TTL_MS, SOFT_TTL_MS } from "../src/server/config";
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

  it("报价年龄等于硬 TTL 时拒绝报价", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08520", updatedAt: 1000, feeRate: "0.00002" });

    const quote = new Aggregator(store, { now: () => 1000 + HARD_TTL_MS }).aggregate("EUR/USD");

    expect(quote).toBeUndefined();
  });

  it("报价年龄等于软 TTL 时标记为老化", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08520", updatedAt: 1000, feeRate: "0.00002" });

    const quote = new Aggregator(store, { now: () => 1000 + SOFT_TTL_MS }).aggregate("EUR/USD");

    expect(quote?.status).toBe("aging");
    expect(quote?.ageMs).toBe(SOFT_TTL_MS);
  });

  it("过滤单个来源中买价大于等于卖价的报价", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08520", ask: "1.08520", updatedAt: 1000, feeRate: "0.00002" });

    const quote = new Aggregator(store, { now: () => 1500 }).aggregate("EUR/USD");

    expect(quote).toBeUndefined();
  });

  it("多个有效来源组合后最优买价大于等于最优卖价时拒绝报价", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.20000", ask: "1.30000", updatedAt: 1000, feeRate: "0.00002" });
    store.set({ providerId: "B", pair: "EUR/USD", bid: "1.00000", ask: "1.10000", updatedAt: 1000, feeRate: "0.00005" });

    const quote = new Aggregator(store, { now: () => 1500 }).aggregate("EUR/USD");

    expect(quote).toBeUndefined();
  });

  it("同一次聚合只读取一次时间快照", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08520", updatedAt: 1000, feeRate: "0.00002" });
    store.set({ providerId: "B", pair: "EUR/USD", bid: "1.08495", ask: "1.08530", updatedAt: 900, feeRate: "0.00005" });
    let now = 1500;

    const quote = new Aggregator(store, { now: () => now++ }).aggregate("EUR/USD");

    expect(quote?.ageMs).toBe(600);
    expect(now).toBe(1501);
  });
});
