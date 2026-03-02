"use client"

import React, { createContext, useContext, useState, useEffect, type ReactNode } from "react"

interface App {
  id: string
  name: string
  slug: string
}

interface WorkspaceContextValue {
  apps: App[]
  selectedAppId: string | null
  setSelectedAppId: (id: string | null) => void
  isLoading: boolean
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
  apps: [],
  selectedAppId: null,
  setSelectedAppId: () => {},
  isLoading: true,
})

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [apps, setApps] = useState<App[]>([])
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function loadApps() {
      try {
        const res = await fetch("/api/apps")
        if (res.ok) {
          const data = await res.json() as App[]
          setApps(data)
          if (data.length > 0 && !selectedAppId) {
            setSelectedAppId(data[0]?.id ?? null)
          }
        }
      } catch {
        // ignore
      } finally {
        setIsLoading(false)
      }
    }
    void loadApps()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <WorkspaceContext.Provider value={{ apps, selectedAppId, setSelectedAppId, isLoading }}>
      {children}
    </WorkspaceContext.Provider>
  )
}

export function useWorkspace() {
  return useContext(WorkspaceContext)
}
