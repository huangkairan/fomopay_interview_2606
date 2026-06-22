import { describe, expect, it, vi } from "vitest";
import type { ClientQuote, HedgeFill, InventoryRow, OrderRequest, TradeReceipt } from "../src/shared/types";
import { TradeService, orderToDeltas } from "../src/server/trade-service";

describe("成交服务", () => {
  it("客户买入欧元兑美元时，系统方减少欧元并增加美元", () => {
    const deltas = orderToDeltas({ pair: "EUR/USD", side: "buy", baseAmount: "1000000" }, "1.08500");

    expect(deltas).toEqual([
      { currency: "EUR", amount: "-1000000" },
      { currency: "USD", amount: "1085000" }
    ]);
  });

  it("客户卖出欧元兑美元时，系统方增加欧元并减少美元", () => {
    const deltas = orderToDeltas({ pair: "EUR/USD", side: "sell", baseAmount: "1000000" }, "1.08500");

    expect(deltas).toEqual([
      { currency: "EUR", amount: "1000000" },
      { currency: "USD", amount: "-1085000" }
    ]);
  });

  it("缺少可报价货币对时拒绝订单", async () => {
    const service = new TradeService({
      quote: () => undefined,
      inventory: { list: async () => [], apply: async () => [] },
      hedge: { route: () => undefined },
      save: async () => undefined
    });

    const receipt = await service.placeOrder({ pair: "EUR/USD", side: "buy", baseAmount: "1000000" });

    expect(receipt.status).toBe("rejected");
    expect(receipt.reason).toBe("无可用客户报价");
  });

  it("完全内部化时不调用对冲路由", async () => {
    const order: OrderRequest = { pair: "EUR/USD", side: "buy", baseAmount: "1000000" };
    const hedgeRoute = vi.fn(() => undefined);
    const save = vi.fn(async (_receipt: TradeReceipt) => undefined);
    const service = new TradeService({
      quote: () => clientQuote(),
      inventory: {
        list: async () => [
          { currency: "EUR", amount: "1000000" },
          { currency: "USD", amount: "-1085000" }
        ],
        apply: async (deltas: InventoryRow[]) => deltas
      },
      hedge: { route: hedgeRoute },
      save
    });

    const receipt = await service.placeOrder(order);

    expect(hedgeRoute).not.toHaveBeenCalled();
    expect(receipt.status).toBe("filled");
    expect(receipt.residual).toEqual([]);
    expect(receipt.internalized).toEqual([
      { currency: "EUR", amount: "-1000000" },
      { currency: "USD", amount: "1085000" }
    ]);
    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith(receipt);
  });

  it("存在残差时调用对冲路由并写入回执", async () => {
    const order: OrderRequest = { pair: "EUR/USD", side: "buy", baseAmount: "1000000" };
    const hedge = hedgeFill(order);
    const hedgeRoute = vi.fn(() => hedge);
    const save = vi.fn(async (_receipt: TradeReceipt) => undefined);
    const service = new TradeService({
      quote: () => clientQuote(),
      inventory: {
        list: async () => [],
        apply: async () => [
          { currency: "EUR", amount: "-1000000" },
          { currency: "USD", amount: "1085000" }
        ]
      },
      hedge: { route: hedgeRoute },
      save
    });

    const receipt = await service.placeOrder(order);

    expect(hedgeRoute).toHaveBeenCalledWith({ pair: "EUR/USD", side: "buy", amount: "1000000" });
    expect(receipt.status).toBe("filled");
    expect(receipt.residual).toEqual([
      { currency: "EUR", amount: "-1000000" },
      { currency: "USD", amount: "1085000" }
    ]);
    expect(receipt.hedges).toEqual([hedge]);
    expect(save).toHaveBeenCalledWith(receipt);
  });

  it("存在残差但无可用对冲时仍返回已成交且对冲为空", async () => {
    const order: OrderRequest = { pair: "EUR/USD", side: "buy", baseAmount: "1000000" };
    const hedgeRoute = vi.fn(() => undefined);
    const service = new TradeService({
      quote: () => clientQuote(),
      inventory: {
        list: async () => [],
        apply: async () => []
      },
      hedge: { route: hedgeRoute },
      save: async () => undefined
    });

    const receipt = await service.placeOrder(order);

    expect(hedgeRoute).toHaveBeenCalledOnce();
    expect(receipt.status).toBe("filled");
    expect(receipt.hedges).toEqual([]);
  });
});

function clientQuote(): ClientQuote {
  return {
    pair: "EUR/USD",
    bid: "1.08490",
    ask: "1.08510",
    mid: "1.08500",
    ageMs: 0,
    status: "fresh",
    sources: ["A"],
    synthetic: false,
    spreadBp: "1",
    roundedBid: "1.08490",
    roundedAsk: "1.08500",
    skew: "0"
  };
}

function hedgeFill(order: OrderRequest): HedgeFill {
  return {
    providerId: "A",
    pair: order.pair,
    side: order.side,
    amount: order.baseAmount,
    rawPrice: "1.08510",
    feeRate: "0.00002",
    netPrice: "1.085121702"
  };
}
