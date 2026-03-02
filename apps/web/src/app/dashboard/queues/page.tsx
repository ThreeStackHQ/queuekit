"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useWorkspace } from "@/contexts/WorkspaceContext"
import { clsx } from "clsx"
import { Pause, Play, Terminal } from "lucide-react"

interface Queue {
  queueName: string
  active: number
  waiting: number
  failed: number
  completed: number
  throughputPerMin: number
  status: "healthy" | "degraded" | "critical"
}

const statusColors: Record<string, string> = {
  healthy: "bg-emerald-500/20 text-emerald-400",
  degraded: "bg-amber-500/20 text-amber-400",
  critical: "bg-red-500/20 text-red-400",
}

function Badge({ children, color }: { children: React.ReactNode; color: string }) {
  return (
    <span className={clsx("text-xs font-medium px-2 py-0.5 rounded-full", color)}>
      {children}
    </span>
  )
}

export default function QueuesPage() {
  const { selectedAppId } = useWorkspace()
  const [queues, setQueues] = useState<Queue[]>([])
  const [loading, setLoading] = useState(true)
  const [pausing, setPausing] = useState<string | null>(null)

  async function loadQueues() {
    setLoading(true)
    try {
      const res = await fetch(`/api/queues${selectedAppId ? `?appId=${selectedAppId}` : ""}`)
      if (res.ok) setQueues(await res.json() as Queue[])
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadQueues() }, [selectedAppId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function handlePause(name: string) {
    setPausing(name)
    try {
      await fetch(`/api/queues/${encodeURIComponent(name)}/pause`, { method: "POST" })
    } finally {
      setPausing(null)
    }
  }

  if (loading) {
    return (
      <div className="p-6 max-w-6xl mx-auto">
        <h1 className="text-xl font-bold text-slate-100 mb-6">Queues</h1>
        <div className="bg-slate-800 rounded-xl border border-slate-700 animate-pulse h-48" />
      </div>
    )
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-xl font-bold text-slate-100 mb-6">Queues</h1>

      {queues.length === 0 ? (
        <div className="bg-slate-800 rounded-xl border border-dashed border-slate-600 p-12 text-center">
          <Terminal size={32} className="text-slate-500 mx-auto mb-4" />
          <p className="text-slate-300 font-medium mb-2">No queues yet</p>
          <p className="text-slate-400 text-sm mb-6">Install the agent to start monitoring your queues</p>
          <div className="bg-slate-900 rounded-lg p-4 text-left text-sm font-mono max-w-md mx-auto">
            <div className="text-slate-500 mb-2"># 1. Install the agent</div>
            <div className="text-emerald-400 mb-3">npm install @queuekit/agent</div>
            <div className="text-slate-500 mb-2"># 2. Connect your queues</div>
            <div className="text-slate-300">
              {`import { QueueKitAgent } from '@queuekit/agent'`}<br />
              {`const agent = new QueueKitAgent({ apiKey: 'qk_...' })`}<br />
              {`agent.monitor(myQueue)`}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 text-xs text-slate-400 uppercase tracking-wide">
                <th className="text-left px-5 py-3">Queue Name</th>
                <th className="text-right px-4 py-3">Active</th>
                <th className="text-right px-4 py-3">Waiting</th>
                <th className="text-right px-4 py-3">Failed</th>
                <th className="text-right px-4 py-3">Throughput</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700">
              {queues.map((q) => (
                <tr
                  key={q.queueName}
                  className="hover:bg-slate-700/50 transition-colors cursor-pointer"
                >
                  <td className="px-5 py-3">
                    <Link
                      href={`/dashboard/queues/${encodeURIComponent(q.queueName)}`}
                      className="text-slate-100 font-medium hover:text-emerald-400 transition-colors"
                    >
                      {q.queueName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Badge color="bg-emerald-500/20 text-emerald-400">{q.active}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Badge color="bg-blue-500/20 text-blue-400">{q.waiting}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Badge color="bg-red-500/20 text-red-400">{q.failed}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300">
                    {q.throughputPerMin.toFixed(1)}/min
                  </td>
                  <td className="px-4 py-3">
                    <Badge color={statusColors[q.status] ?? "bg-slate-500/20 text-slate-400"}>
                      {q.status.charAt(0).toUpperCase() + q.status.slice(1)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={(e) => { e.stopPropagation(); void handlePause(q.queueName) }}
                      disabled={pausing === q.queueName}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-slate-700 text-slate-300 hover:bg-slate-600 transition-colors disabled:opacity-50"
                    >
                      {pausing === q.queueName ? (
                        <span className="animate-pulse">...</span>
                      ) : (
                        <>
                          <Pause size={12} /> Pause
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
