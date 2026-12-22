ALTER TABLE "forge_bom_items" ADD COLUMN IF NOT EXISTS "store_link" text;
ALTER TABLE "forge_bom_items" ADD COLUMN IF NOT EXISTS "price_checked_date" varchar(32);
