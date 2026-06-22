import { describe, expect, it } from "vitest";
import { MarketStore } from "../src/server/market-store";

describe("行情内存仓库", () => {
  it("按提供方与货币对保存最新报价", () => {
    const store = new MarketStore();
    store.set({
      providerId: "A",
      pair: "EUR/USD",
      bid: "1.08490",
      ask: "1.08510",
      updatedAt: 1000,
      feeRate: "0.00002"
    });

    expect(store.get("A", "EUR/USD")?.ask).toBe("1.08510");
    expect(store.listByPair("EUR/USD")).toHaveLength(1);
  });
});
