import { after } from "next/server";
import { z } from "zod";
import { missingSettings, optionalEnv } from "@/server/env";
import { isReceptionReady, isSignedByResend, takeEmail } from "@/server/modules/mail/reception";
import { runAlerts } from "@/server/modules/push/alerts";

export const maxDuration = 60;

const event = z.object({ type: z.string(), data: z.object({ email_id: z.string().min(1).max(100) }) });

/** Appelée par Resend à chaque email reçu. Une erreur lui fait réessayer plus tard : aucun email n'est perdu. */
export async function POST(request: Request) {
  if (missingSettings().length || !isReceptionReady()) return new Response("Non disponible", { status: 503 });
  const body = await request.text();
  if (!isSignedByResend(request.headers, body, optionalEnv("RESEND_WEBHOOK_SECRET")!)) return new Response("Accès refusé", { status: 401 });
  const type = z.object({ type: z.string() }).parse(JSON.parse(body)).type;
  if (type !== "email.received") return Response.json({ ok: true });
  await takeEmail(event.parse(JSON.parse(body)).data.email_id);
  after(runAlerts);
  return Response.json({ ok: true });
}
