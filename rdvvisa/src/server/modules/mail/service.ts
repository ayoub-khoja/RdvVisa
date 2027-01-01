import "server-only";
import { and, asc, count, desc, eq, gt } from "drizzle-orm";
import { PAGE_SIZE, type EmailStatus } from "@/lib/constants";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb, type DbOrTx } from "@/server/db";
import { agencies, appointments, clients, emails, mailboxes } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { registerAppointment, URGENT_MS, type Slot } from "@/server/modules/appointments/service";
import { getOwnedClient } from "@/server/modules/clients/service";
import { candidateClients } from "./ingest";
import { matchClients } from "./matcher";
import { parseEmail } from "./parser";
import { toIsoDate } from "@/lib/dates";

// L'agence d'un email est celle de sa boîte. Sans boîte connue, seul l'administrateur le voit.
const ownedEmail = (db: DbOrTx, viewer: Viewer, id: number) =>
  db.select({ email: emails, mailbox: mailboxes.address, agencyId: mailboxes.agencyId, agency: agencies.name })
    .from(emails)
    .leftJoin(mailboxes, eq(mailboxes.id, emails.mailboxId))
    .leftJoin(agencies, eq(agencies.id, mailboxes.agencyId))
    .where(and(eq(emails.id, id), scopeTo(viewer, mailboxes.agencyId))).get();

export async function listEmails(viewer: Viewer, { status, page = 1 }: { status?: EmailStatus; page?: number }) {
  const db = getDb();
  const where = and(scopeTo(viewer, mailboxes.agencyId), status ? eq(emails.status, status) : undefined);
  const rows = await db.select({
    id: emails.id, subject: emails.subject, sender: emails.sender, receivedAt: emails.receivedAt, status: emails.status,
    reason: emails.reason, foundDate: emails.foundDate, foundTime: emails.foundTime, mailbox: mailboxes.address, agency: agencies.name,
  }).from(emails)
    .leftJoin(mailboxes, eq(mailboxes.id, emails.mailboxId))
    .leftJoin(agencies, eq(agencies.id, mailboxes.agencyId))
    .where(where).orderBy(desc(emails.receivedAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE).all();
  const total = (await db.select({ value: count() }).from(emails)
    .leftJoin(mailboxes, eq(mailboxes.id, emails.mailboxId)).where(where).get())?.value ?? 0;
  return { rows, total };
}

/** Emails récents à vérifier : chacun cache peut-être un rendez-vous à payer. */
export function urgentEmails(viewer: Viewer, limit: number) {
  return getDb().select({ id: emails.id, subject: emails.subject, receivedAt: emails.receivedAt, reason: emails.reason, mailbox: mailboxes.address, agency: agencies.name })
    .from(emails)
    .leftJoin(mailboxes, eq(mailboxes.id, emails.mailboxId))
    .leftJoin(agencies, eq(agencies.id, mailboxes.agencyId))
    .where(and(eq(emails.status, "review"), gt(emails.receivedAt, new Date(Date.now() - URGENT_MS)), scopeTo(viewer, mailboxes.agencyId)))
    .orderBy(asc(emails.receivedAt)).limit(limit).all();
}

/** Email complet, avec les clients probables recalculés sur les données actuelles. */
export async function getEmail(viewer: Viewer, id: number) {
  const db = getDb();
  const row = await ownedEmail(db, viewer, id);
  if (!row) return null;
  const { email } = row;
  const linked = await db.select({ id: clients.id, fullName: clients.fullName, date: appointments.date, time: appointments.time })
    .from(appointments).innerJoin(clients, eq(clients.id, appointments.clientId)).where(eq(appointments.emailId, id)).all();
  const parsed = parseEmail(email.subject, email.body, toIsoDate(email.receivedAt));
  const suggestions = email.status === "review"
    ? matchClients(`${email.subject}\n${email.body}`, parsed.reference, email.mailboxId, await candidateClients(db, row.agencyId ?? undefined)).clients
    : [];
  return { ...row, linked, center: parsed.center, suggestedIds: suggestions.map((client) => client.id) };
}

export async function resolveEmail(viewer: Viewer, id: number, clientIds: number[], slot: Slot) {
  await getDb().transaction(async (tx) => {
    const row = await ownedEmail(tx, viewer, id);
    if (!row) throw new UserError("Email introuvable.");
    if (row.email.status === "processed") throw new UserError("Cet email est déjà traité.");
    for (const clientId of new Set(clientIds)) {
      const client = await getOwnedClient(tx, viewer, clientId);
      if (row.agencyId && client.agencyId !== row.agencyId) throw new UserError("Ce client appartient à une autre agence.");
      if (client.status === "closed") throw new UserError("Le dossier de {name} est fermé.", { name: client.fullName });
      await registerAppointment(tx, client, slot, { emailId: id, payFrom: row.email.receivedAt });
    }
    await tx.update(emails).set({ status: "processed", foundDate: slot.date, foundTime: slot.time || null }).where(eq(emails.id, id)).run();
  });
}

export async function ignoreEmail(viewer: Viewer, id: number) {
  const row = await ownedEmail(getDb(), viewer, id);
  if (!row || row.email.status !== "review") throw new UserError("Cet email n'est plus à vérifier.");
  await getDb().update(emails).set({ status: "ignored" }).where(eq(emails.id, id)).run();
}
