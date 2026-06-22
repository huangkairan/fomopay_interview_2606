import { randomUUID } from "node:crypto";
import type { ClientQuote, HedgeFill, InventoryRow, OrderRequest, TradeReceipt } from "../shared/types";
import { calculateInternalization } from "./internalization";
import { D } from "./money";

interface Dependencies {
  quote(pair: OrderRequest["pair"]): ClientQuote | undefined;
  inventory: {
    list(): Promise<InventoryRow[]>;
    apply(deltas: InventoryRow[]): Promise<InventoryRow[]>;
  };
  hedge: {
    route(request: { pair: OrderRequest["pair"]; side: OrderRequest["side"]; amount: string }): HedgeFill | undefined;
  };
  save(receipt: TradeReceipt): Promise<void>;
}

export class TradeService {
  constructor(private readonly deps: Dependencies) {}

  async placeOrder(order: OrderRequest): Promise<TradeReceipt> {
    const quote = this.deps.quote(order.pair);
    if (!quote) return this.rejected(order, "无可用客户报价");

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

    const hedge = this.deps.hedge.route({ pair: order.pair, side: order.side, amount: order.baseAmount });
    return hedge ? [hedge] : [];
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
