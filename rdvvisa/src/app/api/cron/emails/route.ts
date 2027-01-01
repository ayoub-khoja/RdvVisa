import { missingSettings, requiredEnv, isOnline } from "@/server/env";
import { syncMailIfDue } from "@/server/modules/mail/sync";
import { sameSecret } from "@/server/secrets";

export const maxDuration = 60;

/** Appelée par la tâche programmée de Vercel, qui envoie CRON_SECRET dans cet en-tête. */
export async function GET(request: Request) {
  if (!isOnline() || missingSettings().length) return new Response("Non disponible", { status: 404 });
  if (!sameSecret(request.headers.get("authorization") ?? "", `Bearer ${requiredEnv("CRON_SECRET")}`)) {
    return new Response("Accès refusé", { status: 401 });
  }
  await syncMailIfDue();
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
