import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export default async function HomePage() {
  const session = await auth();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <main className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center px-6">
      <div className="max-w-4xl mx-auto text-center">
        {/* Logo */}
        <div className="flex items-center justify-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-lg bg-emerald-500 flex items-center justify-center">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="3" width="20" height="14" rx="2"/>
              <path d="M8 21h8M12 17v4"/>
            </svg>
          </div>
          <span className="text-2xl font-bold">QueueKit</span>
        </div>

        {/* Hero */}
        <h1 className="text-5xl font-bold mb-6 leading-tight">
          Monitor Your Job Queues.<br />
          <span className="text-emerald-400">Fix Failures Fast.</span>
        </h1>
        <p className="text-xl text-gray-400 mb-10 max-w-2xl mx-auto">
          Real-time BullMQ queue monitoring, job browser, failure alerts, and
          throughput charts. At $9/mo — a fraction of BullMQ Pro.
        </p>

        <div className="flex gap-4 justify-center mb-16">
          <a
            href="/auth/signin"
            className="px-8 py-3 bg-emerald-500 text-white font-semibold rounded-lg hover:bg-emerald-600 transition-colors"
          >
            Get Started Free
          </a>
          <a
            href="#how-it-works"
            className="px-8 py-3 border border-gray-700 text-gray-300 font-semibold rounded-lg hover:border-gray-500 transition-colors"
          >
            How It Works
          </a>
        </div>

        {/* How it works */}
        <div id="how-it-works" className="grid grid-cols-3 gap-6 mb-16">
          {[
            { step: "1", title: "Install Agent", desc: "npm install @queuekit/agent — 2 lines of code" },
            { step: "2", title: "See Your Queues", desc: "Dashboard shows queue health in real-time" },
            { step: "3", title: "Fix Fast", desc: "Retry failed jobs, set alerts, track throughput" },
          ].map(({ step, title, desc }) => (
            <div key={step} className="p-6 rounded-xl bg-gray-900 border border-gray-800 text-left">
              <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-sm font-bold mb-4">
                {step}
              </div>
              <h3 className="font-semibold mb-2">{title}</h3>
              <p className="text-gray-400 text-sm">{desc}</p>
            </div>
          ))}
        </div>

        {/* Pricing */}
        <div className="grid grid-cols-3 gap-6">
          {[
            { name: "Free", price: "$0", features: ["1 app", "2 queues", "24h retention", "Basic dashboard"] },
            { name: "Indie", price: "$9/mo", features: ["5 apps", "Unlimited queues", "7d retention", "Alert rules"], highlight: true },
            { name: "Pro", price: "$19/mo", features: ["Unlimited apps", "Unlimited queues", "30d retention", "Priority support"] },
          ].map(({ name, price, features, highlight }) => (
            <div key={name} className={`p-6 rounded-xl border text-left ${highlight ? "border-emerald-500 bg-emerald-500/5" : "border-gray-800 bg-gray-900"}`}>
              <div className="font-semibold mb-1">{name}</div>
              <div className="text-3xl font-bold mb-4">{price}</div>
              <ul className="space-y-2">
                {features.map((f) => (
                  <li key={f} className="text-gray-400 text-sm flex items-center gap-2">
                    <span className="text-emerald-400">✓</span> {f}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
