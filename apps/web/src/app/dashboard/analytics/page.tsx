"use client"

import { useEffect, useState } from "react"
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts"
import { clsx } from "clsx"
import { useWorkspace } from "@/contexts/WorkspaceContext"

type Range = "1h" | "6h" | "24h" | "7d"

interface AnalyticsData {
  throughputSeries: Array<{ time: string; jobsPerMin: number }>
  failureSeries: Array<{ time: string; rate: number }>
  p95Series: Array<{ queue: string; p95Ms: number }>
  slowestQueues: Array<{ name: string; avgMs: number; p95Ms: number; failedCount: number }>
}

const RANGES: Range[] = ["1h", "6h", "24h", "7d"]

function formatTime(iso: string) {
  const d = new Date(iso)
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

const tooltipStyle = {
  contentStyle: {
    backgroundColor: "#1e293b",
    border: "1px solid #334155",
    borderRadius: 8,
    fontSize: 12,
  },
  labelStyle: { color: "#94a3b8" },
}

export default function AnalyticsPage() {
  const { selectedAppId } = useWorkspace()
  const [range, setRange] = useState<Range>("24h")
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const qs = new URLSearchParams({ range })
        if (selectedAppId) qs.set("appId", selectedAppId)
        const res = await fetch(`/api/analytics?${qs.toString()}`)
        if (res.ok) setData(await res.json() as AnalyticsData)
      } catch {
        // ignore
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [range, selectedAppId])

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-slate-100">Analytics</h1>
        {/* Range tabs */}
        <div className="flex gap-1 bg-slate-800 rounded-lg p-1">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={clsx(
                "px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                range === r
                  ? "bg-emerald-500 text-white"
                  : "text-slate-400 hover:text-slate-100"
              )}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-6">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-56 bg-slate-800 rounded-xl border border-slate-700 animate-pulse" />
          ))}
        </div>
      ) : !data ? (
        <div className="text-slate-400 text-center py-16">No analytics data available</div>
      ) : (
        <div className="space-y-6">
          {/* Throughput Chart */}
          <div className="bg-slate-800 rounded-xl border border-slate-700 p-5">
            <h2 className="text-sm font-semibold text-slate-100 mb-4">Jobs / Minute</h2>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={data.throughputSeries}>
                <defs>
                  <linearGradient id="emeraldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis
                  dataKey="time"
                  tickFormatter={formatTime}
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipStyle} itemStyle={{ color: "#10b981" }} labelFormatter={(v) => formatTime(String(v))} />
                <Area
                  type="monotone"
                  dataKey="jobsPerMin"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#emeraldGrad)"
                  name="jobs/min"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Failure Rate Chart */}
          <div className="bg-slate-800 rounded-xl border border-slate-700 p-5">
            <h2 className="text-sm font-semibold text-slate-100 mb-4">Failure Rate (%)</h2>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={data.failureSeries}>
                <defs>
                  <linearGradient id="redGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis
                  dataKey="time"
                  tickFormatter={formatTime}
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipStyle} itemStyle={{ color: "#ef4444" }} labelFormatter={(v) => formatTime(String(v))} />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke="#ef4444"
                  strokeWidth={2}
                  fill="url(#redGrad)"
                  name="failure %"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* P95 Processing Time */}
          <div className="bg-slate-800 rounded-xl border border-slate-700 p-5">
            <h2 className="text-sm font-semibold text-slate-100 mb-4">P95 Processing Time per Queue (ms)</h2>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={data.p95Series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="queue" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipStyle} itemStyle={{ color: "#10b981" }} />
                <Bar dataKey="p95Ms" fill="#10b981" radius={[4, 4, 0, 0]} name="P95 (ms)" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Slowest Queues Table */}
          <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-700">
              <h2 className="text-sm font-semibold text-slate-100">Top 5 Slowest Queues</h2>
            </div>
            {data.slowestQueues.length === 0 ? (
              <div className="px-5 py-6 text-center text-slate-400 text-sm">No data</div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-slate-400 uppercase tracking-wide border-b border-slate-700">
                    <th className="text-left px-5 py-3">Queue Name</th>
                    <th className="text-right px-4 py-3">Avg Duration</th>
                    <th className="text-right px-4 py-3">P95 Duration</th>
                    <th className="text-right px-4 py-3">Failed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700">
                  {data.slowestQueues.map((q) => (
                    <tr key={q.name} className="hover:bg-slate-700/40">
                      <td className="px-5 py-3 text-slate-100 font-medium">{q.name}</td>
                      <td className="px-4 py-3 text-right text-slate-300">{q.avgMs.toLocaleString()}ms</td>
                      <td className="px-4 py-3 text-right text-slate-300">{q.p95Ms.toLocaleString()}ms</td>
                      <td className="px-4 py-3 text-right">
                        <span className={clsx("text-xs font-medium px-2 py-0.5 rounded-full", q.failedCount > 0 ? "bg-red-500/20 text-red-400" : "bg-slate-500/20 text-slate-400")}>
                          {q.failedCount}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
