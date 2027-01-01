import "server-only";
import { getDb } from "@/server/db";
import { missingSettings } from "@/server/env";
import { agencies, users } from "@/server/db/schema";
import { UserError } from "@/server/errors";

export async function isInstalled() {
  return await getDb().select({ id: users.id }).from(users).limit(1).get() !== undefined;
}

/** Ce qui empêche le site de démarrer, ou null si tout est prêt. */
export async function startupProblem() {
  const missing = missingSettings();
  if (missing.length) return { missing };
  try {
    await isInstalled();
    return null;
  } catch (error) {
    console.error("[base]", error);
    return { missing };
  }
}

/** Une seule fois : dès qu'un compte existe, cette porte est fermée. */
export function createFirstAdmin(account: { name: string; email: string }, passwordHash: string) {
  return getDb().transaction(async (tx) => {
    if (await tx.select({ id: users.id }).from(users).limit(1).get()) throw new UserError("RdvVisa est déjà installé.");
    await tx.insert(agencies).values({ name: "Mes clients directs", contactName: account.name, isInternal: true }).run();
    return (await tx.insert(users).values({ ...account, role: "admin", passwordHash }).returning({ id: users.id }).get()).id;
  });
}
