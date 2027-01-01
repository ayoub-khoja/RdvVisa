import "server-only";
import { and, count, eq } from "drizzle-orm";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { agencies, clients, emails, mailboxes } from "@/server/db/schema";
import { UserError } from "@/server/errors";

export function listMailboxes() {
  const db = getDb();
  const perMailbox = db.select({ mailboxId: clients.mailboxId, value: count().as("value") }).from(clients).groupBy(clients.mailboxId).as("counts");
  return db.select({
    id: mailboxes.id, address: mailboxes.address, lastEmailAt: mailboxes.lastEmailAt, agencyId: mailboxes.agencyId,
    agency: agencies.name, clients: perMailbox.value,
  }).from(mailboxes)
    .innerJoin(agencies, eq(agencies.id, mailboxes.agencyId))
    .leftJoin(perMailbox, eq(perMailbox.mailboxId, mailboxes.id))
    .orderBy(agencies.name, mailboxes.address).all();
}

export function mailboxOptions(viewer: Viewer, agencyId?: number) {
  return getDb().select({ id: mailboxes.id, address: mailboxes.address, agencyId: mailboxes.agencyId })
    .from(mailboxes)
    .where(and(scopeTo(viewer, mailboxes.agencyId), agencyId ? eq(mailboxes.agencyId, agencyId) : undefined))
    .orderBy(mailboxes.address).all();
}

export function addMailboxes(agencyId: number, addresses: string[]) {
  return getDb().transaction(async (tx) => {
    if (!await tx.select({ id: agencies.id }).from(agencies).where(eq(agencies.id, agencyId)).get()) throw new UserError("Agence introuvable.");
    const values = addresses.map((address) => ({ agencyId, address }));
    return (await tx.insert(mailboxes).values(values).onConflictDoNothing().run()).rowsAffected;
  });
}

export async function deleteMailbox(id: number) {
  await getDb().transaction(async (tx) => {
    const used = await tx.select({ id: clients.id }).from(clients).where(eq(clients.mailboxId, id)).get()
      ?? await tx.select({ id: emails.id }).from(emails).where(eq(emails.mailboxId, id)).get();
    if (used) throw new UserError("Cette boîte a déjà des clients ou des emails : elle ne peut pas être supprimée.");
    await tx.delete(mailboxes).where(eq(mailboxes.id, id)).run();
  });
}
