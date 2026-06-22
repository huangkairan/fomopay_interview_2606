import { bigint, pgTable, text } from "drizzle-orm/pg-core";

export const inventory = pgTable("inventory", {
  currency: text("currency").primaryKey(),
  amount: text("amount").notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull()
});

export const trades = pgTable("trades", {
  id: text("id").primaryKey(),
  receiptJson: text("receipt_json").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull()
});
