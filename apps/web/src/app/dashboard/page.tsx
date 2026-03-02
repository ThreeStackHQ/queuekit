"use client"

import { useEffect, useState } from "react"
import { Activity, AlertTriangle, TrendingUp, Percent } from "lucide-react"
import { useWorkspace } from "@/contexts/WorkspaceContext"
import { clsx } from "clsx"

interface Stats {
  activeJobs: number
  failedJobs: number
  throughputPerMin: number
  failureRate: number
}

interface AlertItem {
  id: string
  queueName: string
  condition: string
  triggeredAt: string
  status: "fired" | "resolved"
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

function KPICard({
  title,
  value,
  icon: Icon,
  color,
}: {
  title: string
  value: string | number
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  icon: React.ComponentType<any>
  color: string
}) {
  return (
    <div className="bg-slate-800 rounded-xl p-5 border border-slate-700">
      <div className="flex items-center justify-between mb-3">
        <span className="text-slate-400 text-sm">{title}</span>
        <div className={clsx("w-8 h-8 rounded-lg flex items-center justify-center", color)}>
          <Icon size={16} className="text-white" />
        </div>
      </div>
      <div className="text-2xl font-bold text-slate-100">{value}</div>
    </div>
  )
}

export default function DashboardOverview() {
  const { apps, selectedAppId, setSelectedAppId } = useWorkspace()
  const [stats, setStats] = useState<Stats | null>(null)
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const [statsRes, alertsRes] = await Promise.all([
          fetch(`/api/stats${selectedAppId ? `?appId=${selectedAppId}` : ""}`),
          fetch("/api/alerts/recent"),
        ])
        if (statsRes.ok) setStats(await statsRes.json() as Stats)
        if (alertsRes.ok) setAlerts(await alertsRes.json() as AlertItem[])
      } catch {
        // ignore
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [selectedAppId])

  const failureRateColor =
    !stats
      ? "bg-slate-600"
      : stats.failureRate < 5
      ? "bg-emerald-500"
      : stats.failureRate < 20
      ? "bg-amber-500"
      : "bg-red-500"

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-slate-100">Overview</h1>

        {/* App selector */}
        {apps.length > 0 && (
          <select
            value={selectedAppId ?? ""}
            onChange={(e) => setSelectedAppId(e.target.value || null)}
            className="bg-slate-800 border border-slate-700 text-slate-100 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">All apps</option>
            {apps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* KPI Cards */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-slate-800 rounded-xl p-5 border border-slate-700 animate-pulse h-24" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <KPICard
            title="Active Jobs"
            value={stats?.activeJobs ?? 0}
            icon={Activity}
            color="bg-emerald-500"
          />
          <KPICard
            title="Failed Jobs"
            value={stats?.failedJobs ?? 0}
            icon={AlertTriangle}
            color="bg-red-500"
          />
          <KPICard
            title="Throughput"
            value={`${(stats?.throughputPerMin ?? 0).toFixed(1)}/min`}
            icon={TrendingUp}
            color="bg-emerald-500"
          />
          <KPICard
            title="Failure Rate"
            value={`${(stats?.failureRate ?? 0).toFixed(1)}%`}
            icon={Percent}
            color={failureRateColor}
          />
        </div>
      )}

      {/* Recent Alerts */}
      <div className="bg-slate-800 rounded-xl border border-slate-700">
        <div className="px-5 py-4 border-b border-slate-700">
          <h2 className="text-sm font-semibold text-slate-100">Recent Alerts</h2>
        </div>
        {alerts.length === 0 ? (
          <div className="px-5 py-8 text-center text-slate-400 text-sm">No recent alerts 🎉</div>
        ) : (
          <ul className="divide-y divide-slate-700">
            {alerts.map((alert) => (
              <li key={alert.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <p className="text-sm text-slate-100 font-medium">{alert.queueName}</p>
                  <p className="text-xs text-slate-400">{alert.condition}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400">{timeAgo(alert.triggeredAt)}</span>
                  <span
                    className={clsx(
                      "text-xs font-medium px-2 py-0.5 rounded-full",
                      alert.status === "fired"
                        ? "bg-red-500/20 text-red-400"
                        : "bg-emerald-500/20 text-emerald-400"
                    )}
                  >
                    {alert.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
