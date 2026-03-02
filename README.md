# QueueKit

**BullMQ queue monitoring for indie SaaS — at 1/3rd the price of BullMQ Pro.**

Monitor your job queues, retry failed jobs, track throughput, and get alerted on failures. Install in 2 minutes.

## Quick Start

```bash
npm install @queuekit/agent
```

```typescript
import { QueueKitAgent } from "@queuekit/agent";
import { emailQueue, notificationQueue } from "./queues";

const agent = new QueueKitAgent({
  apiKey: process.env.QUEUEKIT_API_KEY!,
  queues: [emailQueue, notificationQueue],
  interval: 30_000, // poll every 30s
});

agent.start();
```

That's it. Head to [queuekit.threestack.io](https://queuekit.threestack.io) to see your queues.

## Pricing

| Plan   | Price   | Apps | Queues    | Retention |
|--------|---------|------|-----------|-----------|
| Free   | $0      | 1    | 2         | 24h       |
| Indie  | $9/mo   | 5    | Unlimited | 7 days    |
| Pro    | $19/mo  | ∞    | Unlimited | 30 days   |

## Features

- **Queue Health Monitor** — active/waiting/failed/completed/delayed counts
- **Job Browser** — search, filter, view payloads, retry individual jobs
- **Throughput Charts** — jobs/min, failure rate, P95 processing time
- **Failure Alerts** — email or Slack when failure rate > X% or queue depth > N
- **Job Replay** — one-click retry of failed jobs
- **Multi-App** — monitor multiple BullMQ instances in one dashboard

## Stack

- Next.js 14 (App Router) + TypeScript
- PostgreSQL + Drizzle ORM
- TailwindCSS + Radix UI
- NextAuth v5 (GitHub + magic link)
- BullMQ (alert evaluation worker)
- Resend (email alerts + digest)
- Stripe (billing)

## Monorepo Structure

```
apps/
  web/          — Next.js dashboard
packages/
  db/           — Drizzle schema + client
  agent/        — @queuekit/agent npm package
  worker/       — BullMQ alert evaluation worker
```

## Development

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

---

Built by [ThreeStack](https://threestack.io)
