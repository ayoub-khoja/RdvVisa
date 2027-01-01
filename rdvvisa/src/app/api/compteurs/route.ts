import { after } from "next/server";
import { getViewer } from "@/server/auth/session";
import { isOnline } from "@/server/env";
import { getCounters } from "@/server/modules/dashboard/service";
import { syncMailIfDue } from "@/server/modules/mail/sync";

export const maxDuration = 60;

/** Interrogée chaque minute par les pages ouvertes. En ligne, elle fait aussi avancer la lecture des emails. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Non connecté" }, { status: 401 });
  if (isOnline()) after(syncMailIfDue);
  return Response.json(await getCounters(viewer), { headers: { "Cache-Control": "no-store" } });
}
