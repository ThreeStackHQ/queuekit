import { pgTable, text, timestamp, integer, numeric, boolean, jsonb, pgEnum, uuid, unique } from "drizzle-orm/pg-core";

export const planEnum = pgEnum("plan", ["free", "indie", "pro"]);
export const conditionEnum = pgEnum("condition", ["failure_rate", "queue_depth", "job_stuck"]);
export const channelEnum = pgEnum("channel", ["email", "slack"]);
export const alertStatusEnum = pgEnum("alert_status", ["fired", "resolved"]);
export const jobStatusEnum = pgEnum("job_status", ["active", "waiting", "failed", "completed", "delayed"]);

export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** NextAuth user ID (sub) — used for workspace ownership / IDOR prevention */
  ownerId: text("owner_id").notNull(),
  name: text("name").notNull(),
  plan: planEnum("plan").notNull().default("free"),
  apiKeyHash: text("api_key_hash").notNull().unique(),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  emailDigestEnabled: boolean("email_digest_enabled").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const apps = pgTable("apps", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  redisUrlEncrypted: text("redis_url_encrypted"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const queueSnapshots = pgTable("queue_snapshots", {
  id: uuid("id").primaryKey().defaultRandom(),
  appId: uuid("app_id").notNull().references(() => apps.id, { onDelete: "cascade" }),
  queueName: text("queue_name").notNull(),
  active: integer("active").notNull().default(0),
  waiting: integer("waiting").notNull().default(0),
  failed: integer("failed").notNull().default(0),
  completed: integer("completed").notNull().default(0),
  delayed: integer("delayed").notNull().default(0),
  throughputPerMin: numeric("throughput_per_min", { precision: 10, scale: 2 }).notNull().default("0"),
  capturedAt: timestamp("captured_at").notNull().defaultNow(),
});

export const jobs = pgTable("jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  appId: uuid("app_id").notNull().references(() => apps.id, { onDelete: "cascade" }),
  queueName: text("queue_name").notNull(),
  jobIdBullmq: text("job_id_bullmq").notNull(),
  name: text("name").notNull(),
  status: jobStatusEnum("status").notNull(),
  payload: jsonb("payload"),
  error: text("error"),
  stackTrace: text("stack_trace"),
  durationMs: integer("duration_ms"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  processedAt: timestamp("processed_at"),
}, (t) => ({
  // Unique constraint for ON CONFLICT DO UPDATE deduplication
  uniqAppJob: unique("jobs_app_bullmq_uniq").on(t.appId, t.jobIdBullmq),
}));

export const alertRules = pgTable("alert_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  appId: uuid("app_id").notNull().references(() => apps.id, { onDelete: "cascade" }),
  queueName: text("queue_name").notNull(),
  condition: conditionEnum("condition").notNull(),
  threshold: numeric("threshold", { precision: 10, scale: 2 }).notNull(),
  windowMin: integer("window_min").notNull().default(5),
  channel: channelEnum("channel").notNull(),
  channelConfig: jsonb("channel_config").notNull(), // { email } or { webhookUrl }
  enabled: boolean("enabled").notNull().default(true),
  lastFiredAt: timestamp("last_fired_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const alertHistory = pgTable("alert_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  ruleId: uuid("rule_id").notNull().references(() => alertRules.id, { onDelete: "cascade" }),
  status: alertStatusEnum("status").notNull().default("fired"),
  metricValue: numeric("metric_value", { precision: 10, scale: 2 }),
  triggeredAt: timestamp("triggered_at").notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at"),
});

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }).unique(),
  stripeCustomerId: text("stripe_customer_id").notNull(),
  stripeSubscriptionId: text("stripe_subscription_id").notNull(),
  plan: planEnum("plan").notNull(),
  currentPeriodEnd: timestamp("current_period_end"),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
