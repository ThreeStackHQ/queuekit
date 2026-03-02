"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import {
  Activity,
  LayoutDashboard,
  List,
  Briefcase,
  BarChart2,
  Bell,
  Settings,
  Menu,
  X,
  LogOut,
} from "lucide-react"
import { signOut } from "next-auth/react"
import { WorkspaceProvider } from "@/contexts/WorkspaceContext"
import { clsx } from "clsx"

const navItems = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Queues", href: "/dashboard/queues", icon: List },
  { label: "Job Browser", href: "/dashboard/jobs", icon: Briefcase },
  { label: "Analytics", href: "/dashboard/analytics", icon: BarChart2 },
  { label: "Alerts", href: "/dashboard/alerts", icon: Bell },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
]

function SidebarNav({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname()

  return (
    <nav className="flex flex-col gap-1 px-3">
      {navItems.map(({ label, href, icon: Icon }) => {
        const isActive =
          href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href)
        return (
          <Link
            key={href}
            href={href}
            onClick={onClose}
            className={clsx(
              "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
              isActive
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
            )}
          >
            <Icon size={16} />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}

function Sidebar({ userEmail }: { userEmail?: string | null }) {
  return (
    <aside className="w-60 flex-shrink-0 h-screen flex flex-col" style={{ backgroundColor: "#0f172a" }}>
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-6 py-5 border-b border-slate-800">
        <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center flex-shrink-0">
          <Activity size={16} className="text-white" />
        </div>
        <span className="text-white font-bold text-lg">QueueKit</span>
      </div>

      {/* Nav */}
      <div className="flex-1 overflow-y-auto py-4">
        <SidebarNav />
      </div>

      {/* User */}
      <div className="px-4 py-4 border-t border-slate-800">
        {userEmail && (
          <p className="text-xs text-slate-500 truncate px-2 mb-2">{userEmail}</p>
        )}
        <button
          onClick={() => signOut({ callbackUrl: "/auth/signin" })}
          className="flex items-center gap-2 px-3 py-2 w-full rounded-lg text-sm text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
        >
          <LogOut size={14} />
          Sign out
        </button>
      </div>
    </aside>
  )
}

export default function DashboardShell({
  children,
  userEmail,
}: {
  children: React.ReactNode
  userEmail?: string | null
}) {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <WorkspaceProvider>
      <div className="flex h-screen bg-slate-900 overflow-hidden">
        {/* Desktop sidebar */}
        <div className="hidden lg:flex">
          <Sidebar userEmail={userEmail} />
        </div>

        {/* Mobile slide-over */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="absolute inset-0 bg-black/60"
              onClick={() => setMobileOpen(false)}
            />
            <div className="absolute left-0 top-0 h-full" style={{ backgroundColor: "#0f172a" }}>
              <div className="flex items-center justify-between px-4 py-4 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Activity size={18} className="text-emerald-400" />
                  <span className="text-white font-bold">QueueKit</span>
                </div>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="py-4 w-56">
                <SidebarNav onClose={() => setMobileOpen(false)} />
              </div>
            </div>
          </div>
        )}

        {/* Main content */}
        <div className="flex-1 flex flex-col min-h-0">
          {/* Mobile header */}
          <header className="lg:hidden flex items-center gap-3 px-4 py-3 border-b border-slate-800 bg-slate-900">
            <button
              onClick={() => setMobileOpen(true)}
              className="text-slate-400 hover:text-white"
            >
              <Menu size={20} />
            </button>
            <div className="flex items-center gap-2">
              <Activity size={16} className="text-emerald-400" />
              <span className="text-white font-semibold">QueueKit</span>
            </div>
          </header>

          {/* Page content */}
          <main className="flex-1 overflow-y-auto" style={{ backgroundColor: "#1e293b" }}>
            {children}
          </main>
        </div>
      </div>
    </WorkspaceProvider>
  )
}
