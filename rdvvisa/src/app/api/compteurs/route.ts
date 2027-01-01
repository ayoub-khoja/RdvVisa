import { after } from "next/server";
import { getI18n } from "@/i18n/server";
import { getViewer } from "@/server/auth/session";
import { isOnline } from "@/server/env";
import { pendingAlarms } from "@/server/modules/push/alerts";
import { getCounters } from "@/server/modules/dashboard/service";
import { runBackgroundTasks } from "@/server/background";

export const maxDuration = 60;

/** Interrogée chaque minute par les pages ouvertes. En ligne, elle fait aussi avancer la lecture des emails et les notifications. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Non connecté" }, { status: 401 });
  if (isOnline()) after(runBackgroundTasks);
  const [counters, alarms] = await Promise.all([getCounters(viewer), pendingAlarms(viewer, await getI18n())]);
  return Response.json({ counters, alarms }, { headers: { "Cache-Control": "no-store" } });
}
