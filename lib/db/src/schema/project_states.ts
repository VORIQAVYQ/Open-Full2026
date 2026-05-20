import { pgTable, serial, integer, timestamp, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { projects } from "./projects";
import { users } from "./users";

export const projectStates = pgTable("project_states", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  state: text("state").notNull(), // draft, review, approved, published
  note: text("note"),
  changedBy: integer("changed_by")
    .references(() => users.id, { onDelete: "set null" }),
  changedAt: timestamp("changed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertProjectStateSchema = createInsertSchema(projectStates).omit({
  id: true,
  changedAt: true,
});

export type ProjectState = typeof projectStates.$inferSelect;
export type InsertProjectState = z.infer<typeof insertProjectStateSchema>;
