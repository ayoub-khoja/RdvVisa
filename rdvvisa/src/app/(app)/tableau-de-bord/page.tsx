import type { Metadata } from "next";
import { AdminDashboard } from "@/components/dashboard/admin-dashboard";
import { AgencyDashboard } from "@/components/dashboard/agency-dashboard";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function DashboardPage() {
  const viewer = await requireUser();
  return viewer.role === "admin" ? <AdminDashboard viewer={viewer} /> : <AgencyDashboard viewer={viewer} />;
}
