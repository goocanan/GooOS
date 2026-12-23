CREATE TABLE IF NOT EXISTS "print_guides" (
  "id" text PRIMARY KEY NOT NULL,
  "workspace_id" text NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "title" varchar(255) NOT NULL,
  "category" varchar(64) DEFAULT 'Settingan' NOT NULL,
  "summary" text,
  "printer" varchar(120),
  "nozzle" varchar(40),
  "material" varchar(80),
  "slicer_settings" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "content" text DEFAULT '' NOT NULL,
  "images" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_by" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "print_guides_ws_idx" ON "print_guides" ("workspace_id");
CREATE INDEX IF NOT EXISTS "print_guides_cat_idx" ON "print_guides" ("category");
