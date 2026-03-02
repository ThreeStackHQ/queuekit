"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts"
import { ArrowLeft, Pause } from "lucide-react"
import { clsx } from "clsx"

interface QueueDetail {
  queueName: string
  active: number
  waiting: number
  failed: number
  completed: number
  history: Array<{ time: string; jobsPerMin: number }>
  jobs: Array<{
    id: string
    jobIdBullmq: string
    name: string
    status: string
    durationMs: number | null
    createdAt: string
  }>
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
      <div className="text-slate-400 text-xs mb-1">{label}</div>
      <div className={clsx("text-2xl font-bold", color)}>{value.toLocaleString()}</div>
    </div>
  )
}

const statusColors: Record<string, string> = {
  active: "bg-emerald-500/20 text-emerald-400",
  waiting: "bg-blue-500/20 text-blue-400",
  failed: "bg-red-500/20 text-red-400",
  completed: "bg-slate-500/20 text-slate-400",
  delayed: "bg-amber-500/20 text-amber-400",
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins}m ago`
  return `${Math.floor(mins / 60)}h ago`
}

export default function QueueDetailPage() {
  const params = useParams()
  const queueName = decodeURIComponent(params.queueName as string)
  const [data, setData] = useState<QueueDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [pausing, setPausing] = useState(false)

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/queues/${encodeURIComponent(queueName)}`)
        if (res.ok) setData(await res.json() as QueueDetail)
      } catch {
        // ignore
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [queueName])

  async function handlePause() {
    setPausing(true)
    try {
      await fetch(`/api/queues/${encodeURIComponent(queueName)}/pause`, { method: "POST" })
    } finally {
      setPausing(false)
    }
  }

  if (loading) {
    return (
      <div className="p-6 max-w-6xl mx-auto">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-slate-800 rounded w-48" />
          <div className="grid grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-20 bg-slate-800 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="p-6 text-center text-slate-400">
        Queue not found.{" "}
        <Link href="/dashboard/queues" className="text-emerald-400 hover:underline">
          Back to queues
        </Link>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/queues"
            className="text-slate-400 hover:text-slate-100 transition-colors"
          >
            <ArrowLeft size={18} />
          </Link>
          <h1 className="text-xl font-bold text-slate-100">{data.queueName}</h1>
        </div>
        <button
          onClick={() => void handlePause()}
          disabled={pausing}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 text-slate-300 hover:bg-slate-600 transition-colors text-sm disabled:opacity-50"
        >
          <Pause size={14} />
          {pausing ? "Pausing..." : "Pause Queue"}
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <StatCard label="Active" value={data.active} color="text-emerald-400" />
        <StatCard label="Waiting" value={data.waiting} color="text-blue-400" />
        <StatCard label="Failed" value={data.failed} color="text-red-400" />
        <StatCard label="Completed" value={data.completed} color="text-slate-100" />
      </div>

      {/* Throughput Chart */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 p-5 mb-6">
        <h2 className="text-sm font-semibold text-slate-100 mb-4">Throughput — Last 24h</h2>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={data.history}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis
              dataKey="time"
              tickFormatter={formatTime}
              tick={{ fill: "#94a3b8", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: "#94a3b8", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{ backgroundColor: "#1e293b", border: "1px solid #334155", borderRadius: 8 }}
              labelStyle={{ color: "#94a3b8" }}
              itemStyle={{ color: "#10b981" }}
              labelFormatter={(v) => formatTime(String(v))}
            />
            <Line
              type="monotone"
              dataKey="jobsPerMin"
              stroke="#10b981"
              strokeWidth={2}
              dot={false}
              name="jobs/min"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Jobs Table */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">Recent Jobs</h2>
          <Link
            href={`/dashboard/jobs?queue=${encodeURIComponent(data.queueName)}`}
            className="text-xs text-emerald-400 hover:underline"
          >
            View all →
          </Link>
        </div>
        {data.jobs.length === 0 ? (
          <div className="px-5 py-6 text-center text-slate-400 text-sm">No jobs yet</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 text-xs text-slate-400 uppercase tracking-wide">
                <th className="text-left px-5 py-3">Job ID</th>
                <th className="text-left px-4 py-3">Name</th>
                <th className="px-4 py-3">Status</th>
                <th className="text-right px-4 py-3">Duration</th>
                <th className="text-right px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700">
              {data.jobs.map((job) => (
                <tr key={job.id} className="hover:bg-slate-700/50">
                  <td className="px-5 py-3 font-mono text-xs text-slate-400">
                    {job.jobIdBullmq}
                  </td>
                  <td className="px-4 py-3 text-slate-300">{job.name}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        statusColors[job.status] ?? "bg-slate-500/20 text-slate-400"
                      }`}
                    >
                      {job.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300 text-xs">
                    {job.durationMs != null ? `${job.durationMs}ms` : "—"}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-400 text-xs">
                    {timeAgo(job.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
