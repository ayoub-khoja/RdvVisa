"use server";

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { msg } from "@/i18n/translate";
import { protectedAction } from "@/server/action";
import { limitUses } from "@/server/auth/throttle";
import type { Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { mailboxes } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { dateField, emailField, idField, optionalText, requiredText, timeField } from "@/server/fields";
import { createClientAddress } from "./addresses";
import { addConnectedMailbox, connectMailbox, disconnectMailbox, readAllMailboxes, readMailbox } from "./direct";
import { ingestEmail } from "./ingest";
import { addMailboxes, deleteMailbox } from "./mailboxes";
import { checkReception } from "./reception";
import { ignoreEmail, resolveEmail } from "./service";

const HOUR_MS = 3_600_000;
const accessFields = { host: optionalText(200), port: z.coerce.number(msg("Port non valide.")).int().min(1).max(65535), password: requiredText("Mot de passe d'application") };

/** Chaque essai ouvre une vraie connexion : trop d'essais feraient bloquer RdvVisa par Google. */
const limitConnections = async (viewer: Viewer) => {
  if (viewer.role === "agency") await limitUses(`mailbox:${viewer.agencyId}`, { perAddress: 60, total: 60 }, HOUR_MS);
};

async function firstReading(id: number) {
  const report = await readMailbox(id);
  return { message: "Boîte connectée. {count} email(s) TLScontact trouvé(s).", params: { count: report ? report.registered + report.review + report.info : 0 } } as const;
}

/** L'agence ajoute et connecte sa boîte en une fois ; l'administrateur, lui, ajoute des listes pour n'importe quelle agence. */
export const addOwnMailboxAction = protectedAction("user", z.object({ ...accessFields, address: emailField }), async (viewer, { address, ...input }) => {
  if (viewer.role !== "agency") throw new UserError("Choisissez une agence.");
  await limitConnections(viewer);
  return firstReading(await addConnectedMailbox(viewer, address, input));
});

export const connectMailboxAction = protectedAction(
  "user",
  z.object({ ...accessFields, id: idField }),
  async (viewer, { id, ...input }) => {
    await limitConnections(viewer);
    await connectMailbox(viewer, id, input);
    return firstReading(id);
  },
);

export const readMailboxesAction = protectedAction("user", z.object({}), async (viewer) => {
  const { registered, review, info } = await readAllMailboxes(viewer);
  return registered + review + info
    ? { message: "{registered} email(s) enregistré(s), {review} à vérifier.", params: { registered: registered + info, review } }
    : { message: "Aucun nouvel email TLScontact." };
});

export const disconnectMailboxAction = protectedAction("user", z.object({ id: idField }), async (viewer, { id }) => {
  await disconnectMailbox(viewer, id);
  return { message: "Boîte déconnectée. Son mot de passe est effacé." };
});

export const createClientAddressAction = protectedAction("user", z.object({ clientId: idField }), async (viewer, { clientId }) => {
  const address = await createClientAddress(viewer, clientId);
  return { message: "Adresse créée : {address}", params: { address } };
});

export const checkReceptionAction = protectedAction("admin", z.object({}), async () => {
  await checkReception();
  return { message: "Tout est prêt : les emails des clients arrivent directement." };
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

export const deleteMailboxAction = protectedAction("user", z.object({ id: idField }), async (viewer, { id }) => {
  await deleteMailbox(viewer, id);
  return { message: "Boîte supprimée." };
});

/** Ajout à la main d'un email reçu, utile quand sa boîte n'est pas connectée. */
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
