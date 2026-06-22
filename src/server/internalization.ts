import type { InventoryRow } from "../shared/types";
import type { Dec } from "./money";
import { D } from "./money";

export interface InternalizationResult {
  internalized: InventoryRow[];
  residual: InventoryRow[];
}

export function calculateInternalization(current: InventoryRow[], deltas: InventoryRow[]): InternalizationResult {
  const internalized: InventoryRow[] = [];
  const residual: InventoryRow[] = [];

  for (const delta of deltas) {
    const existing = D(current.find((row) => row.currency === delta.currency)?.amount ?? "0");
    const change = D(delta.amount);

    if (existing.isZero() || change.isZero() || sameDirection(existing, change)) {
      residual.push(delta);
      continue;
    }

    const offset = minDecimal(existing.abs(), change.abs());
    const internalizedAmount = change.isNegative() ? offset.negated() : offset;
    internalized.push({ currency: delta.currency, amount: internalizedAmount.toString() });

    const remaining = change.minus(internalizedAmount);
    if (!remaining.isZero()) {
      residual.push({ currency: delta.currency, amount: remaining.toString() });
    }
  }

  return { internalized, residual };
}

function minDecimal(a: Dec, b: Dec): Dec {
  return a.lessThan(b) ? a : b;
}

function sameDirection(a: Dec, b: Dec): boolean {
  return (a.isPositive() && b.isPositive()) || (a.isNegative() && b.isNegative());
}
