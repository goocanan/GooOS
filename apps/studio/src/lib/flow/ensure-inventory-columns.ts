import { db } from "@gooos/db";
import { sql } from "drizzle-orm";

let ensuredPromise: Promise<void> | null = null;
let assetsEnsuredPromise: Promise<void> | null = null;

/**
 * Ensures `store_name` column exists on `flow_assets` (stok part, kemasan, tools)
 * untuk membedakan "versi" item dengan nama sama (toko / harga asli beda).
 */
export async function ensureFlowAssetsExtraColumns(): Promise<void> {
  if (!assetsEnsuredPromise) {
    assetsEnsuredPromise = (async () => {
      try {
        await db.execute(sql`
          ALTER TABLE flow_assets
          ADD COLUMN IF NOT EXISTS store_name text;
        `);
      } catch (err) {
        assetsEnsuredPromise = null;
        console.warn("[ensureFlowAssetsExtraColumns] Could not alter table:", err);
      }
    })();
  }
  return assetsEnsuredPromise;
}

/**
 * Ensures `store_name` column exists on `flow_inventory` for zero-downtime
 * deployment environments where migrations aren't run separately.
 * Dipakai untuk membedakan "versi" spul dengan nama item sama (toko / harga asli beda).
 */
export async function ensureFlowInventoryExtraColumns(): Promise<void> {
  if (!ensuredPromise) {
    ensuredPromise = (async () => {
      try {
        await db.execute(sql`
          ALTER TABLE flow_inventory
          ADD COLUMN IF NOT EXISTS store_name text;
        `);
      } catch (err) {
        ensuredPromise = null;
        console.warn("[ensureFlowInventoryExtraColumns] Could not alter table:", err);
      }
    })();
  }
  return ensuredPromise;
}
