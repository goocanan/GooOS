import { db } from "@gooos/db";
import { sql } from "drizzle-orm";

let ensuredPromise: Promise<void> | null = null;

/**
 * Ensures `components` and `packaging` jsonb columns exist on `flow_orders`
 * for zero-downtime deployment environments where migrations aren't run separately.
 */
export async function ensureFlowOrderExtraColumns(): Promise<void> {
  if (!ensuredPromise) {
    ensuredPromise = (async () => {
      try {
        await db.execute(sql`
          ALTER TABLE flow_orders
          ADD COLUMN IF NOT EXISTS components jsonb DEFAULT '[]'::jsonb,
          ADD COLUMN IF NOT EXISTS packaging jsonb DEFAULT '{}'::jsonb,
          ADD COLUMN IF NOT EXISTS order_date text;
        `);
      } catch (err) {
        ensuredPromise = null;
        console.warn("[ensureFlowOrderExtraColumns] Could not alter table:", err);
      }
    })();
  }
  return ensuredPromise;
}
