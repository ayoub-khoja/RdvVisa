import "server-only";
import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { PAGE_SIZE, type EmailStatus } from "@/lib/constants";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb, type DbOrTx } from "@/server/db";
import { agencies, appointments, clientAddresses, clients, emails, mailboxes } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { registerAppointment, URGENT_MS, type Slot } from "@/server/modules/appointments/service";
import { getOwnedClient } from "@/server/modules/clients/service";
import { candidateClients, findClients } from "./ingest";
import { findAccountLink, findCode, findSite, isAccountEmail, parseEmail } from "./parser";
import { toIsoDate } from "@/lib/dates";

/** Un nouveau lien ou code reste affiché sur les pages ouvertes pendant ce temps. */
const FRESH_MS = 2 * 3_600_000;

/** L'agence d'un email est celle de sa boîte. L'administrateur ne lit que ceux qui n'ont aucune agence cliente. */
const visibleTo = (viewer: Viewer) => (viewer.role === "admin" ? or(isNull(mailboxes.agencyId), eq(agencies.isInternal, true)) : scopeTo(viewer, mailboxes.agencyId));

const ownedEmail = (db: DbOrTx, viewer: Viewer, id: number) =>
  db.select({ email: emails, mailbox: mailboxes.address, agencyId: mailboxes.agencyId, agency: agencies.name, ownerId: clientAddresses.clientId, owner: clients.fullName })
    .from(emails)
    .leftJoin(mailboxes, eq(mailboxes.id, emails.mailboxId))
    .leftJoin(agencies, eq(agencies.id, mailboxes.agencyId))
    .leftJoin(clientAddresses, eq(clientAddresses.mailboxId, emails.mailboxId))
    .leftJoin(clients, eq(clients.id, clientAddresses.clientId))
    .where(and(eq(emails.id, id), visibleTo(viewer))).get();

export async function listEmails(viewer: Viewer, { status, page = 1 }: { status?: EmailStatus; page?: number }) {
  const db = getDb();
  const where = and(visibleTo(viewer), status ? eq(emails.status, status) : undefined);
  const rows = await db.select({
    id: emails.id, subject: emails.subject, sender: emails.sender, receivedAt: emails.receivedAt, status: emails.status,
    reason: emails.reason, foundDate: emails.foundDate, foundTime: emails.foundTime, mailbox: mailboxes.address, agency: agencies.name,
  }).from(emails)
    .leftJoin(mailboxes, eq(mailboxes.id, emails.mailboxId))
    .leftJoin(agencies, eq(agencies.id, mailboxes.agencyId))
    .where(where).orderBy(desc(emails.receivedAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE).all();
  const total = (await db.select({ value: count() }).from(emails)
    .leftJoin(mailboxes, eq(mailboxes.id, emails.mailboxId)).leftJoin(agencies, eq(agencies.id, mailboxes.agencyId)).where(where).get())?.value ?? 0;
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

/** Un email gardé « À vérifier » que RdvVisa reconnaît maintenant comme un email de compte ne doit plus sonner. */
export async function settleAccountEmails() {
  const db = getDb();
  const rows = await db.select({ id: emails.id, subject: emails.subject, body: emails.body }).from(emails)
    .where(and(eq(emails.status, "review"), eq(emails.reason, "no_date"), isNotNull(emails.mailboxId))).all();
  const ids = rows.filter((row) => isAccountEmail(row.subject, row.body)).map((row) => row.id);
  if (ids.length) await db.update(emails).set({ status: "info", reason: null }).where(and(inArray(emails.id, ids), eq(emails.status, "review"))).run();
}

/** Liens d'activation et codes qui viennent d'arriver, pour les pages ouvertes de l'agence. */
export async function freshAccountEmails(viewer: Viewer) {
  if (viewer.role === "admin") return [];
  const rows = await getDb().select({ id: emails.id, subject: emails.subject, sender: emails.sender, body: emails.body, client: clients.fullName, address: mailboxes.address }).from(emails)
    .innerJoin(mailboxes, eq(mailboxes.id, emails.mailboxId))
    .leftJoin(clientAddresses, eq(clientAddresses.mailboxId, emails.mailboxId))
    .leftJoin(clients, eq(clients.id, clientAddresses.clientId))
    .where(and(eq(emails.status, "info"), gt(emails.receivedAt, new Date(Date.now() - FRESH_MS)), eq(mailboxes.agencyId, viewer.agencyId)))
    .orderBy(desc(emails.id)).limit(5).all();
  return rows.map(({ body, sender, client, address, ...row }) => ({ ...row, site: findSite(sender, row.subject, body), client: client ?? address, code: findCode(row.subject, body), link: findAccountLink(body), account: isAccountEmail(row.subject, body) }))
    .filter((row) => row.account || row.code || row.link || row.site === "france_visas");
}

export type AccountEmail = Awaited<ReturnType<typeof freshAccountEmails>>[number];

/** Emails d'un client : son adresse, sa boîte s'il est seul à l'utiliser, et ceux qui ont donné ses rendez-vous. */
export async function clientEmails(viewer: Viewer, clientId: number, limit: number) {
  const db = getDb();
  const client = await getOwnedClient(db, viewer, clientId);
  const [own, sharing, sources] = await Promise.all([
    db.select({ id: clientAddresses.mailboxId }).from(clientAddresses).where(eq(clientAddresses.clientId, clientId)).get(),
    client.mailboxId ? db.select({ value: count() }).from(clients).where(eq(clients.mailboxId, client.mailboxId)).get() : undefined,
    db.select({ id: appointments.emailId }).from(appointments).where(eq(appointments.clientId, clientId)).all(),
  ]);
  const boxes = [own?.id, sharing?.value === 1 ? client.mailboxId : null].filter((id) => typeof id === "number");
  const ids = sources.map((row) => row.id).filter((id) => id !== null);
  if (!boxes.length && !ids.length) return [];
  const rows = await db.select({
    id: emails.id, subject: emails.subject, body: emails.body, sender: emails.sender, receivedAt: emails.receivedAt, status: emails.status,
  }).from(emails)
    .where(or(boxes.length ? inArray(emails.mailboxId, boxes) : undefined, ids.length ? inArray(emails.id, ids) : undefined))
    .orderBy(desc(emails.receivedAt)).limit(limit).all();
  return rows.map(({ body, ...row }) => ({ ...row, site: findSite(row.sender, row.subject, body), code: row.status === "info" ? findCode(row.subject, body) : null, link: row.status === "info" ? findAccountLink(body) : null }));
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
    ? findClients(`${email.subject}\n${email.body}`, parsed.reference, email.mailboxId, row.ownerId, await candidateClients(db, row.agencyId ?? undefined)).clients
    : [];
  return { ...row, linked, center: parsed.center, code: email.status === "info" ? findCode(email.subject, email.body) : null, link: findAccountLink(email.body), site: findSite(email.sender, email.subject, email.body), suggestedIds: suggestions.map((client) => client.id) };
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
