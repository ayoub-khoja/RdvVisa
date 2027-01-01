import "server-only";
import { and, count, eq, isNull, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { agencies, appointments, clientAddresses, clients, emails, mailboxes } from "@/server/db/schema";
import { UserError } from "@/server/errors";

/** Ce qui n'appartient à aucune agence cliente : personne n'en reçoit les alertes. */
export async function countDirect() {
  const db = getDb();
  const [people, boxes, unread] = await Promise.all([
    db.select({ value: count() }).from(clients).innerJoin(agencies, eq(agencies.id, clients.agencyId)).where(eq(agencies.isInternal, true)).get(),
    db.select({ value: count() }).from(mailboxes).innerJoin(agencies, eq(agencies.id, mailboxes.agencyId))
      .leftJoin(clientAddresses, eq(clientAddresses.mailboxId, mailboxes.id)).where(and(eq(agencies.isInternal, true), isNull(clientAddresses.mailboxId))).get(),
    db.select({ value: count() }).from(emails).leftJoin(mailboxes, eq(mailboxes.id, emails.mailboxId)).leftJoin(agencies, eq(agencies.id, mailboxes.agencyId))
      .where(and(eq(emails.status, "review"), or(isNull(mailboxes.agencyId), eq(agencies.isInternal, true)))).get(),
  ]);
  return { clients: people?.value ?? 0, mailboxes: boxes?.value ?? 0, emails: unread?.value ?? 0 };
}

/**
 * Confie les clients directs à une agence : tous, avec leurs boîtes, ou un seul.
 * Rendez-vous, adresses et emails suivent. Rien n'est supprimé.
 */
export function moveDirectClients(targetId: number, clientId?: number) {
  return getDb().transaction(async (tx) => {
    const target = await tx.select().from(agencies).where(eq(agencies.id, targetId)).get();
    if (!target || target.isInternal) throw new UserError("Choisissez une agence cliente.");
    if (!target.active) throw new UserError("Cette agence est suspendue : elle ne recevrait aucune alerte.");
    const direct = await tx.select({ id: agencies.id }).from(agencies).where(eq(agencies.isInternal, true)).get();
    if (!direct) throw new UserError("Agence introuvable.");
    const agencyId = target.id;

    if (clientId === undefined) {
      const moved = (await tx.update(clients).set({ agencyId }).where(eq(clients.agencyId, direct.id)).run()).rowsAffected;
      await tx.update(mailboxes).set({ agencyId }).where(eq(mailboxes.agencyId, direct.id)).run();
      await tx.update(appointments).set({ agencyId }).where(eq(appointments.agencyId, direct.id)).run();
      return { name: target.name, moved };
    }

    const client = await tx.select().from(clients).where(and(eq(clients.id, clientId), eq(clients.agencyId, direct.id))).get();
    if (!client) throw new UserError("Client introuvable.");
    // Une boîte partagée contient aussi les emails des autres clients : elle ne suit pas un seul d'entre eux.
    if (client.mailboxId) throw new UserError("Ce client utilise une boîte partagée. Déplacez tous vos clients directs ensemble, depuis la page Clients.");
    const own = await tx.select({ id: clientAddresses.mailboxId }).from(clientAddresses).where(eq(clientAddresses.clientId, clientId)).get();
    if (own) await tx.update(mailboxes).set({ agencyId }).where(eq(mailboxes.id, own.id)).run();
    await tx.update(appointments).set({ agencyId }).where(eq(appointments.clientId, clientId)).run();
    await tx.update(clients).set({ agencyId }).where(eq(clients.id, clientId)).run();
    return { name: target.name, moved: 1 };
  });
}
