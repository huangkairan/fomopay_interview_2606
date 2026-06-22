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
  let 当前模拟器: ProviderSimulator | undefined;

  afterEach(() => {
    当前模拟器?.stop();
    当前模拟器 = undefined;
    vi.useRealTimers();
  });

  it("start() 后会发出初始报价", () => {
    vi.useFakeTimers();
    当前模拟器 = new ProviderSimulator();
    const 报价列表: RawQuote[] = [];
    当前模拟器.onQuote((quote) => 报价列表.push(quote));

    当前模拟器.start();

    expect(报价列表.length).toBeGreaterThan(0);
    expect(new Set(报价列表.map((quote) => quote.providerId))).toEqual(new Set(["A", "B", "C"]));
  });

  it("重复 start() 不会重复发射初始报价或注册额外定时器", () => {
    vi.useFakeTimers();
    当前模拟器 = new ProviderSimulator();
    const 报价列表: RawQuote[] = [];
    当前模拟器.onQuote((quote) => 报价列表.push(quote));

    当前模拟器.start();
    const 初始数量 = 报价列表.length;
    const 提供方A初始数量 = 报价列表.filter((quote) => quote.providerId === "A").length;
    当前模拟器.start();

    expect(报价列表).toHaveLength(初始数量);

    vi.advanceTimersByTime(250);

    expect(报价列表).toHaveLength(初始数量 + 提供方A初始数量);
  });

  it("stop() 后推进时间不再发出报价", () => {
    vi.useFakeTimers();
    当前模拟器 = new ProviderSimulator();
    const 报价列表: RawQuote[] = [];
    当前模拟器.onQuote((quote) => 报价列表.push(quote));

    当前模拟器.start();
    const 启动后数量 = 报价列表.length;
    当前模拟器.stop();
    vi.advanceTimersByTime(5000);

    expect(报价列表).toHaveLength(启动后数量);
  });

  it("stop() 后再次 start() 会重新发出稳定的初始报价集合", () => {
    vi.useFakeTimers();
    当前模拟器 = new ProviderSimulator();
    const 报价列表: RawQuote[] = [];
    当前模拟器.onQuote((quote) => 报价列表.push(quote));

    当前模拟器.start();
    const 初始数量 = 报价列表.length;
    const 首批报价 = 报价列表.map(报价签名);
    当前模拟器.stop();
    当前模拟器.start();
    const 再次启动报价 = 报价列表.slice(初始数量).map(报价签名);

    expect(再次启动报价).toHaveLength(初始数量);
    expect(再次启动报价).toEqual(首批报价);
  });
});

function 报价签名(quote: RawQuote): string {
  return `${quote.providerId}:${quote.pair}:${quote.bid}:${quote.ask}:${quote.feeRate}`;
}
