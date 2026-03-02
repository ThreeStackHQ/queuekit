import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export default async function DashboardPage() {
  const session = await auth();
  if (!session) {
    redirect("/auth/signin");
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="3" width="20" height="14" rx="2"/>
              <path d="M8 21h8M12 17v4"/>
            </svg>
          </div>
          <span className="text-xl font-bold">QueueKit</span>
        </div>

        <h1 className="text-2xl font-bold mb-2">Dashboard</h1>
        <p className="text-gray-400 mb-8">Welcome, {session.user?.name ?? session.user?.email}!</p>

        <div className="rounded-xl border border-dashed border-gray-700 p-12 text-center">
          <p className="text-gray-400 mb-4">No queues monitored yet.</p>
          <div className="bg-gray-900 rounded-lg p-4 text-left text-sm font-mono max-w-md mx-auto">
            <span className="text-gray-500"># Install the agent</span><br/>
            <span className="text-emerald-400">npm install @queuekit/agent</span>
          </div>
        </div>
      </div>
    </div>
  );
}
