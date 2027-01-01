import "server-only";
import { and, count, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb, type DbOrTx } from "@/server/db";
import { agencies, clientAddresses, clients, emails, mailboxAccess, mailboxes } from "@/server/db/schema";
import { UserError } from "@/server/errors";

// L'adresse créée pour un client se voit dans sa fiche, pas parmi les boîtes partagées.
const isShared = isNull(clientAddresses.mailboxId);

/** Une boîte partagée de cette agence, ou de n'importe laquelle pour l'administrateur. */
export async function getOwnedMailbox(db: DbOrTx, viewer: Viewer, id: number) {
  const box = await db.select({ id: mailboxes.id, address: mailboxes.address }).from(mailboxes)
    .leftJoin(clientAddresses, eq(clientAddresses.mailboxId, mailboxes.id))
    .where(and(eq(mailboxes.id, id), isShared, scopeTo(viewer, mailboxes.agencyId))).get();
  if (!box) throw new UserError("Boîte introuvable.");
  return box;
}

export function listMailboxes(viewer: Viewer) {
  const db = getDb();
  const perMailbox = db.select({ mailboxId: clients.mailboxId, value: count().as("value") }).from(clients).groupBy(clients.mailboxId).as("counts");
  return db.select({
    id: mailboxes.id, address: mailboxes.address, lastEmailAt: mailboxes.lastEmailAt, agencyId: mailboxes.agencyId,
    agency: agencies.name, clients: perMailbox.value,
    connected: mailboxAccess.mailboxId, lastReadAt: mailboxAccess.lastReadAt, lastError: mailboxAccess.lastError,
  }).from(mailboxes)
    .innerJoin(agencies, eq(agencies.id, mailboxes.agencyId))
    .leftJoin(perMailbox, eq(perMailbox.mailboxId, mailboxes.id))
    .leftJoin(clientAddresses, eq(clientAddresses.mailboxId, mailboxes.id)).leftJoin(mailboxAccess, eq(mailboxAccess.mailboxId, mailboxes.id)).where(and(isShared, scopeTo(viewer, mailboxes.agencyId)))
    // Les boîtes en panne d'abord : ce sont les seules qui demandent une action.
    .orderBy(desc(isNotNull(mailboxAccess.failedSince)), agencies.name, mailboxes.address).all();
}

export function mailboxOptions(viewer: Viewer, agencyId?: number) {
  return getDb().select({ id: mailboxes.id, address: mailboxes.address, agencyId: mailboxes.agencyId })
    .from(mailboxes).leftJoin(clientAddresses, eq(clientAddresses.mailboxId, mailboxes.id))
    .where(and(isShared, scopeTo(viewer, mailboxes.agencyId), agencyId ? eq(mailboxes.agencyId, agencyId) : undefined))
    .orderBy(mailboxes.address).all();
}

export function addMailboxes(agencyId: number, addresses: string[]) {
  return getDb().transaction(async (tx) => {
    if (!await tx.select({ id: agencies.id }).from(agencies).where(eq(agencies.id, agencyId)).get()) throw new UserError("Agence introuvable.");
    const values = addresses.map((address) => ({ agencyId, address }));
    return (await tx.insert(mailboxes).values(values).onConflictDoNothing().run()).rowsAffected;
  });
}

export async function deleteMailbox(viewer: Viewer, id: number) {
  await getDb().transaction(async (tx) => {
    await getOwnedMailbox(tx, viewer, id);
    const used = await tx.select({ id: clients.id }).from(clients).where(eq(clients.mailboxId, id)).get()
      ?? await tx.select({ id: emails.id }).from(emails).where(eq(emails.mailboxId, id)).get();
    if (used) throw new UserError("Cette boîte a déjà des clients ou des emails : elle ne peut pas être supprimée.");
    await tx.delete(mailboxAccess).where(eq(mailboxAccess.mailboxId, id)).run();
    await tx.delete(mailboxes).where(eq(mailboxes.id, id)).run();
  });
}
