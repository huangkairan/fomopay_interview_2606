import { createServer as createHttpServer, type RequestListener } from "node:http";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { createServer as createViteServer } from "vite";
import type { OrderRequest, TradeReceipt } from "../shared/types";
import { CLIENT_PAIRS } from "./config";
import { migrate } from "./db";
import { Aggregator } from "./aggregator";
import { HedgeRouter } from "./hedge-router";
import { InventoryStore } from "./inventory-store";
import { MarketStore } from "./market-store";
import { D } from "./money";
import { PricingEngine } from "./pricing-engine";
import { ProviderSimulator } from "./provider-simulator";
import { SyntheticBuilder } from "./synthetic-builder";
import { TradeService } from "./trade-service";

const app = new Hono();
const marketStore = new MarketStore();
const simulator = new ProviderSimulator();
const aggregator = new Aggregator(marketStore);
const synthetic = new SyntheticBuilder(aggregator);
const inventoryStore = new InventoryStore();
const pricing = new PricingEngine(aggregator, synthetic, () => "0");
const hedge = new HedgeRouter(marketStore);
const receipts: TradeReceipt[] = [];
const vite = await createViteServer({ appType: "spa", server: { middlewareMode: true } });
const createHybridServer = ((...args: unknown[]) => {
  const requestListener = (typeof args[0] === "function" ? args[0] : args[1]) as RequestListener;

  return createHttpServer((request, response) => {
    if (request.url?.startsWith("/api/")) {
      requestListener(request, response);
      return;
    }

    vite.middlewares(request, response, () => requestListener(request, response));
  });
}) as typeof createHttpServer;
const tradeService = new TradeService({
  quote: (pair) => pricing.quote(pair),
  inventory: inventoryStore,
  hedge,
  save: async (receipt) => {
    receipts.unshift(receipt);
    receipts.splice(20);
  }
});

app.get("/api/quotes", (c) => {
  return c.json(CLIENT_PAIRS.map((pair) => pricing.quote(pair)).filter(Boolean));
});

app.get("/api/inventory", async (c) => {
  return c.json(await inventoryStore.list());
});

app.get("/api/trades", (c) => {
  return c.json(receipts);
});

app.post("/api/orders", async (c) => {
  const order = parseOrderRequest(await c.req.json().catch(() => undefined));
  if (!order) return c.json({ error: "订单请求无效" }, 400);

  const receipt = await tradeService.placeOrder(order);
  return c.json(receipt, receipt.status === "filled" ? 200 : 409);
});

await migrate();
await inventoryStore.seed();
simulator.onQuote((quote) => marketStore.set(quote));
simulator.start();

serve(
  {
    fetch: app.fetch,
    port: 5173,
    createServer: createHybridServer
  },
  () => {
    console.log("外汇报价引擎运行于 http://localhost:5173");
  }
);

function parseOrderRequest(value: unknown): OrderRequest | undefined {
  if (!isRecord(value)) return undefined;

  const { pair, side, baseAmount } = value;
  if (!CLIENT_PAIRS.includes(pair as OrderRequest["pair"])) return undefined;
  if (side !== "buy" && side !== "sell") return undefined;
  if (typeof baseAmount !== "string") return undefined;

  try {
    const amount = D(baseAmount);
    if (!amount.isFinite() || !amount.isPositive()) return undefined;
  } catch {
    return undefined;
  }

  return { pair: pair as OrderRequest["pair"], side, baseAmount };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
