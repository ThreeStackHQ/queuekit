import {
  pgTable,
  text,
  timestamp,
  integer,
  numeric,
  boolean,
  jsonb,
  pgEnum,
  uuid,
  primaryKey,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import type { AdapterAccount } from "@auth/core/adapters";

// ─── Enums ───────────────────────────────────────────────────────────────────

export const planEnum = pgEnum("plan", ["free", "indie", "pro"]);
export const conditionEnum = pgEnum("condition", [
  "failure_rate",
  "queue_depth",
  "job_stuck",
]);
export const channelEnum = pgEnum("channel", ["email", "slack"]);
export const alertStatusEnum = pgEnum("alert_status", ["fired", "resolved"]);
export const jobStatusEnum = pgEnum("job_status", [
  "active",
  "waiting",
  "failed",
  "completed",
  "delayed",
]);

// ─── Core Tables ─────────────────────────────────────────────────────────────

export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  plan: planEnum("plan").notNull().default("free"),
  apiKeyHash: text("api_key_hash").notNull().unique(),
  emailDigestEnabled: boolean("email_digest_enabled").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const apps = pgTable("apps", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  redisUrlEncrypted: text("redis_url_encrypted"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const queueSnapshots = pgTable("queue_snapshots", {
  id: uuid("id").primaryKey().defaultRandom(),
  appId: uuid("app_id")
    .notNull()
    .references(() => apps.id, { onDelete: "cascade" }),
  queueName: text("queue_name").notNull(),
  active: integer("active").notNull().default(0),
  waiting: integer("waiting").notNull().default(0),
  failed: integer("failed").notNull().default(0),
  completed: integer("completed").notNull().default(0),
  delayed: integer("delayed").notNull().default(0),
  throughputPerMin: numeric("throughput_per_min", {
    precision: 10,
    scale: 2,
  })
    .notNull()
    .default("0"),
  capturedAt: timestamp("captured_at").notNull().defaultNow(),
});

export const jobs = pgTable("jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  appId: uuid("app_id")
    .notNull()
    .references(() => apps.id, { onDelete: "cascade" }),
  queueName: text("queue_name").notNull(),
  jobIdBullmq: text("job_id_bullmq").notNull(),
  name: text("name").notNull(),
  status: jobStatusEnum("status").notNull(),
  payload: jsonb("payload"),
  error: text("error"),
  stackTrace: text("stack_trace"),
  durationMs: integer("duration_ms"),
  retryRequested: boolean("retry_requested").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  processedAt: timestamp("processed_at"),
});

export const alertRules = pgTable("alert_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  appId: uuid("app_id").references(() => apps.id, { onDelete: "cascade" }), // nullable
  queueName: text("queue_name"), // nullable = all queues
  condition: conditionEnum("condition").notNull(),
  threshold: numeric("threshold", { precision: 10, scale: 2 }).notNull(),
  windowMin: integer("window_min").notNull().default(5),
  channel: channelEnum("channel").notNull(),
  channelConfig: jsonb("channel_config").notNull().$type<{
    email?: string;
    webhookUrl?: string;
  }>(),
  enabled: boolean("enabled").notNull().default(true),
  lastFiredAt: timestamp("last_fired_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const alertHistory = pgTable("alert_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  ruleId: uuid("rule_id")
    .notNull()
    .references(() => alertRules.id, { onDelete: "cascade" }),
  triggeredAt: timestamp("triggered_at").notNull().defaultNow(),
  status: text("status").notNull().default("fired"),
  notificationSent: boolean("notification_sent").notNull().default(false),
  metricValue: numeric("metric_value", { precision: 10, scale: 2 }),
});

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" })
    .unique(),
  stripeCustomerId: text("stripe_customer_id").notNull(),
  stripeSubscriptionId: text("stripe_subscription_id").notNull(),
  status: text("status").notNull().default("active"),
  currentPeriodEnd: timestamp("current_period_end"),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ─── NextAuth Tables ──────────────────────────────────────────────────────────

export const users = pgTable("users", {
  id: uuid("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  workspaceId: uuid("workspace_id").references(() => workspaces.id, {
    onDelete: "set null",
  }),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const accounts = pgTable(
  "accounts",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccount["type"]>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => ({
    compoundKey: primaryKey({
      columns: [account.provider, account.providerAccountId],
    }),
  })
);

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (vt) => ({
    compoundKey: primaryKey({ columns: [vt.identifier, vt.token] }),
  })
);

// ─── Relations ────────────────────────────────────────────────────────────────

export const workspacesRelations = relations(workspaces, ({ many, one }) => ({
  apps: many(apps),
  alertRules: many(alertRules),
  subscription: one(subscriptions, {
    fields: [workspaces.id],
    references: [subscriptions.workspaceId],
  }),
  users: many(users),
}));

export const usersRelations = relations(users, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [users.workspaceId],
    references: [workspaces.id],
  }),
}));

export const appsRelations = relations(apps, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [apps.workspaceId],
    references: [workspaces.id],
  }),
  queueSnapshots: many(queueSnapshots),
  jobs: many(jobs),
  alertRules: many(alertRules),
}));

export const queueSnapshotsRelations = relations(queueSnapshots, ({ one }) => ({
  app: one(apps, {
    fields: [queueSnapshots.appId],
    references: [apps.id],
  }),
}));

export const jobsRelations = relations(jobs, ({ one }) => ({
  app: one(apps, {
    fields: [jobs.appId],
    references: [apps.id],
  }),
}));

export const alertRulesRelations = relations(alertRules, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [alertRules.workspaceId],
    references: [workspaces.id],
  }),
  app: one(apps, {
    fields: [alertRules.appId],
    references: [apps.id],
  }),
  history: many(alertHistory),
}));

export const alertHistoryRelations = relations(alertHistory, ({ one }) => ({
  rule: one(alertRules, {
    fields: [alertHistory.ruleId],
    references: [alertRules.id],
  }),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [subscriptions.workspaceId],
    references: [workspaces.id],
  }),
}));

// ─── Types ────────────────────────────────────────────────────────────────────

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;
export type App = typeof apps.$inferSelect;
export type NewApp = typeof apps.$inferInsert;
export type QueueSnapshot = typeof queueSnapshots.$inferSelect;
export type NewQueueSnapshot = typeof queueSnapshots.$inferInsert;
export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;
export type AlertRule = typeof alertRules.$inferSelect;
export type NewAlertRule = typeof alertRules.$inferInsert;
export type AlertHistory = typeof alertHistory.$inferSelect;
export type NewAlertHistory = typeof alertHistory.$inferInsert;
export type Subscription = typeof subscriptions.$inferSelect;
export type NewSubscription = typeof subscriptions.$inferInsert;
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
