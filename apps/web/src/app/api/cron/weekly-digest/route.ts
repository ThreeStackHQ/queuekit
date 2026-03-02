export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  workspaces,
  apps,
  queueSnapshots,
  jobs,
  alertHistory,
  users,
} from "@queuekit/db";
import { eq, gte, and, sql, desc, count } from "drizzle-orm";
import { Resend } from "resend";
import crypto from "crypto";

const getResend = () => new Resend(process.env.RESEND_API_KEY!);

// ─── GET /api/cron/weekly-digest ─────────────────────────────────────────────
// Triggered every Monday 9AM UTC via Vercel Cron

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
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  // Get all workspaces with email digest enabled
  const allWorkspaces = await db.query.workspaces.findMany({
    where: eq(workspaces.emailDigestEnabled, true),
    columns: { id: true, name: true },
    with: {
      users: { columns: { email: true }, limit: 1 },
      apps: { columns: { id: true, name: true } },
    },
  });

  let sent = 0;
  let skipped = 0;

  for (const workspace of allWorkspaces) {
    const ownerEmail = workspace.users[0]?.email;
    if (!ownerEmail || workspace.apps.length === 0) {
      skipped++;
      continue;
    }

    const appIds = workspace.apps.map((a) => a.id);

    // Check: any activity this week
    const thisWeekSnapshots = await db.query.queueSnapshots.findMany({
      where: and(
        sql`${queueSnapshots.appId} = ANY(ARRAY[${sql.join(appIds.map((id) => sql`${id}::uuid`), sql`, `)}]::uuid[])`,
        gte(queueSnapshots.capturedAt, oneWeekAgo)
      ),
      columns: {
        queueName: true,
        failed: true,
        completed: true,
        active: true,
        capturedAt: true,
      },
    });

    if (thisWeekSnapshots.length === 0) {
      skipped++;
      continue;
    }

    // This week stats
    const thisWeekCompleted = thisWeekSnapshots.reduce(
      (s, r) => s + r.completed,
      0
    );
    const thisWeekFailed = thisWeekSnapshots.reduce((s, r) => s + r.failed, 0);
    const thisWeekTotal = thisWeekCompleted + thisWeekFailed;

    // Last week stats
    const lastWeekSnapshots = await db.query.queueSnapshots.findMany({
      where: and(
        sql`${queueSnapshots.appId} = ANY(ARRAY[${sql.join(appIds.map((id) => sql`${id}::uuid`), sql`, `)}]::uuid[])`,
        gte(queueSnapshots.capturedAt, twoWeeksAgo),
        sql`${queueSnapshots.capturedAt} < ${oneWeekAgo}`
      ),
      columns: { failed: true, completed: true },
    });

    const lastWeekCompleted = lastWeekSnapshots.reduce(
      (s, r) => s + r.completed,
      0
    );
    const lastWeekFailed = lastWeekSnapshots.reduce((s, r) => s + r.failed, 0);
    const lastWeekTotal = lastWeekCompleted + lastWeekFailed;

    const changePercent =
      lastWeekTotal > 0
        ? Math.round(((thisWeekTotal - lastWeekTotal) / lastWeekTotal) * 100)
        : null;

    // Top 3 failing queues
    const queueStats = new Map<
      string,
      { failed: number; total: number }
    >();
    for (const snap of thisWeekSnapshots) {
      const existing = queueStats.get(snap.queueName) ?? {
        failed: 0,
        total: 0,
      };
      existing.failed += snap.failed;
      existing.total += snap.failed + snap.completed + snap.active;
      queueStats.set(snap.queueName, existing);
    }

    const topFailingQueues = [...queueStats.entries()]
      .map(([name, stats]) => ({
        name,
        failureRate:
          stats.total > 0
            ? Math.round((stats.failed / stats.total) * 100 * 10) / 10
            : 0,
      }))
      .filter((q) => q.failureRate > 0)
      .sort((a, b) => b.failureRate - a.failureRate)
      .slice(0, 3);

    // P95 processing time from jobs table
    const weekJobs = await db.query.jobs.findMany({
      where: and(
        sql`${jobs.appId} = ANY(ARRAY[${sql.join(appIds.map((id) => sql`${id}::uuid`), sql`, `)}]::uuid[])`,
        gte(jobs.createdAt, oneWeekAgo),
        eq(jobs.status, "completed")
      ),
      columns: { queueName: true, durationMs: true },
    });

    const durationsByQueue = new Map<string, number[]>();
    for (const j of weekJobs) {
      if (j.durationMs !== null && j.durationMs !== undefined) {
        const arr = durationsByQueue.get(j.queueName) ?? [];
        arr.push(j.durationMs);
        durationsByQueue.set(j.queueName, arr);
      }
    }

    const p95ByQueue = [...durationsByQueue.entries()].map(([name, durations]) => ({
      name,
      p95Ms: computeP95(durations),
    }));

    // Alert fires this week
    const alertFires = await db.query.alertHistory.findMany({
      where: gte(alertHistory.triggeredAt, oneWeekAgo),
      columns: { id: true },
    });
    const alertFiresCount = alertFires.length;

    // Unsubscribe token
    const unsubToken = crypto
      .createHmac("sha256", process.env.AUTH_SECRET ?? "queuekit")
      .update(workspace.id)
      .digest("hex");

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ?? "https://queuekit.threestack.io";

    const html = buildDigestEmail({
      workspaceName: workspace.name,
      thisWeekTotal,
      lastWeekTotal,
      changePercent,
      topFailingQueues,
      p95ByQueue,
      alertFiresCount,
      unsubToken,
      appUrl,
    });

    try {
      await getResend().emails.send({
        from: "digest@queuekit.threestack.io",
        to: ownerEmail,
        subject: "QueueKit Weekly: Your job queues this week 📊",
        html,
      });
      sent++;
    } catch (err) {
      console.error(`[WeeklyDigest] Failed to send to ${ownerEmail}:`, err);
      skipped++;
    }
  }

  return NextResponse.json({
    ok: true,
    workspaces_total: allWorkspaces.length,
    emails_sent: sent,
    skipped,
    generated_at: now.toISOString(),
  });
}

