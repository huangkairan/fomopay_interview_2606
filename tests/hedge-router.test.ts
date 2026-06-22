import { describe, expect, it } from "vitest";
import { HARD_TTL_MS } from "../src/server/config";
import { HedgeRouter } from "../src/server/hedge-router";
import { MarketStore } from "../src/server/market-store";

describe("含费对冲路由", () => {
  it("买入基础货币时选择含费净卖价最低的场所", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08505", updatedAt: 1000, feeRate: "0.00002" });
    store.set({ providerId: "C", pair: "EUR/USD", bid: "1.08490", ask: "1.08506", updatedAt: 1000, feeRate: "0.00001" });

    const fill = new HedgeRouter(store, { now: () => 1000 }).route({ pair: "EUR/USD", side: "buy", amount: "1000000" });

    expect(fill?.providerId).toBe("C");
    expect(fill?.netPrice).toBe("1.0850708506");
  });

  it("卖出基础货币时选择含费净买价最高的场所", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08505", updatedAt: 1000, feeRate: "0.00002" });
    store.set({ providerId: "C", pair: "EUR/USD", bid: "1.08489", ask: "1.08506", updatedAt: 1000, feeRate: "0.00001" });

    const fill = new HedgeRouter(store, { now: () => 1000 }).route({ pair: "EUR/USD", side: "sell", amount: "1000000" });

    expect(fill?.providerId).toBe("C");
    expect(fill?.netPrice).toBe("1.0848791511");
  });

  it("过滤未来报价、过期报价与买价不低于卖价的异常报价", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08505", updatedAt: 1000, feeRate: "0.00002" });
    store.set({ providerId: "B", pair: "EUR/USD", bid: "1.08495", ask: "1.08500", updatedAt: 5001, feeRate: "0.00005" });
    store.set({ providerId: "C", pair: "EUR/USD", bid: "1.08510", ask: "1.08510", updatedAt: 5000, feeRate: "0.00001" });

    const fill = new HedgeRouter(store, { now: () => 1000 + HARD_TTL_MS }).route({
      pair: "EUR/USD",
      side: "buy",
      amount: "1000000"
    });

    expect(fill).toBeUndefined();
  });

  it("同一次路由只读取一次时间快照", () => {
    const store = new MarketStore();
    store.set({ providerId: "A", pair: "EUR/USD", bid: "1.08490", ask: "1.08510", updatedAt: 1000, feeRate: "0.00002" });
    store.set({ providerId: "B", pair: "EUR/USD", bid: "1.08490", ask: "1.08500", updatedAt: 1000, feeRate: "0.00005" });
    let now = 1000 + HARD_TTL_MS - 1;

    const fill = new HedgeRouter(store, { now: () => now++ }).route({ pair: "EUR/USD", side: "buy", amount: "1000000" });

    expect(fill?.providerId).toBe("B");
    expect(now).toBe(1000 + HARD_TTL_MS);
  });
});
