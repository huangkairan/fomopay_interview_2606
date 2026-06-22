import { useEffect, useState } from "react";
import type { ClientQuote, InventoryRow, OrderRequest, TradeReceipt } from "../shared/types";

const quoteStatusLabels: Record<ClientQuote["status"], string> = {
  fresh: "新鲜",
  aging: "衰减",
  stale: "过期"
};

const tradeStatusLabels: Record<TradeReceipt["status"], string> = {
  filled: "已成交",
  rejected: "已拒绝"
};

const sideLabels: Record<OrderRequest["side"], string> = {
  buy: "买入",
  sell: "卖出"
};

export function App() {
  const [quotes, setQuotes] = useState<ClientQuote[]>([]);
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [trades, setTrades] = useState<TradeReceipt[]>([]);
  const [order, setOrder] = useState<OrderRequest>({ pair: "EUR/USD", side: "buy", baseAmount: "1000000" });
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function refresh() {
    const [nextQuotes, nextInventory, nextTrades] = await Promise.all([
      fetch("/api/quotes").then((response) => response.json() as Promise<ClientQuote[]>),
      fetch("/api/inventory").then((response) => response.json() as Promise<InventoryRow[]>),
      fetch("/api/trades").then((response) => response.json() as Promise<TradeReceipt[]>)
    ]);

    setQuotes(nextQuotes);
    setInventory(nextInventory);
    setTrades(nextTrades);
  }

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 500);

    return () => clearInterval(timer);
  }, []);

  async function submit() {
    setIsSubmitting(true);

    try {
      await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(order)
      });
      await refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="app">
      <section className="section">
        <h1>库存感知外汇报价引擎</h1>

        {quotes.length > 0 ? (
          <div className="grid quotes">
            {quotes.map((quote) => (
              <article key={quote.pair} className="card">
                <div className="cardHeader">
                  <h2>{quote.pair}</h2>
                  <span className={`status ${quote.status}`}>{quoteStatusLabels[quote.status]}</span>
                </div>
                <dl className="metricList">
                  <div>
                    <dt>买价</dt>
                    <dd>{quote.roundedBid}</dd>
                  </div>
                  <div>
                    <dt>卖价</dt>
                    <dd>{quote.roundedAsk}</dd>
                  </div>
                  <div>
                    <dt>点差</dt>
                    <dd>{quote.spreadBp} 基点</dd>
                  </div>
                  <div>
                    <dt>类型</dt>
                    <dd>{quote.synthetic ? "合成盘" : "直接盘"}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty">暂无报价。</p>
        )}
      </section>

      <section className="layout">
        <div className="panel">
          <h2>当前库存</h2>
          {inventory.length > 0 ? (
            <dl className="inventoryList">
              {inventory.map((row) => (
                <div key={row.currency}>
                  <dt>{row.currency}</dt>
                  <dd>{row.amount}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="empty">暂无库存。</p>
          )}
        </div>

        <div className="panel">
          <h2>下单</h2>
          <div className="formGrid">
            <label>
              <span>货币对</span>
              <select
                value={order.pair}
                disabled={quotes.length === 0}
                onChange={(event) => setOrder({ ...order, pair: event.target.value as OrderRequest["pair"] })}
              >
                {quotes.length > 0 ? (
                  quotes.map((quote) => (
                    <option key={quote.pair} value={quote.pair}>
                      {quote.pair}
                    </option>
                  ))
                ) : (
                  <option value={order.pair}>暂无可用报价</option>
                )}
              </select>
            </label>

            <label>
              <span>方向</span>
              <select
                value={order.side}
                onChange={(event) => setOrder({ ...order, side: event.target.value as OrderRequest["side"] })}
              >
                <option value="buy">买入基础货币</option>
                <option value="sell">卖出基础货币</option>
              </select>
            </label>

            <label>
              <span>基础货币金额</span>
              <input
                inputMode="decimal"
                value={order.baseAmount}
                onChange={(event) => setOrder({ ...order, baseAmount: event.target.value })}
              />
            </label>

            <button type="button" onClick={submit} disabled={isSubmitting || quotes.length === 0 || order.baseAmount.trim() === ""}>
              {isSubmitting ? "提交中" : "提交订单"}
            </button>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>成交回执</h2>
        {trades.length > 0 ? (
          <div className="tradeList">
            {trades.map((trade) => (
              <article key={trade.id} className="card">
                <div className="cardHeader">
                  <h3>
                    {sideLabels[trade.order.side]} {trade.order.baseAmount} {trade.order.pair}
                  </h3>
                  <span className={`status ${trade.status}`}>{tradeStatusLabels[trade.status]}</span>
                </div>
                <dl className="metricList">
                  <div>
                    <dt>成交价</dt>
                    <dd>{trade.quotePrice}</dd>
                  </div>
                  <div>
                    <dt>内部化</dt>
                    <dd>{trade.internalized.map((row) => `${row.currency} ${row.amount}`).join("，") || "无"}</dd>
                  </div>
                  <div>
                    <dt>对冲</dt>
                    <dd>{trade.hedges.map((hedge) => `${hedge.providerId} ${hedge.pair} ${hedge.netPrice}`).join("，") || "无"}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty">暂无成交回执。</p>
        )}
      </section>
    </main>
  );
}
