import type { Queue } from "bullmq";

export interface QueueKitAgentOptions {
  /** Your QueueKit API key */
  apiKey: string;
  /** BullMQ Queue instances to monitor */
  queues: Queue[];
  /** Polling interval in ms (default: 30000) */
  interval?: number;
  /** QueueKit API base URL (default: https://queuekit.threestack.io) */
  baseUrl?: string;
}

export interface QueueMetrics {
  queueName: string;
  active: number;
  waiting: number;
  failed: number;
  completed: number;
  delayed: number;
  throughputPerMin: number;
  jobs: JobSnapshot[];
}

export interface JobSnapshot {
  id: string;
  name: string;
  status: "active" | "waiting" | "failed" | "completed" | "delayed";
  payload?: unknown;
  error?: string;
  stackTrace?: string;
  durationMs?: number;
  createdAt?: string;
  processedAt?: string;
}

export class QueueKitAgent {
  private options: Required<QueueKitAgentOptions>;
  private timer: NodeJS.Timeout | null = null;
  private completedCountCache = new Map<string, number>();

  constructor(options: QueueKitAgentOptions) {
    this.options = {
      interval: 30_000,
      baseUrl: "https://queuekit.threestack.io",
      ...options,
    };
  }

  start(): void {
    if (this.timer) return;
    // Run immediately, then on interval
    void this.collect();
    this.timer = setInterval(() => void this.collect(), this.options.interval);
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
        this.options.queues.map((q) => this.getQueueMetrics(q))
      );
      await this.send(metrics);
    } catch (err) {
      console.error("[QueueKit] Failed to collect metrics:", err);
    }
  }

  private async getQueueMetrics(queue: Queue): Promise<QueueMetrics> {
    const [counts, failedJobs, activeJobs] = await Promise.all([
      queue.getJobCounts("active", "waiting", "failed", "completed", "delayed"),
      queue.getFailed(0, 50),
      queue.getActive(0, 20),
    ]);

    // Crude throughput: completed delta since last check
    const prevCompleted = this.completedCountCache.get(queue.name) ?? counts.completed;
    const delta = Math.max(0, counts.completed - prevCompleted);
    const throughputPerMin = (delta / (this.options.interval / 1000)) * 60;
    this.completedCountCache.set(queue.name, counts.completed);

    const jobs: JobSnapshot[] = [
      ...failedJobs.map((j) => ({
        id: String(j.id),
        name: j.name,
        status: "failed" as const,
        payload: j.data,
        error: j.failedReason,
        stackTrace: j.stacktrace?.join("\n"),
        durationMs: j.processedOn && j.finishedOn ? j.finishedOn - j.processedOn : undefined,
        createdAt: j.timestamp ? new Date(j.timestamp).toISOString() : undefined,
        processedAt: j.processedOn ? new Date(j.processedOn).toISOString() : undefined,
      })),
      ...activeJobs.map((j) => ({
        id: String(j.id),
        name: j.name,
        status: "active" as const,
        payload: j.data,
        createdAt: j.timestamp ? new Date(j.timestamp).toISOString() : undefined,
        processedAt: j.processedOn ? new Date(j.processedOn).toISOString() : undefined,
      })),
    ];

    return {
      queueName: queue.name,
      active: counts.active,
      waiting: counts.waiting,
      failed: counts.failed,
      completed: counts.completed,
      delayed: counts.delayed,
      throughputPerMin: Math.round(throughputPerMin * 100) / 100,
      jobs,
    };
  }

  private async send(metrics: QueueMetrics[]): Promise<void> {
    const res = await fetch(`${this.options.baseUrl}/api/v1/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.options.apiKey}`,
      },
      body: JSON.stringify({ metrics }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`QueueKit ingest failed ${res.status}: ${text}`);
    }
  }
}
