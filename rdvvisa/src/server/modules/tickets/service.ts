import "server-only";
import { and, asc, count, desc, eq, ne } from "drizzle-orm";
import { PAGE_SIZE, type TicketPriority, type TicketStatus } from "@/lib/constants";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb, type DbOrTx } from "@/server/db";
import { agencies, ticketMessages, tickets, users } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { resolveAgencyId } from "@/server/modules/clients/service";

const addMessage = (tx: DbOrTx, viewer: Viewer, ticketId: number, body: string) =>
  tx.insert(ticketMessages).values({ ticketId, authorId: viewer.userId, authorRole: viewer.role, body }).run();

async function getOwnedTicket(db: DbOrTx, viewer: Viewer, id: number) {
  const ticket = await db.select().from(tickets).where(and(eq(tickets.id, id), scopeTo(viewer, tickets.agencyId))).get();
  if (!ticket) throw new UserError("Ticket introuvable.");
  return ticket;
}

export function createTicket(
  viewer: Viewer, requestedAgency: number | null, input: { subject: string; priority: TicketPriority; body: string },
) {
  const agencyId = resolveAgencyId(viewer, requestedAgency);
  return getDb().transaction(async (tx) => {
    const ticket = await tx.insert(tickets)
      .values({ agencyId, subject: input.subject, priority: input.priority, lastAuthorRole: viewer.role, updatedAt: new Date() })
      .returning({ id: tickets.id }).get();
    await addMessage(tx, viewer, ticket.id, input.body);
    return ticket.id;
  });
}

/** Répondre à un ticket résolu le rouvre. */
export async function replyToTicket(viewer: Viewer, id: number, body: string) {
  await getDb().transaction(async (tx) => {
    const ticket = await getOwnedTicket(tx, viewer, id);
    await addMessage(tx, viewer, id, body);
    const status: TicketStatus = viewer.role === "admin" ? "in_progress" : ticket.status === "closed" ? "open" : ticket.status;
    await tx.update(tickets).set({ status, lastAuthorRole: viewer.role, updatedAt: new Date() }).where(eq(tickets.id, id)).run();
  });
}

export async function setTicketStatus(viewer: Viewer, id: number, status: TicketStatus) {
  await getOwnedTicket(getDb(), viewer, id);
  await getDb().update(tickets).set({ status, updatedAt: new Date() }).where(eq(tickets.id, id)).run();
}

/** Un ticket attend une réponse quand l'autre partie a écrit en dernier. */
export const awaitsReply = (viewer: Viewer, ticket: { status: TicketStatus; lastAuthorRole: Viewer["role"] }) =>
  ticket.status !== "closed" && ticket.lastAuthorRole !== viewer.role;

export async function listTickets(viewer: Viewer, options: { view: "open" | "closed" | "all"; page?: number }) {
  const db = getDb();
  const where = and(
    scopeTo(viewer, tickets.agencyId),
    options.view === "open" ? ne(tickets.status, "closed") : options.view === "closed" ? eq(tickets.status, "closed") : undefined,
  );
  const rows = await db.select({ ticket: tickets, agency: agencies.name }).from(tickets)
    .innerJoin(agencies, eq(agencies.id, tickets.agencyId))
    .where(where).orderBy(desc(tickets.updatedAt)).limit(PAGE_SIZE).offset(((options.page ?? 1) - 1) * PAGE_SIZE).all();
  const total = (await db.select({ value: count() }).from(tickets).where(where).get())?.value ?? 0;
  return { rows: rows.map(({ ticket, agency }) => ({ ...ticket, agency, awaitsReply: awaitsReply(viewer, ticket) })), total };
}

export async function getTicket(viewer: Viewer, id: number) {
  const db = getDb();
  const row = await db.select({ ticket: tickets, agency: agencies.name }).from(tickets)
    .innerJoin(agencies, eq(agencies.id, tickets.agencyId))
    .where(and(eq(tickets.id, id), scopeTo(viewer, tickets.agencyId))).get();
  if (!row) return null;
  const messages = await db.select({
    id: ticketMessages.id, body: ticketMessages.body, authorRole: ticketMessages.authorRole,
    createdAt: ticketMessages.createdAt, author: users.name,
  }).from(ticketMessages).leftJoin(users, eq(users.id, ticketMessages.authorId))
    .where(eq(ticketMessages.ticketId, id)).orderBy(asc(ticketMessages.id)).all();
  return { ...row.ticket, agency: row.agency, messages };
}
