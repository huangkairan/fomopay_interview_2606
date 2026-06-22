import { describe, expect, it, vi } from "vitest";
import type { ClientQuote, HedgeFill, InventoryRow, OrderRequest, TradeReceipt } from "../src/shared/types";
import { D } from "../src/server/money";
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
    const save = vi.fn(async (_receipt: TradeReceipt) => undefined);
    const service = new TradeService({
      quote: () => undefined,
      inventory: { list: async () => [], apply: async () => [] },
      hedge: { route: () => undefined },
      save
    });

    const receipt = await service.placeOrder({ pair: "EUR/USD", side: "buy", baseAmount: "1000000" });

    expect(receipt.status).toBe("rejected");
    expect(receipt.reason).toBe("无可用客户报价");
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0][0].status).toBe("rejected");
    expect(save.mock.calls[0][0].reason).toBe("无可用客户报价");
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
    const hedge = hedgeFill({ pair: order.pair, side: order.side, amount: order.baseAmount });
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

  it("部分内部化时按实际基础货币残差生成对冲数量", async () => {
    const order: OrderRequest = { pair: "EUR/USD", side: "buy", baseAmount: "1000000" };
    const hedgeRoute = vi.fn((request: HedgeRouteRequest) => hedgeFill(request));
    const apply = vi.fn(async (deltas: InventoryRow[]) => deltas);
    const service = new TradeService({
      quote: () => clientQuote(),
      inventory: {
        list: async () => [
          { currency: "EUR", amount: "250000" },
          { currency: "USD", amount: "-1085000" }
        ],
        apply
      },
      hedge: { route: hedgeRoute },
      save: async () => undefined
    });

    await service.placeOrder(order);

    expect(hedgeRoute).toHaveBeenCalledWith({ pair: "EUR/USD", side: "buy", amount: "750000" });
    expect(totalByCurrency(apply.mock.calls[0][0])).toEqual({ EUR: "-1000000", USD: "1085000" });
  });

  it("欧元兑日元仅有欧元残差时通过欧元兑美元对冲", async () => {
    const order: OrderRequest = { pair: "EUR/JPY", side: "buy", baseAmount: "100" };
    const hedgeRoute = vi.fn((request: HedgeRouteRequest) => hedgeFill(request));
    const service = new TradeService({
      quote: eurJpyQuoteLookup,
      inventory: {
        list: async () => [{ currency: "JPY", amount: "-17360" }],
        apply: async (deltas: InventoryRow[]) => deltas
      },
      hedge: { route: hedgeRoute },
      save: async () => undefined
    });

    const receipt = await service.placeOrder(order);

    expect(hedgeRoute).toHaveBeenCalledWith({ pair: "EUR/USD", side: "buy", amount: "100" });
    expect(receipt.hedges).toEqual([hedgeFill({ pair: "EUR/USD", side: "buy", amount: "100" })]);
  });

  it("欧元兑日元仅有日元正残差时通过买入美元兑日元降低日元敞口", async () => {
    const order: OrderRequest = { pair: "EUR/JPY", side: "buy", baseAmount: "100" };
    const hedgeRoute = vi.fn((request: HedgeRouteRequest) => hedgeFill(request));
    const service = new TradeService({
      quote: eurJpyQuoteLookup,
      inventory: {
        list: async () => [{ currency: "EUR", amount: "100" }],
        apply: async (deltas: InventoryRow[]) => deltas
      },
      hedge: { route: hedgeRoute },
      save: async () => undefined
    });

    const receipt = await service.placeOrder(order);

    expect(hedgeRoute).toHaveBeenCalledWith({ pair: "USD/JPY", side: "buy", amount: "108.5" });
    expect(receipt.hedges).toEqual([hedgeFill({ pair: "USD/JPY", side: "buy", amount: "108.5" })]);
  });

  it("欧元兑日元仅有日元负残差时通过卖出美元兑日元降低日元敞口", async () => {
    const order: OrderRequest = { pair: "EUR/JPY", side: "sell", baseAmount: "100" };
    const hedgeRoute = vi.fn((request: HedgeRouteRequest) => hedgeFill(request));
    const service = new TradeService({
      quote: eurJpyQuoteLookup,
      inventory: {
        list: async () => [{ currency: "EUR", amount: "-100" }],
        apply: async (deltas: InventoryRow[]) => deltas
      },
      hedge: { route: hedgeRoute },
      save: async () => undefined
    });

    const receipt = await service.placeOrder(order);

    expect(hedgeRoute).toHaveBeenCalledWith({ pair: "USD/JPY", side: "sell", amount: "112" });
    expect(receipt.hedges).toEqual([hedgeFill({ pair: "USD/JPY", side: "sell", amount: "112" })]);
  });

  it("存在残差但无可用对冲时仍返回已成交且对冲为空", async () => {
    const order: OrderRequest = { pair: "EUR/USD", side: "buy", baseAmount: "1000000" };
    const hedgeRoute = vi.fn(() => undefined);
    const apply = vi.fn(async (deltas: InventoryRow[]) => deltas);
    const service = new TradeService({
      quote: () => clientQuote(),
      inventory: {
        list: async () => [],
        apply
      },
      hedge: { route: hedgeRoute },
      save: async () => undefined
    });

    const receipt = await service.placeOrder(order);

    expect(hedgeRoute).toHaveBeenCalledOnce();
    expect(receipt.status).toBe("filled");
    expect(receipt.residual).toEqual([
      { currency: "EUR", amount: "-1000000" },
      { currency: "USD", amount: "1085000" }
    ]);
    expect(receipt.hedges).toEqual([]);
    expect(totalByCurrency(apply.mock.calls[0][0])).toEqual({ EUR: "-1000000", USD: "1085000" });
  });
});

type HedgeRouteRequest = { pair: OrderRequest["pair"]; side: OrderRequest["side"]; amount: string };

function clientQuote(overrides: Partial<ClientQuote> = {}): ClientQuote {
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
    skew: "0",
    ...overrides
  };
}

function eurJpyQuoteLookup(pair: OrderRequest["pair"]): ClientQuote {
  if (pair === "USD/JPY") return clientQuote({ pair, bid: "155", ask: "160", mid: "157.5", roundedBid: "155", roundedAsk: "160" });

  return clientQuote({ pair: "EUR/JPY", bid: "173.600", ask: "173.600", mid: "173.600", roundedBid: "173.600", roundedAsk: "173.600", synthetic: true });
}

function hedgeFill(request: HedgeRouteRequest): HedgeFill {
  const price = request.pair === "USD/JPY" ? (request.side === "buy" ? "160" : "155") : "1.08510";
  return {
    providerId: "A",
    pair: request.pair,
    side: request.side,
    amount: request.amount,
    rawPrice: price,
    feeRate: "0.00002",
    netPrice: price
  };
}

function totalByCurrency(rows: InventoryRow[]): Partial<Record<InventoryRow["currency"], string>> {
  return Object.fromEntries(
    rows
      .reduce((totals, row) => {
        const current = totals.get(row.currency) ?? "0";
        totals.set(row.currency, D(current).plus(D(row.amount)).toString());
        return totals;
      }, new Map<InventoryRow["currency"], string>())
      .entries()
  );
}
