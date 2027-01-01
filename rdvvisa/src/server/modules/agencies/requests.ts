import "server-only";
import { asc, count, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { agencies, agencyRequests, users } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { uniqueEmail } from "./service";

/** Au-delà, les nouvelles demandes attendent que l'administrateur ait trié les précédentes. */
const MAX_PENDING = 200;

type RequestInput = { agencyName: string; contactName: string; phone: string; city: string; email: string; passwordHash: string };

/**
 * Enregistre une demande. Une adresse déjà connue est ignorée sans le dire : le formulaire public
 * ne révèle pas qui a un compte, et personne ne peut remplacer la demande d'un autre.
 */
export async function requestAgency(input: RequestInput) {
  const db = getDb();
  if (((await db.select({ value: count() }).from(agencyRequests).get())?.value ?? 0) >= MAX_PENDING) {
    throw new UserError("Trop de demandes pour le moment. Écrivez-nous sur WhatsApp.");
  }
  if (await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).get()) return;
  await db.insert(agencyRequests).values(input).onConflictDoNothing().run();
}

export function findRequest(email: string) {
  return getDb().select().from(agencyRequests).where(eq(agencyRequests.email, email)).get();
}

/** Sans l'empreinte du mot de passe : elle n'a rien à faire dans une page. */
export function listRequests() {
  return getDb().select({
    id: agencyRequests.id, agencyName: agencyRequests.agencyName, contactName: agencyRequests.contactName, phone: agencyRequests.phone,
    city: agencyRequests.city, email: agencyRequests.email, createdAt: agencyRequests.createdAt,
  }).from(agencyRequests).orderBy(asc(agencyRequests.createdAt)).all();
}

/** Crée l'agence et son compte avec le mot de passe choisi à l'inscription. */
export function approveRequest(id: number, monthlyFee: number) {
  return uniqueEmail(() => getDb().transaction(async (tx) => {
    const request = await tx.delete(agencyRequests).where(eq(agencyRequests.id, id)).returning().get();
    if (!request) throw new UserError("Cette demande a déjà été traitée.");
    const { agencyName: name, contactName, phone, city, email, passwordHash } = request;
    const agency = await tx.insert(agencies).values({ name, contactName, phone, city, monthlyFee }).returning({ id: agencies.id }).get();
    await tx.insert(users).values({ role: "agency", agencyId: agency.id, name: contactName, email, passwordHash }).run();
    return { id: agency.id, name };
  }));
}

export async function refuseRequest(id: number) {
  await getDb().delete(agencyRequests).where(eq(agencyRequests.id, id)).run();
}
