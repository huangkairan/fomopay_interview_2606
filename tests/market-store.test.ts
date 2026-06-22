import { afterEach, describe, expect, it, vi } from "vitest";
import { MarketStore } from "../src/server/market-store";
import { ProviderSimulator } from "../src/server/provider-simulator";
import type { RawQuote } from "../src/shared/types";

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

  it("同一提供方与货币对再次保存时覆盖为最新报价", () => {
    const store = new MarketStore();
    store.set({
      providerId: "A",
      pair: "EUR/USD",
      bid: "1.08490",
      ask: "1.08510",
      updatedAt: 1000,
      feeRate: "0.00002"
    });
    store.set({
      providerId: "A",
      pair: "EUR/USD",
      bid: "1.08500",
      ask: "1.08520",
      updatedAt: 2000,
      feeRate: "0.00002"
    });

    expect(store.get("A", "EUR/USD")?.ask).toBe("1.08520");
    expect(store.get("A", "EUR/USD")?.updatedAt).toBe(2000);
    expect(store.listByPair("EUR/USD")).toHaveLength(1);
  });

  it("同一货币对的多个提供方报价可以并存", () => {
    const store = new MarketStore();
    store.set({
      providerId: "A",
      pair: "EUR/USD",
      bid: "1.08490",
      ask: "1.08510",
      updatedAt: 1000,
      feeRate: "0.00002"
    });
    store.set({
      providerId: "B",
      pair: "EUR/USD",
      bid: "1.08480",
      ask: "1.08530",
      updatedAt: 1100,
      feeRate: "0.00005"
    });

    expect(store.get("A", "EUR/USD")?.ask).toBe("1.08510");
    expect(store.get("B", "EUR/USD")?.ask).toBe("1.08530");
    expect(store.listByPair("EUR/USD")).toHaveLength(2);
  });
});

describe("提供方模拟器", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("start() 后会发出初始报价", () => {
    vi.useFakeTimers();
    const simulator = new ProviderSimulator();
    const quotes: RawQuote[] = [];
    simulator.onQuote((quote) => quotes.push(quote));

    simulator.start();

    expect(quotes.length).toBeGreaterThan(0);
    expect(new Set(quotes.map((quote) => quote.providerId))).toEqual(new Set(["A", "B", "C"]));

    simulator.stop();
  });

  it("重复 start() 不会重复发射初始报价", () => {
    vi.useFakeTimers();
    const simulator = new ProviderSimulator();
    const quotes: RawQuote[] = [];
    simulator.onQuote((quote) => quotes.push(quote));

    simulator.start();
    const initialCount = quotes.length;
    simulator.start();

    expect(quotes).toHaveLength(initialCount);

    simulator.stop();
  });

  it("stop() 后推进时间不再发出报价", () => {
    vi.useFakeTimers();
    const simulator = new ProviderSimulator();
    const quotes: RawQuote[] = [];
    simulator.onQuote((quote) => quotes.push(quote));

    simulator.start();
    const countAfterStart = quotes.length;
    simulator.stop();
    vi.advanceTimersByTime(5000);

    expect(quotes).toHaveLength(countAfterStart);
  });
});
