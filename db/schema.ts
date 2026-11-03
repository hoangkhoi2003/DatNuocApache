import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const clubState = sqliteTable("club_state", {
  id: text("id").primaryKey(),
  revision: integer("revision").notNull().default(0),
  value: text("value").notNull(),
});

export const adminSessions = sqliteTable("admin_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  expiresAt: integer("expires_at").notNull(),
  credentialVersion: text("credential_version").notNull(),
});
export const adminLoginLimits = sqliteTable("admin_login_limits", {
  key: text("key").primaryKey(),
  attempts: integer("attempts").notNull(),
  expiresAt: integer("expires_at").notNull(),
});
