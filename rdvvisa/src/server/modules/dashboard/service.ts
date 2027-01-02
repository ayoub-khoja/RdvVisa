import "server-only";
import { and, asc, count, desc, eq, inArray, lt, lte, ne, sql } from "drizzle-orm";
import { WAITLIST_ALERT_DAYS, WAITLIST_DAYS, type ClientStatus, type ClientStep } from "@/lib/constants";
import { addDays, today } from "@/lib/dates";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { awaitsPayment } from "@/server/modules/appointments/service";
import { isSilent } from "@/server/modules/mail/silent";
import { agencies, agencyRequests, appointments, clientSteps, clients, emails, mailboxAccess, mailboxes, slotPayments, tickets } from "@/server/db/schema";

/** Compteurs du menu et des alertes. Appelé à chaque page : uniquement des index. Les emails et les boîtes ne concernent que les agences. */
export async function getCounters(viewer: Viewer) {
  const db = getDb();
  const isAdmin = viewer.role === "admin";
  const [toConfirm, review, waiting, requests, toPay, latestEmail, silentBoxes] = await Promise.all([
    db.select({ value: count(), latest: sql<number>`coalesce(max(${appointments.id}), 0)` }).from(appointments)
    .where(and(eq(appointments.status, "to_confirm"), scopeTo(viewer, appointments.agencyId))).get(),
    isAdmin ? undefined : db.select({ value: count() }).from(emails).leftJoin(mailboxes, eq(mailboxes.id, emails.mailboxId))
    .where(and(eq(emails.status, "review"), scopeTo(viewer, mailboxes.agencyId))).get(),
    db.select({ value: count() }).from(tickets)
    .where(and(ne(tickets.status, "closed"), ne(tickets.lastAuthorRole, viewer.role), scopeTo(viewer, tickets.agencyId))).get(),
    isAdmin ? db.select({ value: count() }).from(agencyRequests).get() : undefined,
    db.select({ value: count() }).from(slotPayments).innerJoin(appointments, eq(appointments.id, slotPayments.appointmentId))
    .where(and(awaitsPayment(), scopeTo(viewer, appointments.agencyId))).get(),
    // Change à chaque email reçu : les pages ouvertes se rafraîchissent, un code apparaît sans recharger.
    isAdmin ? undefined : db.select({ id: emails.id }).from(emails).leftJoin(mailboxes, eq(mailboxes.id, emails.mailboxId))
    .where(scopeTo(viewer, mailboxes.agencyId)).orderBy(desc(emails.id)).limit(1).get(),
    isAdmin ? undefined : db.select({ value: count() }).from(mailboxAccess).innerJoin(mailboxes, eq(mailboxes.id, mailboxAccess.mailboxId)).where(and(isSilent(), scopeTo(viewer, mailboxes.agencyId))).get(),
  ]);
  return {
    toConfirm: toConfirm?.value ?? 0, latestAppointment: isAdmin ? 0 : toConfirm?.latest ?? 0, emails: review?.value ?? 0, tickets: waiting?.value ?? 0,
    requests: requests?.value ?? 0, toPay: toPay?.value ?? 0, latestEmail: latestEmail?.id ?? 0, silentBoxes: silentBoxes?.value ?? 0,
  };
}

export type Counters = Awaited<ReturnType<typeof getCounters>>;

export async function clientCounts(viewer: Viewer) {
  const rows = await getDb().select({ status: clients.status, value: count() }).from(clients)
    .where(scopeTo(viewer, clients.agencyId)).groupBy(clients.status).all();
  return Object.fromEntries(rows.map((row) => [row.status, row.value])) as Partial<Record<ClientStatus, number>>;
}

/** Clients sans rendez-vous, comptés par étape. */
export async function stepCounts(viewer: Viewer) {
  const step = sql<ClientStep>`coalesce(${clientSteps.step}, 'france_visas')`;
  const rows = await getDb().select({ step, value: count() }).from(clients).leftJoin(clientSteps, eq(clientSteps.clientId, clients.id))
    .where(and(eq(clients.status, "waiting"), scopeTo(viewer, clients.agencyId))).groupBy(step).all();
  return Object.fromEntries(rows.map((row) => [row.step, row.value])) as Partial<Record<ClientStep, number>>;
}

/** Clients encore sans rendez-vous alors que le délai d'attribution se termine ou est dépassé. */
export function endingWaitlists(viewer: Viewer, limit: number) {
  const limitDate = addDays(today(), WAITLIST_ALERT_DAYS - WAITLIST_DAYS);
  return getDb().select({ id: clients.id, fullName: clients.fullName, waitlistedOn: clients.waitlistedOn, agency: agencies.name })
    .from(clients).innerJoin(agencies, eq(agencies.id, clients.agencyId))
    .where(and(eq(clients.status, "waiting"), lte(clients.waitlistedOn, limitDate), scopeTo(viewer, clients.agencyId)))
    .orderBy(asc(clients.waitlistedOn)).limit(limit).all();
}

/** Rendez-vous dont la date est passée sans résultat noté. */
export async function unresolvedCount(viewer: Viewer) {
  return (await getDb().select({ value: count() }).from(appointments)
    .where(and(inArray(appointments.status, ["to_confirm", "confirmed"]), lt(appointments.date, today()), scopeTo(viewer, appointments.agencyId)))
    .get())!.value;
}
