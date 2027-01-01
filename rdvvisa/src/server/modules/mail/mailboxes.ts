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
  return getDb().transaction((tx) => {
    if (!tx.select({ id: agencies.id }).from(agencies).where(eq(agencies.id, agencyId)).get()) throw new UserError("Agence introuvable.");
    let created = 0;
    for (const address of addresses) created += tx.insert(mailboxes).values({ agencyId, address }).onConflictDoNothing().run().changes;
    return created;
  });
}

export function deleteMailbox(id: number) {
  getDb().transaction((tx) => {
    const used = tx.select({ id: clients.id }).from(clients).where(eq(clients.mailboxId, id)).get()
      ?? tx.select({ id: emails.id }).from(emails).where(eq(emails.mailboxId, id)).get();
    if (used) throw new UserError("Cette boîte a déjà des clients ou des emails : elle ne peut pas être supprimée.");
    tx.delete(mailboxes).where(eq(mailboxes.id, id)).run();
  });
}
