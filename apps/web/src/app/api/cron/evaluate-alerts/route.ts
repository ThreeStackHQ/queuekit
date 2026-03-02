import { NextRequest } from "next/server";

/**
 * GET /api/cron/evaluate-alerts
 *
 * Evaluates all enabled alert rules and fires notifications when thresholds are breached.
 * Protected by CRON_SECRET header (set in Vercel cron config or cron service).
 *
 * Cooldown: skips re-firing an alert if it was last fired within `windowMin` minutes.
 */
export async function GET(req: NextRequest) {
  // Cron authentication — prevent public triggering
  const secret = req.headers.get("x-cron-secret") ?? req.nextUrl.searchParams.get("secret");
  if (!secret || secret !== process.env.CRON_SECRET) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { db, schema } = await import("@/lib/db");
    const { eq, and, desc } = await import("drizzle-orm");

    // Fetch all enabled rules
    const rules = await db
      .select()
      .from(schema.alertRules)
      .where(eq(schema.alertRules.enabled, true));

    const fired: string[] = [];
    const skipped: string[] = [];

    for (const rule of rules) {
      // Cooldown check: don't re-fire within the rule's window
      if (rule.lastFiredAt) {
        const cooldownMs = rule.windowMin * 60 * 1000;
        if (Date.now() - rule.lastFiredAt.getTime() < cooldownMs) {
          skipped.push(rule.id);
          continue;
        }
      }

      // Get recent snapshots for this queue
      const since = new Date(Date.now() - rule.windowMin * 60 * 1000);
      const { sql, gte } = await import("drizzle-orm");

      const snapshots = await db
        .select()
        .from(schema.queueSnapshots)
        .where(
          and(
            eq(schema.queueSnapshots.queueName, rule.queueName),
            eq(schema.queueSnapshots.appId, rule.appId),
            gte(schema.queueSnapshots.capturedAt, since)
          )
        )
        .orderBy(desc(schema.queueSnapshots.capturedAt))
        .limit(100);

      if (snapshots.length === 0) continue;

      const threshold = Number(rule.threshold);
      let metricValue = 0;
      let triggered = false;

      switch (rule.condition) {
        case "failure_rate": {
          // failure_rate = failed / (active + failed) * 100
          const totalActive = snapshots.reduce((s, r) => s + r.active, 0);
          const totalFailed = snapshots.reduce((s, r) => s + r.failed, 0);
          const total = totalActive + totalFailed;
          metricValue = total > 0 ? (totalFailed / total) * 100 : 0;
          triggered = metricValue > threshold;
          break;
        }
        case "queue_depth": {
          const latest = snapshots[0];
          metricValue = latest ? latest.waiting + latest.active : 0;
          triggered = metricValue > threshold;
          break;
        }
        case "job_stuck": {
          const latest = snapshots[0];
          metricValue = latest?.active ?? 0;
          triggered = metricValue > threshold;
          break;
        }
      }

      if (!triggered) continue;

      // Insert alert history record
      await db.insert(schema.alertHistory).values({
        ruleId: rule.id,
        status: "fired",
        metricValue: String(metricValue),
        triggeredAt: new Date(),
      });

      // Update lastFiredAt on the rule (for cooldown)
      await db
        .update(schema.alertRules)
        .set({ lastFiredAt: new Date() })
        .where(eq(schema.alertRules.id, rule.id));

      // Send notification
      await sendNotification(rule, metricValue);
      fired.push(rule.id);
    }

    return Response.json({ evaluated: rules.length, fired: fired.length, skipped: skipped.length });
  } catch (err) {
    console.error("[evaluate-alerts] Error:", err);
    return Response.json({ error: "Failed to evaluate alerts" }, { status: 500 });
  }
}

async function sendNotification(
  rule: { channel: string; channelConfig: unknown; queueName: string; condition: string; threshold: string },
  metricValue: number
) {
  const config = rule.channelConfig as Record<string, string>;

  if (rule.channel === "email" && config.email) {
    const { Resend } = await import("resend");
    const resend = new Resend(process.env.RESEND_API_KEY!);
    const conditionText = escapeHtml(rule.condition.replace(/_/g, " "));
    const queueText = escapeHtml(rule.queueName);

    await resend.emails.send({
      from: "QueueKit Alerts <alerts@queuekit.threestack.io>",
      to: config.email,
      subject: `⚠️ Alert: ${conditionText} threshold breached on ${queueText}`,
      html: `
        <h2>QueueKit Alert Triggered</h2>
        <p><strong>Queue:</strong> ${queueText}</p>
        <p><strong>Condition:</strong> ${conditionText} &gt; ${escapeHtml(rule.threshold)}</p>
        <p><strong>Current value:</strong> ${metricValue.toFixed(2)}</p>
        <p>Visit your <a href="https://queuekit.threestack.io/dashboard/alerts">QueueKit dashboard</a> to investigate.</p>
      `,
    });
  } else if (rule.channel === "slack" && config.webhookUrl) {
    const conditionText = rule.condition.replace(/_/g, " ");
    await fetch(config.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `⚠️ *QueueKit Alert*: ${conditionText} > ${rule.threshold} on queue \`${rule.queueName}\` (current: ${metricValue.toFixed(2)})`,
      }),
    });
  }
}

/** Escape HTML special characters to prevent XSS in email templates */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}
