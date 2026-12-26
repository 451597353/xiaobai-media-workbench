// Drizzle schema for 小白自媒体工作台.
//
// The whole workbench (IP profile, interview answers, account registry,
// benchmark notes, drafts, topic queue) is one JSON document in a single
// row. The client edits it as a unit and autosaves it whole, so there is
// nothing inside the document that needs relational queries. A fresh
// space starts from an empty document: no example profile, no seeded
// account, nothing personal is shipped with the source.
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const workbenchState = sqliteTable("workbench_state", {
  id: integer("id").primaryKey(),
  data: text("data").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
