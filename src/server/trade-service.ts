import { randomUUID } from "node:crypto";
import type { ClientQuote, HedgeFill, InventoryRow, OrderRequest, TradeReceipt } from "../shared/types";
import { calculateInternalization } from "./internalization";
import { D } from "./money";

type HedgeRouteRequest = { pair: OrderRequest["pair"]; side: OrderRequest["side"]; amount: string };

interface Dependencies {
  quote(pair: OrderRequest["pair"]): ClientQuote | undefined;
  inventory: {
    list(): Promise<InventoryRow[]>;
    apply(deltas: InventoryRow[]): Promise<InventoryRow[]>;
  };
  hedge: {
    route(request: HedgeRouteRequest): HedgeFill | undefined;
  };
  save(receipt: TradeReceipt): Promise<void>;
}

export class TradeService {
  constructor(private readonly deps: Dependencies) {}

  async placeOrder(order: OrderRequest): Promise<TradeReceipt> {
    const quote = this.deps.quote(order.pair);
    if (!quote) {
      const receipt = this.rejected(order, "无可用客户报价");
      await this.deps.save(receipt);
      return receipt;
    }

    const price = order.side === "buy" ? quote.roundedAsk : quote.roundedBid;
    const deltas = orderToDeltas(order, price);
    const before = await this.deps.inventory.list();
    const internalization = calculateInternalization(before, deltas);
    const hedges = this.routeResidual(order, internalization.residual);
    const applied = [...internalization.residual, ...internalization.internalized];
    const inventoryAfter = await this.deps.inventory.apply(applied);

    const receipt: TradeReceipt = {
      id: randomUUID(),
      order,
      quotePrice: price,
      internalized: internalization.internalized,
      residual: internalization.residual,
      hedges,
      inventoryAfter,
      createdAt: Date.now(),
      status: "filled"
    };

    await this.deps.save(receipt);
    return receipt;
  }

  private routeResidual(order: OrderRequest, residual: InventoryRow[]): HedgeFill[] {
    if (residual.length === 0) return [];

    const requests = hedgeRequestsForResidual(order.pair, residual, (pair) => this.deps.quote(pair));
    const hedges: HedgeFill[] = [];

    for (const request of requests) {
      const hedge = this.deps.hedge.route(request);
      // v1 将无法路由的 residual 暂存为库存风险，回执 residual 保留该风险供后续服务处理。
      if (hedge) hedges.push(hedge);
    }

    return hedges;
  }

  private rejected(order: OrderRequest, reason: string): TradeReceipt {
    return {
      id: randomUUID(),
      order,
      quotePrice: "0",
      internalized: [],
      residual: [],
      hedges: [],
      inventoryAfter: [],
      createdAt: Date.now(),
      status: "rejected",
      reason
    };
  }
}

export function orderToDeltas(order: OrderRequest, price: string): InventoryRow[] {
  const [base, quote] = order.pair.split("/") as [InventoryRow["currency"], InventoryRow["currency"]];
  const baseAmount = D(order.baseAmount);
  const quoteAmount = baseAmount.mul(price);

  if (order.side === "buy") {
    return [
      { currency: base, amount: baseAmount.negated().toString() },
      { currency: quote, amount: quoteAmount.toString() }
    ];
  }

  return [
    { currency: base, amount: baseAmount.toString() },
    { currency: quote, amount: quoteAmount.negated().toString() }
  ];
}

function hedgeRequestsForResidual(
  pair: OrderRequest["pair"],
  residual: InventoryRow[],
  quote: Dependencies["quote"]
): HedgeRouteRequest[] {
  if (pair === "EUR/JPY") return hedgeRequestsForEurJpy(residual, quote);

  const [base] = pair.split("/") as [InventoryRow["currency"], InventoryRow["currency"]];
  const baseResidual = sumResidual(residual, base);
  if (baseResidual.isZero()) return [];

  return [
    {
      pair,
      side: baseResidual.isNegative() ? "buy" : "sell",
      amount: baseResidual.abs().toString()
    }
  ];
}

function hedgeRequestsForEurJpy(residual: InventoryRow[], quote: Dependencies["quote"]): HedgeRouteRequest[] {
  const requests: HedgeRouteRequest[] = [];
  const eurResidual = sumResidual(residual, "EUR");
  const jpyResidual = sumResidual(residual, "JPY");

  if (!eurResidual.isZero()) {
    requests.push({
      pair: "EUR/USD",
      side: eurResidual.isNegative() ? "buy" : "sell",
      amount: eurResidual.abs().toString()
    });
  }

  if (!jpyResidual.isZero()) {
    const side = jpyResidual.isPositive() ? "buy" : "sell";
    const usdJpy = quote("USD/JPY");
    const price = usdJpy ? D(side === "buy" ? usdJpy.roundedAsk : usdJpy.roundedBid) : D("0");

    if (price.isPositive()) {
      requests.push({
        pair: "USD/JPY",
        side,
        amount: jpyResidual.abs().div(price).toString()
      });
    }
  }

  return requests;
}

function sumResidual(residual: InventoryRow[], currency: InventoryRow["currency"]) {
  return residual
    .filter((row) => row.currency === currency)
    .reduce((total, row) => total.plus(D(row.amount)), D("0"));
}
