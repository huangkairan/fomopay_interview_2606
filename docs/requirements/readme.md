# Take-Home: Inventory-Aware FX Quote Engine (Aggregation + Internalization)

## What this system does

You're building the pricing core of an FX desk. It does three things:

1. **Aggregates** live prices from several liquidity providers (banks).
2. **Knows our own current inventory** (the positions we already hold) and
   factors that into the prices we show.
3. **Streams quotes to clients**, and when a client trades, we **first use our
   own inventory to fill them**; only the **residual** (or unusually large
   orders) gets **hedged out to the market**.

## Read this first — how we'll assess you

- **No FX background is expected.** We expect you to research as you go. We chose
  FX *on purpose* because the details are subtle and easy to get quietly wrong.
  **Part of what we're testing is whether you uncover those subtleties** and
  reason about them — not whether you already knew them.
- **AI tools are encouraged.** We are not testing typing speed. We're testing
  judgment. Your **README** (the decisions you made and *why*, and what you
  learned) counts as much as the code.
- **This brief is deliberately broad — you will not finish all of it.**
  Prioritize. Tell us what you chose to tackle, what you cut, and why. A small,
  correct, well-reasoned core beats a broad, hand-wavy system.

## Tech constraints

- Any language / framework. **Frontend + backend.** Single process / single repo
  is fine. **In-memory storage is fine** — no database needed.
- Runnable in one or two commands; include instructions.

## Reference data (grounding, not the answer)

Directly quoted by providers:

| Pair    | Approx. mid | Quote precision |
| ------- | ----------- | --------------- |
| EUR/USD | 1.08500     | 5 decimals      |
| GBP/USD | 1.27000     | 5 decimals      |
| USD/JPY | 157.000     | 3 decimals      |

Note: clients may ask for pairs that **no provider quotes directly** (e.g.
**EUR/JPY**). You may have to **build** those from the pairs above.

Each provider also charges a **fee/commission** when you trade with it (e.g.
provider A 0.2 bp, B 0.5 bp, C 0.1 bp — your choice, just make them differ).

## The mock providers (you implement the simulator)

Simulate **3 providers** streaming bid/ask for the directly-quoted pairs. It must
exhibit: different update frequencies (e.g. 250ms / 500ms / 1s); occasional
**staleness** (a feed freezes for a few seconds) or **dropping a pair**; each
provider has its own fee. Seed mids from the table.

## Core requirements

1. **Aggregate → external quote.** Per directly-quoted pair, combine the
   providers into one client-facing bid/ask with **your** spread, handling stale
   or missing providers.
2. **Inventory-aware.** You start holding some positions (seed them, and show
   them). Your pricing/decisioning must take current inventory into account.
3. **Synthetic cross.** Support at least one pair **not directly quoted** (e.g.
   EUR/JPY), built from provider legs.
4. **Freshness / TTL.** Quotes carry a notion of freshness — *including*
   synthetics, which depend on several inputs.
5. **Internalize then hedge.** On a client order: **consume our own inventory
   first**; send only the **residual** to the market to hedge.
6. **Fee-aware hedging.** When you do hedge, pick the venue by **net cost**
   (price *including* fees), not raw price.
7. **Frontend.** Show: live quotes per pair; current inventory; and, per trade,
   **what happened** — how much was filled from inventory vs hedged, and where.

## Think hard about these (these are questions, not answers — that's the point)

- **Building a cross.** EUR/JPY isn't quoted directly; you build it from other
  prices. How do you combine two bid/ask pairs into one? Which *side* of each
  input applies at each step? What happens to the **spread** when you chain
  inputs together?
- **Precision.** Combining prices produces more digits than you can quote, so you
  must round. How do you round so that — across **thousands** of trades — the
  rounding **never quietly costs you money**? *Where* in the pipeline should
  rounding happen, and where must it *not*?
- **Freshness across hops.** A synthetic depends on several inputs that update at
  different times. How fresh is "fresh enough"? You have **two tools** against
  this risk — **refuse to quote**, or **quote wider** — when do you use which?
  Should **more hops** change your spread?
- **Inventory.** If a client's order offsets something you already hold, do you
  need the market *at all*? What's the **cheapest** way to fill them — and what
  risk are you taking on by holding inventory instead of hedging immediately?
- **Routing.** The "best price" may not be the best **deal** once fees are
  included. How do you decide where — and whether — to hedge?

## Stretch / depth (optional — pick what you can)

- **Prove no precision leakage:** a test that runs many round-trips and
  demonstrates your rounding PnL is never negative (quoted spread ≥ true spread).
- **Inventory skew (axe):** actively shade quotes to offload what you're holding.
- **Spread widening** as a function of #hops / staleness / volatility.
- **Net-cost hedge optimization** with partial fills split across providers.
- **Chained 3-leg crosses.**

## Deliverables

- Running code + run instructions.
- A **README** covering: your pricing/spread model; **how you build crosses**;
  your **rounding rule and why**; **freshness/TTL** design; your
  **internalize-then-hedge** logic; **fee-aware hedging**; **what you learned
  about FX** and which subtleties you uncovered; your assumptions; what you'd do
  with more time.

## Notes

- Don't gold-plate. State assumptions explicitly. We value the **reasoning** in
  your README and the **subtleties you uncovered** as much as working code.