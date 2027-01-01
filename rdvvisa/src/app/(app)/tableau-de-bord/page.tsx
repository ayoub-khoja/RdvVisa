import { AdminDashboard } from "@/components/dashboard/admin-dashboard";
import { AgencyDashboard } from "@/components/dashboard/agency-dashboard";
import { pageTitle } from "@/i18n/server";
import { requireUser } from "@/server/auth/session";

export const generateMetadata = pageTitle("Tableau de bord");

export default async function DashboardPage() {
  const viewer = await requireUser();
  return viewer.role === "admin" ? <AdminDashboard viewer={viewer} /> : <AgencyDashboard viewer={viewer} />;
}
