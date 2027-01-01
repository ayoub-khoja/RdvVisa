import "server-only";
import { and, gt, inArray, lt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb } from "@/server/db";
import { failedAttempts } from "@/server/db/schema";
import type { Message } from "@/i18n/translate";
import { UserError } from "@/server/errors";

const WINDOW_MS = 15 * 60_000;

export type Limit = { key: string; max: number };

const clientAddress = async () => (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";

/**
 * Deux limites pour un même compte : stricte par adresse internet, plus large au total.
 * Un inconnu ne peut donc pas bloquer facilement le compte d'un autre.
 */
export async function attemptLimits(subject: string): Promise<Limit[]> {
  const address = await clientAddress();
  return [{ key: `${subject}|${address}`, max: 8 }, { key: subject, max: 60 }];
}

/** Limite un formulaire public : chaque envoi compte, réussi ou non. */
export async function limitUses(action: string, max: { perAddress: number; total: number }, windowMs: number) {
  const now = new Date();
  const db = getDb();
  await db.delete(failedAttempts).where(lt(failedAttempts.expiresAt, now)).run();
  for (const { key, max: allowed } of [{ key: `${action}|${await clientAddress()}`, max: max.perAddress }, { key: action, max: max.total }]) {
    const { count } = await db.insert(failedAttempts).values({ key, count: 1, expiresAt: new Date(now.getTime() + windowMs) })
      .onConflictDoUpdate({ target: failedAttempts.key, set: { count: sql`${failedAttempts.count} + 1` } }).returning({ count: failedAttempts.count }).get();
    if (count > allowed) throw new UserError("Trop de demandes pour le moment. Réessayez plus tard ou écrivez-nous sur WhatsApp.");
  }
}

/** Exécute la vérification, compte l'échec et refuse de continuer au-delà de la limite. */
export async function guardAttempts(limits: Limit[], verify: () => Promise<boolean>, refusal: Message) {
  const db = getDb();
  const keys = limits.map((limit) => limit.key);
  const now = new Date();
  const known = await db.select().from(failedAttempts).where(and(inArray(failedAttempts.key, keys), gt(failedAttempts.expiresAt, now))).all();
  if (known.some((row) => row.count >= limits.find((limit) => limit.key === row.key)!.max)) {
    throw new UserError("Trop d'essais. Réessayez dans 15 minutes.");
  }
  if (await verify()) {
    if (known.length) await db.delete(failedAttempts).where(inArray(failedAttempts.key, keys)).run();
    return;
  }
  const expiresAt = new Date(now.getTime() + WINDOW_MS);
  await db.delete(failedAttempts).where(lt(failedAttempts.expiresAt, now)).run();
  await db.insert(failedAttempts).values(keys.map((key) => ({ key, count: 1, expiresAt })))
    .onConflictDoUpdate({ target: failedAttempts.key, set: { count: sql`${failedAttempts.count} + 1`, expiresAt } }).run();
  throw new UserError(refusal);
}
