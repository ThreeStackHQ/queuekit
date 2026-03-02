"use client"

import { useEffect, useState } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import * as Switch from "@radix-ui/react-switch"
import { Plus, X, Mail, Slack, Bell } from "lucide-react"
import { clsx } from "clsx"
import { useWorkspace } from "@/contexts/WorkspaceContext"

type Condition = "failure_rate" | "queue_depth" | "job_stuck"
type Channel = "email" | "slack"

interface AlertRule {
  id: string
  queueName: string
  condition: Condition
  threshold: number
  windowMinutes: number
  channel: Channel
  channelValue: string
  enabled: boolean
  lastFiredAt: string | null
  createdAt: string
}

interface AlertHistoryItem {
  id: string
  queueName: string
  condition: string
  triggeredAt: string
  status: "fired" | "resolved"
}

function conditionLabel(condition: Condition, threshold: number, window: number): string {
  switch (condition) {
    case "failure_rate": return `Failure rate > ${threshold}% in ${window}m`
    case "queue_depth": return `Queue depth > ${threshold} jobs`
    case "job_stuck": return `Job stuck for > ${threshold} min`
  }
}

function timeAgo(iso: string | null) {
  if (!iso) return "Never"
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

interface CreateForm {
  queueName: string
  condition: Condition
  threshold: number
  windowMinutes: number
  channel: Channel
  channelValue: string
}

export default function AlertsPage() {
  const { selectedAppId } = useWorkspace()
  const [rules, setRules] = useState<AlertRule[]>([])
  const [history, setHistory] = useState<AlertHistoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<CreateForm>({
    queueName: "",
    condition: "failure_rate",
    threshold: 10,
    windowMinutes: 15,
    channel: "email",
    channelValue: "",
  })

  async function loadData() {
    setLoading(true)
    try {
      const qs = selectedAppId ? `?appId=${selectedAppId}` : ""
      const res = await fetch(`/api/alert-rules${qs}`)
      if (res.ok) {
        const d = await res.json() as { rules: AlertRule[]; history: AlertHistoryItem[] }
        setRules(d.rules)
        setHistory(d.history)
      }
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadData() }, [selectedAppId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleToggle(id: string) {
    try {
      await fetch(`/api/alert-rules/${id}/toggle`, { method: "POST" })
      setRules((prev) =>
        prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
      )
    } catch {
      // ignore
    }
  }

  async function handleCreate() {
    setSaving(true)
    try {
      const res = await fetch("/api/alert-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, workspaceId: "default" }),
      })
      if (res.ok) {
        const rule = await res.json() as AlertRule
        setRules((prev) => [rule, ...prev])
        setCreateOpen(false)
        setForm({
          queueName: "",
          condition: "failure_rate",
          threshold: 10,
          windowMinutes: 15,
          channel: "email",
          channelValue: "",
        })
      }
    } catch {
      // ignore
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    try {
      await fetch(`/api/alert-rules/${id}`, { method: "DELETE" })
      setRules((prev) => prev.filter((r) => r.id !== id))
    } catch {
      // ignore
    }
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-slate-100">Alert Rules</h1>
        <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
          <Dialog.Trigger asChild>
            <button className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-600 transition-colors">
              <Plus size={16} /> Create Alert
            </button>
          </Dialog.Trigger>

          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 bg-black/60 z-40" />
            <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-slate-800 border border-slate-700 rounded-2xl z-50 shadow-2xl p-6 focus:outline-none">
              <div className="flex items-center justify-between mb-5">
                <Dialog.Title className="text-slate-100 font-semibold text-lg">Create Alert Rule</Dialog.Title>
                <Dialog.Close className="text-slate-400 hover:text-slate-100">
                  <X size={18} />
                </Dialog.Close>
              </div>

              <div className="space-y-4">
                {/* Queue name */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Queue Name</label>
                  <input
                    type="text"
                    placeholder="e.g. email-queue"
                    value={form.queueName}
                    onChange={(e) => setForm((f) => ({ ...f, queueName: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Condition */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Condition</label>
                  <select
                    value={form.condition}
                    onChange={(e) => setForm((f) => ({ ...f, condition: e.target.value as Condition }))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="failure_rate">Failure rate &gt; X%</option>
                    <option value="queue_depth">Queue depth &gt; N jobs</option>
                    <option value="job_stuck">Job stuck for &gt; X min</option>
                  </select>
                </div>

                {/* Threshold */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Threshold ({form.condition === "failure_rate" ? "%" : form.condition === "queue_depth" ? "jobs" : "min"})
                  </label>
                  <input
                    type="number"
                    value={form.threshold}
                    onChange={(e) => setForm((f) => ({ ...f, threshold: parseInt(e.target.value, 10) || 0 }))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Window */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Window (minutes)</label>
                  <select
                    value={form.windowMinutes}
                    onChange={(e) => setForm((f) => ({ ...f, windowMinutes: parseInt(e.target.value, 10) }))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {[5, 15, 30, 60].map((w) => (
                      <option key={w} value={w}>{w} minutes</option>
                    ))}
                  </select>
                </div>

                {/* Channel */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Channel</label>
                  <div className="flex gap-2 mb-2">
                    {(["email", "slack"] as Channel[]).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, channel: ch }))}
                        className={clsx(
                          "flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors flex-1 justify-center",
                          form.channel === ch
                            ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                            : "bg-slate-900 text-slate-400 border border-slate-600 hover:text-slate-100"
                        )}
                      >
                        {ch === "email" ? <Mail size={14} /> : <Slack size={14} />}
                        {ch.charAt(0).toUpperCase() + ch.slice(1)}
                      </button>
                    ))}
                  </div>
                  <input
                    type={form.channel === "email" ? "email" : "url"}
                    placeholder={form.channel === "email" ? "you@example.com" : "https://hooks.slack.com/..."}
                    value={form.channelValue}
                    onChange={(e) => setForm((f) => ({ ...f, channelValue: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <Dialog.Close asChild>
                  <button className="px-4 py-2 rounded-lg bg-slate-700 text-slate-300 text-sm hover:bg-slate-600 transition-colors">
                    Cancel
                  </button>
                </Dialog.Close>
                <button
                  onClick={() => void handleCreate()}
                  disabled={saving || !form.queueName || !form.channelValue}
                  className="px-4 py-2 rounded-lg bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-600 transition-colors disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Create Rule"}
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>

      {/* Rules Table */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden mb-8">
        {loading ? (
          <div className="py-12 text-center text-slate-400 animate-pulse">Loading...</div>
        ) : rules.length === 0 ? (
          <div className="py-12 text-center">
            <Bell size={28} className="text-slate-500 mx-auto mb-3" />
            <p className="text-slate-400 text-sm">No alert rules yet. Create one to get notified.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-slate-400 uppercase tracking-wide border-b border-slate-700">
                <th className="text-left px-5 py-3">Queue</th>
                <th className="text-left px-4 py-3">Condition</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Enabled</th>
                <th className="text-right px-4 py-3">Last Fired</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700">
              {rules.map((rule) => (
                <tr key={rule.id} className="hover:bg-slate-700/40">
                  <td className="px-5 py-3 text-slate-100 font-medium">{rule.queueName}</td>
                  <td className="px-4 py-3 text-slate-300 text-xs">
                    {conditionLabel(rule.condition, rule.threshold, rule.windowMinutes)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-center gap-1.5 text-slate-400">
                      {rule.channel === "email" ? <Mail size={14} /> : <Slack size={14} />}
                      <span className="text-xs capitalize">{rule.channel}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 flex justify-center">
                    <Switch.Root
                      checked={rule.enabled}
                      onCheckedChange={() => void handleToggle(rule.id)}
                      className={clsx(
                        "relative inline-flex h-5 w-9 rounded-full transition-colors focus:outline-none",
                        rule.enabled ? "bg-emerald-500" : "bg-slate-600"
                      )}
                    >
                      <Switch.Thumb className="block h-4 w-4 rounded-full bg-white shadow translate-x-0.5 transition-transform data-[state=checked]:translate-x-4.5" />
                    </Switch.Root>
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-400">
                    {timeAgo(rule.lastFiredAt)}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => void handleDelete(rule.id)}
                      className="text-slate-500 hover:text-red-400 transition-colors"
                    >
                      <X size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Alert History */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-700">
          <h2 className="text-sm font-semibold text-slate-100">Alert History</h2>
        </div>
        {history.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-sm">No alert history yet 🎉</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-slate-400 uppercase tracking-wide border-b border-slate-700">
                <th className="text-left px-5 py-3">Queue</th>
                <th className="text-left px-4 py-3">Condition</th>
                <th className="text-right px-4 py-3">Triggered</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700">
              {history.map((item) => (
                <tr key={item.id} className="hover:bg-slate-700/40">
                  <td className="px-5 py-3 text-slate-100">{item.queueName}</td>
                  <td className="px-4 py-3 text-slate-300 text-xs">{item.condition}</td>
                  <td className="px-4 py-3 text-right text-xs text-slate-400">
                    {timeAgo(item.triggeredAt)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={clsx(
                        "text-xs font-medium px-2 py-0.5 rounded-full",
                        item.status === "fired"
                          ? "bg-red-500/20 text-red-400"
                          : "bg-emerald-500/20 text-emerald-400"
                      )}
                    >
                      {item.status}
                    </span>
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