function computeP95(durations: number[]): number {
  if (durations.length === 0) return 0;
  const sorted = [...durations].sort((a, b) => a - b);
  const idx = Math.floor(sorted.length * 0.95);
  return sorted[Math.min(idx, sorted.length - 1)] ?? 0;
}

interface DigestEmailParams {
  workspaceName: string;
  thisWeekTotal: number;
  lastWeekTotal: number;
  changePercent: number | null;
  topFailingQueues: { name: string; failureRate: number }[];
  p95ByQueue: { name: string; p95Ms: number }[];
  alertFiresCount: number;
  unsubToken: string;
  appUrl: string;
}

function buildDigestEmail(p: DigestEmailParams): string {
  const changeHtml =
    p.changePercent !== null
      ? p.changePercent >= 0
        ? `<span style="color: #10b981;">▲ ${p.changePercent}%</span>`
        : `<span style="color: #ef4444;">▼ ${Math.abs(p.changePercent)}%</span>`
      : `<span style="color: #6b7280;">—</span>`;

  const failingQueuesHtml =
    p.topFailingQueues.length > 0
      ? p.topFailingQueues
          .map(
            (q) =>
              `<tr>
                <td style="padding: 8px 12px; color: #e5e7eb;">${q.name}</td>
                <td style="padding: 8px 12px; color: #ef4444; text-align: right;">${q.failureRate}%</td>
              </tr>`
          )
          .join("")
      : `<tr><td colspan="2" style="padding: 12px; color: #6b7280; text-align: center;">No failing queues 🎉</td></tr>`;

  const p95Html =
    p.p95ByQueue.length > 0
      ? p.p95ByQueue
          .map(
            (q) =>
              `<tr>
                <td style="padding: 8px 12px; color: #e5e7eb;">${q.name}</td>
                <td style="padding: 8px 12px; color: #a3e635; text-align: right;">${q.p95Ms}ms</td>
              </tr>`
          )
          .join("")
      : `<tr><td colspan="2" style="padding: 12px; color: #6b7280; text-align: center;">No data yet</td></tr>`;

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin: 0; padding: 0; background: #030712; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
    <!-- Header -->
    <div style="background: linear-gradient(135deg, #064e3b 0%, #065f46 100%); border-radius: 12px 12px 0 0; padding: 32px; text-align: center;">
      <div style="display: inline-flex; align-items: center; gap: 10px; margin-bottom: 8px;">
        <span style="font-size: 24px;">⚡</span>
        <span style="color: white; font-size: 24px; font-weight: 700;">QueueKit</span>
      </div>
      <h1 style="color: white; font-size: 20px; margin: 8px 0 0;">Your weekly queue digest</h1>
      <p style="color: #a7f3d0; margin: 4px 0 0; font-size: 14px;">${p.workspaceName}</p>
    </div>

    <!-- Stats -->
    <div style="background: #111827; padding: 32px;">
      <!-- Jobs Processed -->
      <div style="background: #1f2937; border-radius: 8px; padding: 20px; margin-bottom: 16px;">
        <p style="color: #9ca3af; font-size: 12px; margin: 0 0 8px; text-transform: uppercase; letter-spacing: 0.05em;">Jobs Processed This Week</p>
        <div style="display: flex; align-items: baseline; gap: 12px;">
          <span style="color: white; font-size: 36px; font-weight: 700;">${p.thisWeekTotal.toLocaleString()}</span>
          ${changeHtml}
        </div>
        <p style="color: #6b7280; font-size: 12px; margin: 4px 0 0;">Last week: ${p.lastWeekTotal.toLocaleString()}</p>
      </div>

      <!-- Alert Fires -->
      <div style="background: #1f2937; border-radius: 8px; padding: 16px; margin-bottom: 16px;">
        <p style="color: #9ca3af; font-size: 12px; margin: 0 0 4px; text-transform: uppercase; letter-spacing: 0.05em;">Alert Fires This Week</p>
        <span style="color: ${p.alertFiresCount > 0 ? "#f59e0b" : "#10b981"}; font-size: 24px; font-weight: 600;">${p.alertFiresCount}</span>
      </div>

      <!-- Top Failing Queues -->
      <div style="background: #1f2937; border-radius: 8px; padding: 20px; margin-bottom: 16px;">
        <p style="color: #9ca3af; font-size: 12px; margin: 0 0 12px; text-transform: uppercase; letter-spacing: 0.05em;">Top Failing Queues</p>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr>
              <th style="padding: 8px 12px; color: #6b7280; font-size: 11px; text-align: left;">Queue</th>
              <th style="padding: 8px 12px; color: #6b7280; font-size: 11px; text-align: right;">Failure Rate</th>
            </tr>
          </thead>
          <tbody>
            ${failingQueuesHtml}
          </tbody>
        </table>
      </div>

      <!-- P95 Processing Time -->
      <div style="background: #1f2937; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
        <p style="color: #9ca3af; font-size: 12px; margin: 0 0 12px; text-transform: uppercase; letter-spacing: 0.05em;">P95 Processing Time</p>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr>
              <th style="padding: 8px 12px; color: #6b7280; font-size: 11px; text-align: left;">Queue</th>
              <th style="padding: 8px 12px; color: #6b7280; font-size: 11px; text-align: right;">P95</th>
            </tr>
          </thead>
          <tbody>
            ${p95Html}
          </tbody>
        </table>
      </div>

      <!-- CTA -->
      <div style="text-align: center;">
        <a href="${p.appUrl}/dashboard"
           style="display: inline-block; background: #10b981; color: white; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 15px;">
          View Dashboard →
        </a>
      </div>
    </div>

    <!-- Footer -->
    <div style="background: #0d1117; border-radius: 0 0 12px 12px; padding: 20px; text-align: center; border-top: 1px solid #1f2937;">
      <p style="color: #4b5563; font-size: 12px; margin: 0 0 8px;">
        You're receiving this because you have QueueKit weekly digests enabled.
      </p>
      <a href="${p.appUrl}/api/unsubscribe?token=${p.unsubToken}"
         style="color: #6b7280; font-size: 12px; text-decoration: underline;">
        Unsubscribe
      </a>
    </div>
  </div>
</body>
</html>
  `.trim();
}
