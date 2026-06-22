import { eq } from "drizzle-orm";
import type { Currency, InventoryRow } from "../shared/types";
import { INITIAL_INVENTORY } from "./config";
import { db, migrate } from "./db";
import { D } from "./money";
import { inventory } from "./schema";

let migrated: Promise<void> | undefined;
let mutationQueue: Promise<unknown> = Promise.resolve();

export class InventoryStore {
  async seed(): Promise<void> {
    return enqueueMutation(async () => {
      await this.seedRows();
    });
  }

  async list(): Promise<InventoryRow[]> {
    await ensureMigrated();
    const rows = await db.select().from(inventory).orderBy(inventory.currency);

    return rows.map((row) => ({
      currency: row.currency as Currency,
      amount: row.amount
    }));
  }

  async apply(deltas: InventoryRow[]): Promise<InventoryRow[]> {
    return enqueueMutation(() => this.applyDeltas(deltas));
  }

  async get(currency: Currency): Promise<InventoryRow> {
    await ensureMigrated();
    const rows = await db.select().from(inventory).where(eq(inventory.currency, currency)).limit(1);
    const amount = rows[0]?.amount ?? "0";

    return { currency, amount };
  }

  private async seedRows(): Promise<void> {
    await ensureMigrated();
    const updatedAt = Date.now();

    await Promise.all(
      Object.entries(INITIAL_INVENTORY).map(([currency, amount]) =>
        db
          .insert(inventory)
          .values({ currency, amount, updatedAt })
          .onConflictDoNothing({ target: inventory.currency })
      )
    );
  }

  private async applyDeltas(deltas: InventoryRow[]): Promise<InventoryRow[]> {
    await ensureMigrated();
    const grouped = groupDeltas(deltas);

    for (const [currency, delta] of grouped) {
      const current = await this.get(currency);
      const amount = D(current.amount).plus(delta).toString();
      const updatedAt = Date.now();

      await db
        .insert(inventory)
        .values({ currency, amount, updatedAt })
        .onConflictDoUpdate({
          target: inventory.currency,
          set: { amount, updatedAt }
        });
    }

    return this.list();
  }

}

export const inventoryStore = new InventoryStore();

function ensureMigrated(): Promise<void> {
  migrated ??= migrate();
  return migrated;
}

function groupDeltas(deltas: InventoryRow[]): Map<Currency, string> {
  const grouped = new Map<Currency, string>();

  for (const delta of deltas) {
    const current = grouped.get(delta.currency) ?? "0";
    grouped.set(delta.currency, D(current).plus(D(delta.amount)).toString());
  }

  return grouped;
}

export async function resetInventoryForTests(): Promise<void> {
  await enqueueMutation(async () => {
    await ensureMigrated();
    await db.delete(inventory);
  });
}

function enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
  const run = mutationQueue.then(operation, operation);
  mutationQueue = run.then(
    () => undefined,
    () => undefined
  );

  return run;
}
