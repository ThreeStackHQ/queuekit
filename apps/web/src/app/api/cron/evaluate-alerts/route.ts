export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  alertRules,
  alertHistory,
  queueSnapshots,
  jobs,
  workspaces,
  users,
} from "@queuekit/db";
import { eq, and, gte, lte, desc, sql } from "drizzle-orm";
import { Resend } from "resend";

const getResend = () => new Resend(process.env.RESEND_API_KEY!);

// ─── GET /api/cron/evaluate-alerts ───────────────────────────────────────────
// Triggered by Vercel Cron every 5 minutes

export async function GET(req: NextRequest) {
  // Verify cron secret
  const authHeader = req.headers.get("authorization");
  if (
    process.env.CRON_SECRET &&
    authHeader !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const thirtyMinAgo = new Date(now.getTime() - 30 * 60 * 1000);

  // Load all enabled alert rules
  const rules = await db.query.alertRules.findMany({
    where: eq(alertRules.enabled, true),
    with: {
      workspace: {
        columns: { id: true },
      },
    },
  });

  let fired = 0;

  for (const rule of rules) {
    // Check: not already fired in the last 30 minutes
    const recentFire = await db.query.alertHistory.findFirst({
      where: and(
        eq(alertHistory.ruleId, rule.id),
        gte(alertHistory.triggeredAt, thirtyMinAgo)
      ),
      columns: { id: true },
    });

    if (recentFire) continue;

    const windowStart = new Date(now.getTime() - rule.windowMin * 60 * 1000);

    let triggered = false;
    let metricValue = 0;

    if (rule.condition === "failure_rate") {
      // Aggregate failed, completed, active from snapshots in window
      const snapshots = await db.query.queueSnapshots.findMany({
        where: and(
          rule.appId ? eq(queueSnapshots.appId, rule.appId) : undefined,
          rule.queueName
            ? eq(queueSnapshots.queueName, rule.queueName)
            : undefined,
          gte(queueSnapshots.capturedAt, windowStart)
        ),
        columns: { failed: true, completed: true, active: true },
      });

      if (snapshots.length > 0) {
        const totalFailed = snapshots.reduce((s, r) => s + r.failed, 0);
        const totalProcessed = snapshots.reduce(
          (s, r) => s + r.failed + r.completed + r.active,
          0
        );
        metricValue =
          totalProcessed > 0 ? (totalFailed / totalProcessed) * 100 : 0;
        triggered = metricValue > Number(rule.threshold);
      }
    } else if (rule.condition === "queue_depth") {
      // Latest snapshot: waiting + delayed > threshold
      const latest = await db.query.queueSnapshots.findFirst({
        where: and(
          rule.appId ? eq(queueSnapshots.appId, rule.appId) : undefined,
          rule.queueName
            ? eq(queueSnapshots.queueName, rule.queueName)
            : undefined,
          gte(queueSnapshots.capturedAt, windowStart)
        ),
        orderBy: [desc(queueSnapshots.capturedAt)],
        columns: { waiting: true, delayed: true },
      });

      if (latest) {
        metricValue = latest.waiting + latest.delayed;
        triggered = metricValue > Number(rule.threshold);
      }
    } else if (rule.condition === "job_stuck") {
      // Any active job older than threshold minutes
      const stuckCutoff = new Date(
        now.getTime() - Number(rule.threshold) * 60 * 1000
      );

      const stuckJob = await db.query.jobs.findFirst({
        where: and(
          rule.appId ? eq(jobs.appId, rule.appId) : undefined,
          rule.queueName ? eq(jobs.queueName, rule.queueName) : undefined,
          eq(jobs.status, "active"),
          lte(jobs.createdAt, stuckCutoff)
        ),
        columns: { id: true },
      });

      triggered = !!stuckJob;
      metricValue = triggered ? Number(rule.threshold) + 1 : 0;
    }

    if (!triggered) continue;

    // Insert alert_history
    await db.insert(alertHistory).values({
      ruleId: rule.id,
      status: "fired",
      notificationSent: false,
      metricValue: metricValue.toFixed(2),
    });

    // Update lastFiredAt on the rule
    await db
      .update(alertRules)
      .set({ lastFiredAt: now })
      .where(eq(alertRules.id, rule.id));

    // Send notification
    const notificationSent = await sendNotification(rule, metricValue, now);

    if (notificationSent) {
      // Mark notification sent
      const latestHistory = await db.query.alertHistory.findFirst({
        where: eq(alertHistory.ruleId, rule.id),
        orderBy: [desc(alertHistory.triggeredAt)],
        columns: { id: true },
      });
      if (latestHistory) {
        await db
          .update(alertHistory)
          .set({ notificationSent: true })
          .where(eq(alertHistory.id, latestHistory.id));
      }
    }

    fired++;
  }

  return NextResponse.json({
    ok: true,
    rules_evaluated: rules.length,
    alerts_fired: fired,
    evaluated_at: now.toISOString(),
  });
}

async function sendNotification(
  rule: {
    id: string;
    workspaceId: string;
    condition: string;
    threshold: string;
    windowMin: number;
    channel: "email" | "slack";
    channelConfig: { email?: string; webhookUrl?: string };
    queueName: string | null;
  },
  metricValue: number,
  firedAt: Date
): Promise<boolean> {
  const conditionLabels: Record<string, string> = {
    failure_rate: "Failure Rate",
    queue_depth: "Queue Depth",
    job_stuck: "Job Stuck",
  };

  const subject = `⚠️ QueueKit Alert: ${conditionLabels[rule.condition] ?? rule.condition} exceeded`;
  const body = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: #10b981; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
        <h2 style="margin: 0;">⚠️ QueueKit Alert Fired</h2>
      </div>
      <div style="background: #111827; color: #e5e7eb; padding: 24px; border-radius: 0 0 8px 8px;">
        <p><strong>Condition:</strong> ${conditionLabels[rule.condition]}</p>
        <p><strong>Queue:</strong> ${rule.queueName ?? "All queues"}</p>
        <p><strong>Metric Value:</strong> ${metricValue.toFixed(2)} (threshold: ${rule.threshold})</p>
        <p><strong>Window:</strong> Last ${rule.windowMin} minutes</p>
        <p><strong>Fired at:</strong> ${firedAt.toISOString()}</p>
        <p style="margin-top: 24px;">
          <a href="https://queuekit.threestack.io/dashboard" 
             style="background: #10b981; color: white; padding: 10px 20px; border-radius: 6px; text-decoration: none;">
            View Dashboard →
          </a>
        </p>
      </div>
    </div>
  `;

  try {
    if (rule.channel === "email") {
      // Get workspace owner email if not in channelConfig
      const toEmail =
        rule.channelConfig.email ?? (await getWorkspaceOwnerEmail(rule.workspaceId));
      if (!toEmail) return false;

      await getResend().emails.send({
        from: "QueueKit Alerts <alerts@queuekit.threestack.io>",
        to: toEmail,
        subject,
        html: body,
      });
      return true;
    } else if (rule.channel === "slack") {
      const webhookUrl = rule.channelConfig.webhookUrl;
      if (!webhookUrl) return false;

      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: `⚠️ *QueueKit Alert*: ${conditionLabels[rule.condition]} exceeded on ${rule.queueName ?? "all queues"}. Value: ${metricValue.toFixed(2)} (threshold: ${rule.threshold})`,
        }),
      });
      return res.ok;
    }
  } catch (err) {
    console.error("[QueueKit] Alert notification failed:", err);
  }

  return false;
}

async function getWorkspaceOwnerEmail(
  workspaceId: string
): Promise<string | null> {
  const user = await db.query.users.findFirst({
    where: eq(users.workspaceId, workspaceId),
    columns: { email: true },
  });
  return user?.email ?? null;
}
