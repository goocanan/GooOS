import { db } from "@gooos/db";
import { sql } from "drizzle-orm";

let ensured = false;

export async function ensurePrintGuidesTable() {
  if (ensured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS print_guides (
        id text PRIMARY KEY NOT NULL,
        workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE cascade,
        title varchar(255) NOT NULL,
        category varchar(64) NOT NULL DEFAULT 'Settingan',
        summary text,
        printer varchar(120),
        nozzle varchar(40),
        material varchar(80),
        slicer_settings jsonb NOT NULL DEFAULT '[]'::jsonb,
        content text NOT NULL DEFAULT '',
        images jsonb NOT NULL DEFAULT '[]'::jsonb,
        created_by text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS print_guides_ws_idx ON print_guides(workspace_id);
      CREATE INDEX IF NOT EXISTS print_guides_cat_idx ON print_guides(category);
    `);
    ensured = true;
  } catch (err) {
    console.warn("[ensurePrintGuidesTable]", err);
  }
}
