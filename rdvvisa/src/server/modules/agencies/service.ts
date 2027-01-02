import "server-only";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { hashPassword, temporaryPassword } from "@/server/auth/password";
import { getDb } from "@/server/db";
import { agencies, agencyLogos, appointments, clientAddresses, clients, mailboxes, pushDevices, sessions, subscriptions, users } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { saveLogo, type LogoChange } from "./logo";

export type AgencyInput = { name: string; contactName: string; phone: string; city: string; monthlyFee: number };

const isUniqueViolation = (error: unknown) => String((error as { code?: string; cause?: { code?: string } }).code
  ?? (error as { cause?: { code?: string } }).cause?.code).startsWith("SQLITE_CONSTRAINT");

export async function uniqueEmail<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError("Cette adresse email a déjà un compte.");
    throw error;
  }
}

/** Crée l'agence et son premier compte ensemble : jamais l'un sans l'autre. */
export async function createAgency(input: AgencyInput, account: { name: string; email: string }) {
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  const id = await uniqueEmail(() => getDb().transaction(async (tx) => {
    const agency = await tx.insert(agencies).values(input).returning({ id: agencies.id }).get();
    await tx.insert(users).values({ ...account, role: "agency", agencyId: agency.id, passwordHash, mustChangePassword: true }).run();
    return agency.id;
  }));
  return { id, password };
}

/** L'administrateur change toute la fiche ; une agence, seulement son nom et son logo. */
export async function updateAgency(id: number, input: AgencyInput | Pick<AgencyInput, "name">, logo?: LogoChange) {
  await getDb().transaction(async (tx) => {
    await tx.update(agencies).set(input).where(eq(agencies.id, id)).run();
    await saveLogo(tx, id, logo);
  });
}

/** Une agence suspendue garde ses données, mais ses comptes sont déconnectés aussitôt. */
export async function setAgencyActive(id: number, active: boolean) {
  await getDb().transaction(async (tx) => {
    const agency = await tx.select().from(agencies).where(eq(agencies.id, id)).get();
    if (!agency || agency.isInternal) throw new UserError("Cette agence ne peut pas être suspendue.");
    await tx.update(agencies).set({ active }).where(eq(agencies.id, id)).run();
    if (!active) {
      const members = tx.select({ id: users.id }).from(users).where(eq(users.agencyId, id));
      await tx.delete(sessions).where(inArray(sessions.userId, members)).run();
    }
  });
}

export async function createAgencyUser(agencyId: number, account: { name: string; email: string }) {
  const agency = await getDb().select().from(agencies).where(eq(agencies.id, agencyId)).get();
  if (!agency || agency.isInternal) throw new UserError("Choisissez une agence cliente.");
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  await uniqueEmail(() => getDb().insert(users)
    .values({ ...account, role: "agency", agencyId, passwordHash, mustChangePassword: true }).run());
  return password;
}

async function getAgencyUser(userId: number) {
  const user = await getDb().select().from(users).where(and(eq(users.id, userId), eq(users.role, "agency"))).get();
  if (!user) throw new UserError("Compte introuvable.");
  return user;
}

export async function resetUserPassword(userId: number) {
  const user = await getAgencyUser(userId);
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  await getDb().transaction(async (tx) => {
    await tx.update(users).set({ passwordHash, mustChangePassword: true }).where(eq(users.id, userId)).run();
    await tx.delete(sessions).where(eq(sessions.userId, userId)).run();
    await tx.delete(pushDevices).where(eq(pushDevices.userId, userId)).run();
  });
  return { email: user.email, password };
}

export async function setUserActive(userId: number, active: boolean) {
  await getAgencyUser(userId);
  await getDb().transaction(async (tx) => {
    await tx.update(users).set({ active }).where(eq(users.id, userId)).run();
    if (!active) await tx.delete(sessions).where(eq(sessions.userId, userId)).run();
  });
}

export function listAgencies() {
  const db = getDb();
  // Chaque total a son propre alias : SQLite refuserait trois colonnes du même nom.
  const clientCounts = db.select({ agencyId: clients.agencyId, value: count().as("client_total") }).from(clients)
    .groupBy(clients.agencyId).as("client_counts");
  const mailboxCounts = db.select({ agencyId: mailboxes.agencyId, value: count().as("mailbox_total") }).from(mailboxes)
    .leftJoin(clientAddresses, eq(clientAddresses.mailboxId, mailboxes.id)).where(isNull(clientAddresses.mailboxId)).groupBy(mailboxes.agencyId).as("mailbox_counts");
  const pending = db.select({ agencyId: appointments.agencyId, value: count().as("pending_total") }).from(appointments)
    .where(eq(appointments.status, "to_confirm")).groupBy(appointments.agencyId).as("pending_counts");
  return db.select({
    agency: agencies,
    logo: agencyLogos.updatedAt,
    plan: subscriptions.plan,
    clients: sql<number>`coalesce(${clientCounts.value}, 0)`,
    mailboxes: sql<number>`coalesce(${mailboxCounts.value}, 0)`,
    toConfirm: sql<number>`coalesce(${pending.value}, 0)`,
  }).from(agencies)
    .leftJoin(agencyLogos, eq(agencyLogos.agencyId, agencies.id))
    .leftJoin(subscriptions, eq(subscriptions.agencyId, agencies.id))
    .leftJoin(clientCounts, eq(clientCounts.agencyId, agencies.id))
    .leftJoin(mailboxCounts, eq(mailboxCounts.agencyId, agencies.id))
    .leftJoin(pending, eq(pending.agencyId, agencies.id))
    .orderBy(desc(agencies.isInternal), agencies.name).all()
    .then((rows) => rows.map((row) => ({ ...row, logo: row.logo?.getTime() ?? null })));
}

export function agencyOptions() {
  return getDb().select({ id: agencies.id, name: agencies.name, isInternal: agencies.isInternal }).from(agencies)
    .orderBy(desc(agencies.isInternal), agencies.name).all();
}

export async function getAgency(id: number) {
  const db = getDb();
  const agency = await db.select().from(agencies).where(eq(agencies.id, id)).get();
  if (!agency) return null;
  const members = await db.select({
    id: users.id, name: users.name, email: users.email, active: users.active, lastLoginAt: users.lastLoginAt,
    mustChangePassword: users.mustChangePassword,
  }).from(users).where(eq(users.agencyId, id)).orderBy(users.id).all();
  const logo = await db.select({ updatedAt: agencyLogos.updatedAt }).from(agencyLogos).where(eq(agencyLogos.agencyId, id)).get();
  const subscription = await db.select({ plan: subscriptions.plan }).from(subscriptions).where(eq(subscriptions.agencyId, id)).get();
  return { agency, members, plan: subscription?.plan ?? null, logo: logo?.updatedAt.getTime() ?? null };
}
