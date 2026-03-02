import type { Queue, Job as BullJob } from "bullmq";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface QueueKitAgentOptions {
  /** Your QueueKit API key (qk_live_...) */
  apiKey: string;
  /** BullMQ Queue instances to monitor */
  queues: Queue[];
  /** Polling interval in ms (default: 30000) */
  interval?: number;
  /** QueueKit ingest endpoint (default: https://queuekit.threestack.io/api/v1/ingest) */
  endpoint?: string;
}

export interface QueueMetrics {
  name: string;
  active: number;
  waiting: number;
  failed: number;
  completed: number;
  delayed: number;
  throughput_per_min: number;
  jobs: JobSnapshot[];
}

export interface JobSnapshot {
  id: string;
  name: string;
  status: "active" | "waiting" | "failed" | "completed" | "delayed";
  payload?: unknown;
  error?: string;
  duration_ms?: number;
  created_at?: string;
  processed_at?: string;
}

export interface IngestPayload {
  queues: QueueMetrics[];
}

// ─── Agent ────────────────────────────────────────────────────────────────────

export class QueueKitAgent {
  private readonly apiKey: string;
  private readonly queues: Queue[];
  private readonly interval: number;
  private readonly endpoint: string;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** Track completed count per queue to compute throughput */
  private completedCache = new Map<string, number>();

  constructor(options: QueueKitAgentOptions) {
    this.apiKey = options.apiKey;
    this.queues = options.queues;
    this.interval = options.interval ?? 30_000;
    this.endpoint =
      options.endpoint ??
      "https://queuekit.threestack.io/api/v1/ingest";
  }

  start(): void {
    if (this.timer) return;
    // Collect immediately, then on interval
    void this.collect();
    this.timer = setInterval(() => void this.collect(), this.interval);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async collect(): Promise<void> {
    try {
      const metrics = await Promise.all(
        this.queues.map((q) => this.getQueueMetrics(q))
      );
      await this.send({ queues: metrics });
    } catch (err) {
      console.error("[QueueKit] collect error:", err);
    }
  }

  private async getQueueMetrics(queue: Queue): Promise<QueueMetrics> {
    const [counts, failedJobs, activeJobs] = await Promise.all([
      queue.getJobCounts("active", "waiting", "failed", "completed", "delayed"),
      queue.getFailed(0, 50),
      queue.getActive(0, 20),
    ]);

    // Throughput: completed delta / interval seconds * 60
    const prevCompleted = this.completedCache.get(queue.name) ?? counts.completed;
    const delta = Math.max(0, counts.completed - prevCompleted);
    const throughputPerMin =
      Math.round(((delta / (this.interval / 1000)) * 60) * 100) / 100;
    this.completedCache.set(queue.name, counts.completed);

    const jobs: JobSnapshot[] = [
      ...failedJobs.map((j: BullJob) => this.mapJob(j, "failed")),
      ...activeJobs.map((j: BullJob) => this.mapJob(j, "active")),
    ];

    return {
      name: queue.name,
      active: counts.active,
      waiting: counts.waiting,
      failed: counts.failed,
      completed: counts.completed,
      delayed: counts.delayed,
      throughput_per_min: throughputPerMin,
      jobs,
    };
  }

  private mapJob(
    j: BullJob,
    status: "active" | "waiting" | "failed" | "completed" | "delayed"
  ): JobSnapshot {
    return {
      id: String(j.id),
      name: j.name,
      status,
      payload: j.data,
      error: j.failedReason,
      duration_ms:
        j.processedOn && j.finishedOn
          ? j.finishedOn - j.processedOn
          : undefined,
      created_at: j.timestamp
        ? new Date(j.timestamp).toISOString()
        : undefined,
      processed_at: j.processedOn
        ? new Date(j.processedOn).toISOString()
        : undefined,
    };
  }

  private async send(payload: IngestPayload): Promise<void> {
    const res = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": this.apiKey,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`[QueueKit] ingest failed ${res.status}: ${text}`);
    }
  }
}
