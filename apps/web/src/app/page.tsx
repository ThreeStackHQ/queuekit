import { Activity, CheckCircle, X as XIcon, Zap, Eye, BarChart2, Bell, RefreshCw, Layers } from "lucide-react"
import Link from "next/link"

const CODE_INSTALL = `npm install @queuekit/agent`

const CODE_USAGE = `import { QueueKitAgent } from '@queuekit/agent'
import { Queue } from 'bullmq'

const agent = new QueueKitAgent({
  apiKey: process.env.QUEUEKIT_API_KEY,
})

// Monitor your queues
const emailQueue = new Queue('email-queue')
agent.monitor(emailQueue)`

const FEATURES = [
  {
    icon: Eye,
    title: "Queue Health Monitor",
    desc: "Real-time active, waiting, failed, and completed counts per queue. Know when something is wrong before your users do.",
  },
  {
    icon: Layers,
    title: "Job Browser",
    desc: "Search and filter jobs by status, queue, or name. Inspect payloads, errors, and stack traces in one click.",
  },
  {
    icon: BarChart2,
    title: "Throughput Charts",
    desc: "Area charts for jobs/min and failure rate over 1h, 6h, 24h, or 7 days. P95 processing time per queue.",
  },
  {
    icon: Bell,
    title: "Failure Alerts",
    desc: "Get notified via email or Slack when failure rate spikes, queue depth grows, or jobs get stuck.",
  },
  {
    icon: RefreshCw,
    title: "Job Replay",
    desc: "Retry failed jobs directly from the dashboard. Bulk retry multiple jobs at once.",
  },
  {
    icon: Zap,
    title: "Multi-App Support",
    desc: "Monitor queues across multiple Node.js apps from a single dashboard. Great for monorepos and microservices.",
  },
]

const COMPARISON = [
  {
    feature: "Queue monitoring",
    free: true,
    indie: true,
    bullmq: true,
    quirrel: false,
    board: true,
  },
  {
    feature: "Job browser & search",
    free: true,
    indie: true,
    bullmq: true,
    quirrel: false,
    board: "Limited",
  },
  {
    feature: "Failure alerts (email)",
    free: false,
    indie: true,
    bullmq: true,
    quirrel: false,
    board: false,
  },
  {
    feature: "Slack alerts",
    free: false,
    indie: false,
    bullmq: true,
    quirrel: false,
    board: false,
  },
  {
    feature: "Historical charts",
    free: "7 days",
    indie: "30 days",
    bullmq: "90 days",
    quirrel: false,
    board: false,
  },
  {
    feature: "Setup time",
    free: "2 min",
    indie: "2 min",
    bullmq: "~1 day",
    quirrel: "~30 min",
    board: "~1 hr",
  },
  {
    feature: "Price",
    free: "$0",
    indie: "$9/mo",
    bullmq: "$99+/mo",
    quirrel: "$25/mo",
    board: "Self-host cost",
  },
]

