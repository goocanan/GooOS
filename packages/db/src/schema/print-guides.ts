import {
  pgTable,
  text,
  varchar,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { workspaces } from "./index";

export interface PrintGuideImage {
  url: string;
  caption?: string;
}

export interface PrintGuideSetting {
  label: string;
  value: string;
}

export const printGuides = pgTable(
  "print_guides",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    category: varchar("category", { length: 64 }).default("Settingan").notNull(),
    summary: text("summary"),
    printer: varchar("printer", { length: 120 }),
    nozzle: varchar("nozzle", { length: 40 }),
    material: varchar("material", { length: 80 }),
    slicerSettings: jsonb("slicer_settings").$type<PrintGuideSetting[]>().default([]).notNull(),
    content: text("content").default("").notNull(),
    images: jsonb("images").$type<PrintGuideImage[]>().default([]).notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("print_guides_ws_idx").on(table.workspaceId),
    index("print_guides_cat_idx").on(table.category),
  ]
);
