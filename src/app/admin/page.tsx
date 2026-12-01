import { getAdminDashboardData } from "@/lib/data";
import AdminDashboard from "./AdminDashboard";
import { createDashboardSnapshot } from "./dashboard-utils";

export default async function AdminHomePage() {
  const data = await getAdminDashboardData();
  const snapshot = createDashboardSnapshot(data, new Date().toISOString());

  return <AdminDashboard snapshot={snapshot} />;
}