function CheckCell({ value }: { value: boolean | string }) {
  if (value === true) return <CheckCircle size={16} className="text-emerald-400 mx-auto" />
  if (value === false) return <XIcon size={16} className="text-slate-600 mx-auto" />
  return <span className="text-slate-300 text-xs">{value}</span>
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Sticky Header */}
      <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5 font-bold text-lg">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center flex-shrink-0">
              <Activity size={16} className="text-white" />
            </div>
            <span>QueueKit</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-400">
            <a href="#features" className="hover:text-slate-100 transition-colors">Features</a>
            <a href="#pricing" className="hover:text-slate-100 transition-colors">Pricing</a>
            <a href="#docs" className="hover:text-slate-100 transition-colors">Docs</a>
          </nav>

          <div className="flex items-center gap-3">
            <Link href="/login" className="text-sm text-slate-400 hover:text-slate-100 transition-colors">
              Log in
            </Link>
            <Link
              href="/signup"
              className="px-4 py-2 rounded-lg bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-600 transition-colors"
            >
              Start Free
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-6 pt-20 pb-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium mb-6">
            <Zap size={12} />
            Now with @queuekit/agent npm package
          </div>

          <h1 className="text-5xl md:text-6xl font-bold leading-tight mb-6">
            Monitor Your Job Queues.<br />
            <span className="text-emerald-400">Fix Failures Fast.</span>
          </h1>

          <p className="text-xl text-slate-400 max-w-2xl mx-auto mb-8">
            Drop in @queuekit/agent — connect your BullMQ queues in 2 minutes. See jobs, catch failures,
            get alerted. At 1/3rd the price of BullMQ Pro.
          </p>

          <div className="flex items-center justify-center gap-4 mb-12">
            <Link
              href="/signup"
              className="px-6 py-3 rounded-lg bg-emerald-500 text-white font-semibold hover:bg-emerald-600 transition-colors"
            >
              Start Free →
            </Link>
            <a
              href="https://github.com/ThreeStackHQ/queuekit"
              target="_blank"
              rel="noopener noreferrer"
              className="px-6 py-3 rounded-lg border border-slate-700 text-slate-300 font-semibold hover:border-slate-500 hover:text-slate-100 transition-colors"
            >
              View on GitHub
            </a>
          </div>

          {/* Code Block */}
          <div className="max-w-2xl mx-auto text-left">
            <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
              <div className="flex items-center gap-1.5 px-4 py-3 border-b border-slate-800">
                <div className="w-3 h-3 rounded-full bg-red-500/60" />
                <div className="w-3 h-3 rounded-full bg-amber-500/60" />
                <div className="w-3 h-3 rounded-full bg-emerald-500/60" />
                <span className="ml-2 text-xs text-slate-500">terminal</span>
              </div>
              <div className="p-5 font-mono text-sm">
                <div className="text-slate-500 mb-2">{`# Install`}</div>
                <div className="text-emerald-400 mb-4">{CODE_INSTALL}</div>
                <div className="text-slate-500 mb-2">{`# Usage`}</div>
                <pre className="text-slate-300 text-xs leading-relaxed whitespace-pre">{CODE_USAGE}</pre>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="max-w-6xl mx-auto px-6 py-16">
          <h2 className="text-2xl font-bold text-center mb-3">How It Works</h2>
          <p className="text-slate-400 text-center mb-10">Three steps from zero to monitoring</p>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                step: "1",
                title: "Install Agent",
                desc: "One npm package. No Redis changes, no separate server.",
                code: `npm install @queuekit/agent\n\nagent.monitor(myQueue)\n// That's it.`,
              },
              {
                step: "2",
                title: "See Your Queues",
                desc: "Dashboard auto-populates with queue stats, job counts, and throughput in real-time.",
                code: null,
              },
              {
                step: "3",
                title: "Fix Fast",
                desc: "Get alerted when jobs fail. Retry from the dashboard. Never dig through logs again.",
                code: null,
              },
            ].map(({ step, title, desc, code }) => (
              <div
                key={step}
                className="bg-slate-900 rounded-xl border border-slate-800 p-6"
              >
                <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-sm font-bold mb-4">
                  {step}
                </div>
                <h3 className="font-semibold text-slate-100 mb-2">{title}</h3>
                <p className="text-slate-400 text-sm mb-3">{desc}</p>
                {code && (
                  <pre className="bg-slate-950 rounded-lg p-3 text-xs font-mono text-emerald-400 leading-relaxed">
                    {code}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section id="features" className="max-w-6xl mx-auto px-6 py-16">
          <h2 className="text-2xl font-bold text-center mb-3">Everything You Need</h2>
          <p className="text-slate-400 text-center mb-10">Built for engineers who ship background jobs</p>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="bg-slate-900 rounded-xl border border-slate-800 p-5">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/20 flex items-center justify-center mb-3">
                  <Icon size={18} className="text-emerald-400" />
                </div>
                <h3 className="font-semibold text-slate-100 mb-1.5">{title}</h3>
                <p className="text-slate-400 text-sm">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="max-w-5xl mx-auto px-6 py-16">
          <h2 className="text-2xl font-bold text-center mb-3">Simple Pricing</h2>
          <p className="text-slate-400 text-center mb-10">
            Start free. Upgrade when you need more. Cancel anytime.
          </p>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                name: "Free",
                price: "$0",
                period: "",
                features: ["Up to 3 queues", "1 app", "7-day retention", "Basic dashboard", "Job browser"],
                cta: "Get Started",
                href: "/signup",
                highlight: false,
              },
              {
                name: "Indie",
                price: "$9",
                period: "/mo",
                features: ["Unlimited queues", "5 apps", "30-day retention", "Email alerts", "All charts", "Priority email support"],
                cta: "Start Free Trial",
                href: "/signup?plan=indie",
                highlight: true,
              },
              {
                name: "Pro",
                price: "$19",
                period: "/mo",
                features: ["Unlimited queues", "Unlimited apps", "90-day retention", "Slack alerts", "All charts", "Priority support", "Custom integrations"],
                cta: "Start Free Trial",
                href: "/signup?plan=pro",
                highlight: false,
              },
            ].map(({ name, price, period, features, cta, href, highlight }) => (
              <div
                key={name}
                className={`relative rounded-2xl border p-6 ${
                  highlight
                    ? "border-emerald-500 bg-emerald-500/5"
                    : "border-slate-800 bg-slate-900"
                }`}
              >
                {highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="px-3 py-1 rounded-full bg-emerald-500 text-white text-xs font-semibold">
                      Most Popular
                    </span>
                  </div>
                )}
                <div className="font-semibold text-slate-300 mb-1">{name}</div>
                <div className="flex items-end gap-1 mb-5">
                  <span className="text-4xl font-bold text-slate-100">{price}</span>
                  <span className="text-slate-400 text-sm mb-1">{period}</span>
                </div>
                <ul className="space-y-2.5 mb-6">
                  {features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-slate-300">
                      <CheckCircle size={14} className="text-emerald-400 flex-shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href={href}
                  className={`block text-center py-2.5 rounded-lg font-medium text-sm transition-colors ${
                    highlight
                      ? "bg-emerald-500 text-white hover:bg-emerald-600"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700"
                  }`}
                >
                  {cta}
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Comparison Table */}
        <section className="max-w-5xl mx-auto px-6 py-16">
          <h2 className="text-2xl font-bold text-center mb-3">How We Compare</h2>
          <p className="text-slate-400 text-center mb-10">QueueKit vs BullMQ Pro vs Quirrel vs Bull Board</p>

          <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800">
                  <th className="text-left px-5 py-4 text-slate-400 font-medium">Feature</th>
                  <th className="px-4 py-4 text-center font-semibold text-slate-300">QueueKit Free</th>
                  <th className="px-4 py-4 text-center font-semibold text-emerald-400">QueueKit $9</th>
                  <th className="px-4 py-4 text-center text-slate-400 font-medium">BullMQ Pro $99+</th>
                  <th className="px-4 py-4 text-center text-slate-400 font-medium">Quirrel $25</th>
                  <th className="px-4 py-4 text-center text-slate-400 font-medium">Bull Board</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {COMPARISON.map((row) => (
                  <tr key={row.feature} className="hover:bg-slate-800/40">
                    <td className="px-5 py-3 text-slate-300">{row.feature}</td>
                    <td className="px-4 py-3 text-center"><CheckCell value={row.free} /></td>
                    <td className="px-4 py-3 text-center bg-emerald-500/5"><CheckCell value={row.indie} /></td>
                    <td className="px-4 py-3 text-center"><CheckCell value={row.bullmq} /></td>
                    <td className="px-4 py-3 text-center"><CheckCell value={row.quirrel} /></td>
                    <td className="px-4 py-3 text-center"><CheckCell value={row.board} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Final CTA */}
        <section className="max-w-2xl mx-auto px-6 py-16 text-center">
          <h2 className="text-3xl font-bold mb-4">Start monitoring in 2 minutes</h2>
          <p className="text-slate-400 mb-8">
            Free forever for up to 3 queues. No credit card required.
          </p>
          <Link
            href="/signup"
            className="inline-block px-8 py-3 rounded-lg bg-emerald-500 text-white font-semibold hover:bg-emerald-600 transition-colors text-lg"
          >
            Get Started Free →
          </Link>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-slate-950">
        <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-emerald-500 flex items-center justify-center">
              <Activity size={12} className="text-white" />
            </div>
            <span className="font-semibold">QueueKit</span>
            <span className="text-slate-500 text-sm ml-2">© 2026 QueueKit. All rights reserved.</span>
          </div>
          <nav className="flex items-center gap-5 text-sm text-slate-400">
            <a href="#features" className="hover:text-slate-100 transition-colors">Features</a>
            <a href="#pricing" className="hover:text-slate-100 transition-colors">Pricing</a>
            <Link href="/login" className="hover:text-slate-100 transition-colors">Login</Link>
            <Link href="/signup" className="hover:text-slate-100 transition-colors">Sign Up</Link>
            <a
              href="https://github.com/ThreeStackHQ/queuekit"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-100 transition-colors"
            >
              GitHub
            </a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
