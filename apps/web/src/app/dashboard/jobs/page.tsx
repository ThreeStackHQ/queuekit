"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { useSearchParams } from "next/navigation"
import * as Dialog from "@radix-ui/react-dialog"
import { Search, X, RefreshCw, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react"
import { clsx } from "clsx"

interface Job {
  id: string
  jobIdBullmq: string
  queueName: string
  name: string
  status: "active" | "waiting" | "failed" | "completed" | "delayed"
  payload: Record<string, unknown> | null
  error: string | null
  stackTrace: string | null
  durationMs: number | null
  createdAt: string
}

interface JobsResponse {
  jobs: Job[]
  total: number
  page: number
  pages: number
}

const STATUS_TABS = ["all", "active", "waiting", "failed", "completed", "delayed"] as const
type StatusTab = (typeof STATUS_TABS)[number]

const statusColors: Record<string, string> = {
  active: "bg-emerald-500/20 text-emerald-400",
  waiting: "bg-blue-500/20 text-blue-400",
  failed: "bg-red-500/20 text-red-400",
  completed: "bg-slate-500/20 text-slate-400",
  delayed: "bg-amber-500/20 text-amber-400",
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

function formatDuration(ms: number | null) {
  if (ms == null) return "—"
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

function SyntaxJson({ value, depth = 0 }: { value: JsonValue; depth?: number }) {
  if (value === null) return <span className="text-slate-400">null</span>
  if (typeof value === "string") return <span className="text-green-400">&quot;{value}&quot;</span>
  if (typeof value === "number") return <span className="text-blue-400">{value}</span>
  if (typeof value === "boolean") return <span className="text-amber-400">{String(value)}</span>
  if (Array.isArray(value)) {
    return (
      <span>
        {"["}
        {value.map((v, i) => (
          <span key={i}>
            {i > 0 && ", "}
            <SyntaxJson value={v as JsonValue} depth={depth + 1} />
          </span>
        ))}
        {"]"}
      </span>
    )
  }
  return (
    <span>
      {"{"}<br />
      {Object.entries(value).map(([k, v]) => (
        <span key={k}>
          {"  ".repeat(depth + 1)}
          <span className="text-emerald-400">&quot;{k}&quot;</span>:{" "}
          <SyntaxJson value={v as JsonValue} depth={depth + 1} />{","}<br />
        </span>
      ))}
      {"  ".repeat(depth)}
      {"}"}
    </span>
  )
}

function JobDetailPanel({ job, onRetry }: { job: Job; onRetry: (id: string) => Promise<void> }) {
  const [retrying, setRetrying] = useState(false)
  const [retried, setRetried] = useState(false)

  async function handleRetry() {
    setRetrying(true)
    try {
      await onRetry(job.id)
      setRetried(true)
    } finally {
      setRetrying(false)
    }
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="flex items-center justify-between p-5 border-b border-slate-700">
        <div>
          <h2 className="text-slate-100 font-semibold">{job.name}</h2>
          <p className="text-xs text-slate-400 font-mono mt-0.5">{job.jobIdBullmq}</p>
        </div>
        <Dialog.Close className="text-slate-400 hover:text-slate-100">
          <X size={18} />
        </Dialog.Close>
      </div>

      <div className="p-5 space-y-5 flex-1">
        {/* Meta */}
        <div className="flex gap-3 flex-wrap">
          <span className={clsx("text-xs font-medium px-2 py-0.5 rounded-full", statusColors[job.status] ?? "")}>
            {job.status}
          </span>
          <span className="text-xs text-slate-400">{job.queueName}</span>
          <span className="text-xs text-slate-400">{formatDuration(job.durationMs)}</span>
          <span className="text-xs text-slate-400">{timeAgo(job.createdAt)}</span>
        </div>

        {/* Payload */}
        <div>
          <h3 className="text-xs font-semibold text-slate-400 uppercase mb-2">Payload</h3>
          <pre className="bg-slate-900 rounded-lg p-4 text-xs overflow-x-auto font-mono leading-relaxed">
            {job.payload ? (
              <SyntaxJson value={job.payload as JsonValue} />
            ) : (
              <span className="text-slate-500">No payload</span>
            )}
          </pre>
        </div>

        {/* Error */}
        {job.error && (
          <div>
            <h3 className="text-xs font-semibold text-red-400 uppercase mb-2">Error</h3>
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
              <p className="text-red-300 text-sm font-medium mb-2">{job.error}</p>
              {job.stackTrace && (
                <pre className="text-red-400/70 text-xs font-mono whitespace-pre-wrap leading-relaxed">
                  {job.stackTrace}
                </pre>
              )}
            </div>
          </div>
        )}

        {/* Retry */}
        {(job.status === "failed" || job.status === "completed") && (
          <button
            onClick={() => void handleRetry()}
            disabled={retrying || retried}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-600 transition-colors disabled:opacity-60"
          >
            <RotateCcw size={14} />
            {retried ? "Queued!" : retrying ? "Retrying..." : "Retry Job"}
          </button>
        )}
      </div>
    </div>
  )
}

export default function JobsPage() {
  const searchParams = useSearchParams()
  const initialQueue = searchParams.get("queue") ?? ""

  const [activeTab, setActiveTab] = useState<StatusTab>("all")
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [queueFilter, setQueueFilter] = useState(initialQueue)
  const [page, setPage] = useState(1)
  const [data, setData] = useState<JobsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Debounce search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => setDebouncedSearch(search), 300)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [search])

  const loadJobs = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (activeTab !== "all") qs.set("state", activeTab)
      if (queueFilter) qs.set("queue", queueFilter)
      if (debouncedSearch) qs.set("search", debouncedSearch)
      qs.set("page", String(page))
      const res = await fetch(`/api/jobs?${qs.toString()}`)
      if (res.ok) setData(await res.json() as JobsResponse)
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [activeTab, queueFilter, debouncedSearch, page])

  useEffect(() => { void loadJobs() }, [loadJobs])

  async function handleRetry(id: string) {
    await fetch(`/api/jobs/${id}/retry`, { method: "POST" })
  }

  async function handleBulkRetry() {
    await Promise.all([...selectedIds].map((id) => handleRetry(id)))
    setSelectedIds(new Set())
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const jobs = data?.jobs ?? []

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-xl font-bold text-slate-100">Job Browser</h1>
        <button
          onClick={() => void loadJobs()}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-700 text-slate-300 hover:bg-slate-600 text-sm transition-colors"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-4 bg-slate-800 rounded-lg p-1 w-fit">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => { setActiveTab(tab); setPage(1) }}
            className={clsx(
              "px-3 py-1.5 rounded-md text-sm font-medium capitalize transition-colors",
              activeTab === tab
                ? "bg-emerald-500 text-white"
                : "text-slate-400 hover:text-slate-100"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-4">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search jobs..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="w-full pl-9 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <input
          type="text"
          placeholder="Filter by queue..."
          value={queueFilter}
          onChange={(e) => { setQueueFilter(e.target.value); setPage(1) }}
          className="px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 w-44"
        />
      </div>

      {/* Bulk actions */}
      {selectedIds.size > 0 && (
        <div className="flex items-center gap-3 mb-4 px-4 py-2 bg-slate-800 rounded-lg border border-slate-700">
          <span className="text-sm text-slate-400">{selectedIds.size} selected</span>
          <button
            onClick={() => void handleBulkRetry()}
            className="px-3 py-1 rounded-md bg-emerald-500 text-white text-xs font-medium hover:bg-emerald-600"
          >
            Retry Selected
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            className="px-3 py-1 rounded-md bg-slate-700 text-slate-300 text-xs hover:bg-slate-600"
          >
            Clear
          </button>
        </div>
      )}

      {/* Table */}
      <Dialog.Root open={!!selectedJob} onOpenChange={(open) => !open && setSelectedJob(null)}>
        <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
          {loading ? (
            <div className="py-16 text-center text-slate-400 animate-pulse">Loading jobs...</div>
          ) : jobs.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-sm">No jobs found</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700 text-xs text-slate-400 uppercase tracking-wide">
                  <th className="px-4 py-3 w-10">
                    <input
                      type="checkbox"
                      className="accent-emerald-500"
                      checked={selectedIds.size === jobs.length && jobs.length > 0}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedIds(new Set(jobs.map((j) => j.id)))
                        else setSelectedIds(new Set())
                      }}
                    />
                  </th>
                  <th className="text-left px-4 py-3">Job ID</th>
                  <th className="text-left px-4 py-3">Queue</th>
                  <th className="text-left px-4 py-3">Name</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Duration</th>
                  <th className="text-right px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700">
                {jobs.map((job) => (
                  <Dialog.Trigger asChild key={job.id}>
                    <tr
                      onClick={() => setSelectedJob(job)}
                      className="hover:bg-slate-700/50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="accent-emerald-500"
                          checked={selectedIds.has(job.id)}
                          onChange={() => toggleSelect(job.id)}
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-400">
                        {job.jobIdBullmq.length > 12 ? `${job.jobIdBullmq.slice(0, 12)}…` : job.jobIdBullmq}
                      </td>
                      <td className="px-4 py-3 text-slate-300">{job.queueName}</td>
                      <td className="px-4 py-3 text-slate-100">{job.name}</td>
                      <td className="px-4 py-3">
                        <span className={clsx("text-xs font-medium px-2 py-0.5 rounded-full", statusColors[job.status] ?? "")}>
                          {job.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-400 text-xs">
                        {formatDuration(job.durationMs)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-400 text-xs">
                        {timeAgo(job.createdAt)}
                      </td>
                    </tr>
                  </Dialog.Trigger>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {data && data.pages > 1 && (
          <div className="flex items-center justify-between mt-4 text-sm text-slate-400">
            <span>
              {data.total} jobs · Page {data.page} of {data.pages}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                onClick={() => setPage((p) => Math.min(data.pages, p + 1))}
                disabled={page >= data.pages}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 transition-colors"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Job Detail Slide-Over */}
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 z-40" />
          <Dialog.Content className="fixed right-0 top-0 h-full w-full max-w-xl bg-slate-800 border-l border-slate-700 z-50 shadow-2xl focus:outline-none">
            {selectedJob && (
              <JobDetailPanel job={selectedJob} onRetry={handleRetry} />
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
