"use server";

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { msg, type Message, type Params } from "@/i18n/translate";
import { protectedAction } from "@/server/action";
import { getDb } from "@/server/db";
import { mailboxes } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { dateField, emailField, idField, optionalText, requiredText, timeField } from "@/server/fields";
import { ingestEmail } from "./ingest";
import { addMailboxes, deleteMailbox } from "./mailboxes";
import { ignoreEmail, resolveEmail } from "./service";
import { removeMailConnection, saveMailConnection, syncMail, type SyncReport } from "./sync";

function describe(report: SyncReport | null): { message: Message; params?: Params } {
  if (!report) return { message: "Une lecture est déjà en cours. Réessayez dans une minute." };
  const { registered, review } = report;
  if (registered + review === 0) return { message: "Aucun nouvel email TLScontact." };
  return { message: "{registered} email(s) enregistré(s), {review} à vérifier.", params: { registered, review } };
}

export const connectMailAction = protectedAction(
  "admin",
  z.object({
    host: requiredText("Serveur"), port: z.coerce.number(msg("Port non valide.")).int().min(1).max(65535),
    username: emailField, password: requiredText("Mot de passe d'application"),
  }),
  async (_viewer, input) => {
    await saveMailConnection({ ...input, secure: input.port !== 143 });
    const { message, params } = describe(await syncMail());
    return { message: "Boîte connectée. {report}", params: { report: { text: message, params } } };
  },
);

export const syncMailAction = protectedAction("admin", z.object({}), async () => describe(await syncMail()));

export const disconnectMailAction = protectedAction("admin", z.object({}), async () => {
  await removeMailConnection();
  return { message: "Boîte centrale déconnectée. Son mot de passe est effacé." };
});

export const addMailboxesAction = protectedAction(
  "admin",
  z.object({ agencyId: idField, addresses: requiredText("Adresses", 20_000) }),
  async (_viewer, { agencyId, addresses }) => {
    const list = [...new Set(addresses.toLowerCase().split(/[\s,;]+/).filter(Boolean))];
    const invalid = list.find((address) => !emailField.safeParse(address).success);
    if (invalid) throw new UserError("« {address} » n'est pas une adresse email.", { address: invalid });
    const created = await addMailboxes(agencyId, list);
    const existing = list.length - created;
    return existing
      ? { message: "{created} boîte(s) ajoutée(s), {existing} déjà enregistrée(s).", params: { created, existing } }
      : { message: "{created} boîte(s) ajoutée(s).", params: { created } };
  },
);

export const deleteMailboxAction = protectedAction("admin", z.object({ id: idField }), async (_viewer, { id }) => {
  await deleteMailbox(id);
  return { message: "Boîte supprimée." };
});

/** Ajout à la main d'un email reçu, utile avant la connexion de la boîte centrale. */
export const pasteEmailAction = protectedAction(
  "user",
  z.object({ mailboxId: idField, subject: optionalText(500), body: requiredText("Texte de l'email", 50_000) }),
  async (viewer, { mailboxId, subject, body }) => {
    const box = await getDb().select().from(mailboxes).where(eq(mailboxes.id, mailboxId)).get();
    if (!box || (viewer.role === "agency" && box.agencyId !== viewer.agencyId)) throw new UserError("Boîte introuvable.");
    const outcome = await ingestEmail({
      messageId: `manuel-${randomUUID()}`, sender: box.address, recipients: [box.address],
      subject: subject || "Email ajouté à la main", body, receivedAt: new Date(),
    });
    return { message: outcome === "registered" ? "Rendez-vous reconnu et enregistré." : "Email ajouté à la liste « À vérifier »." };
  },
);

export const resolveEmailAction = protectedAction(
  "user",
  z.object({
    id: idField, "clientIds[]": z.array(idField, msg("Choisissez au moins un client.")).min(1),
    date: dateField, time: timeField, center: optionalText(100),
  }),
  async (viewer, { id, "clientIds[]": clientIds, ...slot }) => {
    await resolveEmail(viewer, id, clientIds, slot);
    return { message: "Rendez-vous enregistré." };
  },
);

export const ignoreEmailAction = protectedAction("user", z.object({ id: idField }), async (viewer, { id }) => {
  await ignoreEmail(viewer, id);
  return { message: "Email ignoré." };
});
