import { Suspense } from "react";

import { getDashboardStats } from "@/actions/admin";
import {
  AdminDashboard,
  AdminDashboardSkeleton,
} from "@/components/admin/admin-dashboard";
import { AdminErrorState } from "@/components/admin/admin-error-state";

async function AdminDashboardContent() {
  try {
    const stats = await getDashboardStats();
    return <AdminDashboard stats={stats} />;
  } catch (error) {
    return (
      <AdminErrorState
        message={
          error instanceof Error
            ? error.message
            : "Something went wrong loading the dashboard."
        }
      />
    );
  }
}

export default function AdminPage() {
  return (
    <div className="min-h-screen pb-20 mx-4 pt-4">
      <header className="mb-4 space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Admin Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          shop2topup, links.et, users, orders and payments — all in one place.
        </p>
      </header>

      <Suspense fallback={<AdminDashboardSkeleton />}>
        <AdminDashboardContent />
      </Suspense>
    </div>
  );
}
