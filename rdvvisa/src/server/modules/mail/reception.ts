import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { inArray, lt } from "drizzle-orm";
import { simpleParser } from "mailparser";
import { z } from "zod";
import { CLIENT_MAIL_DOMAIN } from "@/lib/constants";
import { getDb } from "@/server/db";
import { receivedEmails } from "@/server/db/schema";
import { missingReception, optionalEnv } from "@/server/env";
import { UserError } from "@/server/errors";
import { ingestEmail } from "./ingest";
import { withAccountLink } from "./parser";

/**
 * Emails des adresses clients, reçus par Resend.
 * Resend prévient le site à chaque email ; un passage régulier reprend ceux dont l'avis s'est perdu.
 */
const API = "https://api.resend.com";
const MAX_AGE_SECONDS = 300;
const CATCH_UP_DAYS = 3;
const CATCH_UP_MS = 25_000;
/** Plus long que la garde des emails chez Resend (30 jours) : un identifiant oublié ne peut pas revenir. */
const MEMORY_MS = 45 * 86_400_000;

export const isReceptionReady = () => missingReception().length === 0;

/** Signature Svix, utilisée par Resend : seul Resend peut déclencher une lecture. */
export function isSignedByResend(headers: Headers, body: string, secret: string) {
  const [id, timestamp, signatures] = ["svix-id", "svix-timestamp", "svix-signature"].map((name) => headers.get(name));
  if (!id || !timestamp || !signatures || !(Math.abs(Date.now() / 1000 - Number(timestamp)) <= MAX_AGE_SECONDS)) return false;
  const expected = createHmac("sha256", Buffer.from(secret.replace(/^whsec_/, ""), "base64")).update(`${id}.${timestamp}.${body}`).digest();
  return signatures.split(" ").some((entry) => {
    const [version, value = ""] = entry.split(",");
    const given = Buffer.from(value, "base64");
    return version === "v1" && given.length === expected.length && timingSafeEqual(given, expected);
  });
}

async function callResend(path: string) {
  const response = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${optionalEnv("RESEND_API_KEY")}` }, cache: "no-store", signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new ResendError(response.status);
  return response.json() as Promise<unknown>;
}

class ResendError extends Error {
  constructor(readonly status: number) { super(`Resend a répondu ${status}`); }
}

const addresses = z.array(z.string()).nullish().transform((list) => list ?? []);
const fullEmail = z.object({
  id: z.string(), from: z.string(), to: addresses, cc: addresses, received_for: addresses, subject: z.string().nullish(),
  text: z.string().nullish(), html: z.string().nullish(), message_id: z.string().nullish(), created_at: z.coerce.date(),
  authentication: z.object({ dmarc: z.string().nullish() }).nullish(),
});

/** « Nom <adresse> » ou l'adresse seule. */
const bare = (address: string) => (/<([^<>]+)>\s*$/.exec(address)?.[1] ?? address).trim().toLowerCase();

const known = async (ids: string[]) =>
  new Set(ids.length ? (await getDb().select({ id: receivedEmails.id }).from(receivedEmails).where(inArray(receivedEmails.id, ids)).all()).map((row) => row.id) : []);

/** Va chercher un email et l'enregistre. Peut être rappelée sans risque : un email déjà pris est laissé. */
export async function takeEmail(id: string) {
  if ((await known([id])).has(id)) return "duplicate";
  const mail = fullEmail.parse(await callResend(`/emails/receiving/${encodeURIComponent(id)}`));
  // Même conversion que pour une boîte lue directement : les liens restent visibles.
  const body = mail.text?.trim() || (mail.html ? (await simpleParser(Buffer.from(`Content-Type: text/html; charset=utf-8\r\n\r\n${mail.html}`))).text : "") || "";
  const outcome = await ingestEmail({
    messageId: mail.message_id || `resend-${mail.id}`, sender: bare(mail.from),
    recipients: [...mail.to, ...mail.cc, ...mail.received_for].map(bare),
    subject: mail.subject || "(sans objet)", body: withAccountLink(body, mail.html ?? ""), receivedAt: mail.created_at, forged: mail.authentication?.dmarc === "fail",
  });
  await getDb().insert(receivedEmails).values({ id, takenAt: new Date() }).onConflictDoNothing().run();
  return outcome;
}

const emailList = z.object({ has_more: z.boolean(), data: z.array(z.object({ id: z.string() })) });

/** Reprend les emails récents que Resend n'a pas réussi à signaler. */
export async function catchUp() {
  if (!isReceptionReady()) return;
  const stopAt = Date.now() + CATCH_UP_MS;
  const start = new Date(Date.now() - CATCH_UP_DAYS * 86_400_000).toISOString();
  let after = "";
  do {
    const page = emailList.parse(await callResend(`/emails/receiving?limit=100&start_date=${encodeURIComponent(start)}${after && `&after=${encodeURIComponent(after)}`}`));
    const ids = page.data.map((mail) => mail.id);
    const taken = await known(ids);
    for (const id of ids.filter((item) => !taken.has(item))) {
      if (Date.now() > stopAt) return;
      // Un email illisible ne doit pas bloquer les suivants ; il sera retenté au prochain passage.
      await takeEmail(id).catch((error: unknown) => console.error("[réception]", id, error instanceof Error ? error.message : error));
    }
    after = page.has_more ? ids.at(-1) ?? "" : "";
  } while (after && Date.now() < stopAt);
  await getDb().delete(receivedEmails).where(lt(receivedEmails.takenAt, new Date(Date.now() - MEMORY_MS))).run();
}

const domainList = z.object({ data: z.array(z.object({
  name: z.string(), status: z.string(), capabilities: z.object({ receiving: z.string().nullish() }).nullish(),
})) });

/** Contrôle demandé depuis les réglages : clé acceptée, domaine prêt à recevoir. */
export async function checkReception() {
  if (!isReceptionReady()) throw new UserError("Il manque des clés dans Vercel : {names}.", { names: missingReception().join(", ") });
  const list = await callResend("/domains").catch((error: unknown) => {
    if (error instanceof ResendError && (error.status === 401 || error.status === 403)) throw new UserError("Resend refuse la clé RESEND_API_KEY. Créez-la avec l'accès complet (Full access).");
    throw new UserError("Resend ne répond pas. Réessayez dans un instant.");
  });
  const domain = domainList.parse(list).data.find(({ name }) => name === CLIENT_MAIL_DOMAIN);
  if (!domain) throw new UserError("Le domaine {domain} n'est pas encore ajouté dans Resend.", { domain: CLIENT_MAIL_DOMAIN });
  if (domain.capabilities?.receiving === "disabled") throw new UserError("La réception n'est pas activée pour {domain} dans Resend.", { domain: CLIENT_MAIL_DOMAIN });
  if (domain.status !== "verified") throw new UserError("Resend attend encore les lignes DNS de {domain}.", { domain: CLIENT_MAIL_DOMAIN });
}
