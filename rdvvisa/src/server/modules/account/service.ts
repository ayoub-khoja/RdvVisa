import "server-only";
import { getDb } from "@/server/db";
import { agencies, users } from "@/server/db/schema";
import { UserError } from "@/server/errors";

export function isInstalled() {
  return getDb().select({ id: users.id }).from(users).limit(1).get() !== undefined;
}

/** Une seule fois : dès qu'un compte existe, cette porte est fermée. */
export function createFirstAdmin(account: { name: string; email: string }, passwordHash: string) {
  return getDb().transaction((tx) => {
    if (tx.select({ id: users.id }).from(users).limit(1).get()) throw new UserError("RdvVisa est déjà installé.");
    tx.insert(agencies).values({ name: "Mes clients directs", contactName: account.name, isInternal: true }).run();
    return tx.insert(users).values({ ...account, role: "admin", passwordHash }).returning({ id: users.id }).get().id;
  }, { behavior: "immediate" });
}
