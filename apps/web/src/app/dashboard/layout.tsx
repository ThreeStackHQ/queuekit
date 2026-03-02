import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import DashboardShell from "@/components/dashboard/DashboardShell"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()
  if (!session) {
    redirect("/auth/signin")
  }

  return (
    <DashboardShell userEmail={session.user?.email}>
      {children}
    </DashboardShell>
  )
}
