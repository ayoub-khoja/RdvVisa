import { getViewer } from "@/server/auth/session";
import { getCounters } from "@/server/modules/dashboard/service";

export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Non connecté" }, { status: 401 });
  return Response.json(getCounters(viewer), { headers: { "Cache-Control": "no-store" } });
}
