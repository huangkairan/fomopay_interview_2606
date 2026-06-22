import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./schema";

export const client = new PGlite();
export const db = drizzle(client, { schema });

export async function migrate(): Promise<void> {
  await client.exec(`
    create table if not exists inventory (
      currency text primary key,
      amount text not null,
      updated_at bigint not null
    );

    create table if not exists trades (
      id text primary key,
      receipt_json text not null,
      created_at bigint not null
    );
  `);
}
