import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const workItemsTable = pgTable("work_items", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  title: text("title").notNull(),
  status: text("status").notNull().default("todo"),
  owner: text("owner"),
  priority: text("priority").notNull().default("medium"),
  acceptance: text("acceptance"),
  service: text("service").notNull().default("general"),
  meetingId: text("meeting_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertWorkItemSchema = createInsertSchema(workItemsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertWorkItem = z.infer<typeof insertWorkItemSchema>;
export type WorkItem = typeof workItemsTable.$inferSelect;
