import { pgTable, text, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const toolLinksTable = pgTable("tool_links", {
  id: serial("id").primaryKey(),
  workItemId: text("work_item_id").notNull(),
  tool: text("tool").notNull(),
  status: text("status").notNull().default("not_connected"),
  url: text("url"),
  externalId: text("external_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertToolLinkSchema = createInsertSchema(toolLinksTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertToolLink = z.infer<typeof insertToolLinkSchema>;
export type ToolLink = typeof toolLinksTable.$inferSelect;
