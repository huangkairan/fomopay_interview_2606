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
  const remainingInventory = buildInventoryMap(current);

  for (const delta of deltas) {
    const existing = D(remainingInventory.get(delta.currency) ?? "0");
    const change = D(delta.amount);

    if (change.isZero()) continue;

    if (existing.isZero() || sameDirection(existing, change)) {
      residual.push(delta);
      continue;
    }

    const offset = minDecimal(existing.abs(), change.abs());
    const internalizedAmount = change.isNegative() ? offset.negated() : offset;
    internalized.push({ currency: delta.currency, amount: internalizedAmount.toString() });
    remainingInventory.set(delta.currency, existing.plus(internalizedAmount).toString());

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

function buildInventoryMap(rows: InventoryRow[]): Map<string, string> {
  const result = new Map<string, string>();

  for (const row of rows) {
    const current = result.get(row.currency) ?? "0";
    result.set(row.currency, D(current).plus(D(row.amount)).toString());
  }

  return result;
}
