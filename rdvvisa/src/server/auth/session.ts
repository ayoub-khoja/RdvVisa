import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/server/db";
import { missingSettings } from "@/server/env";
import { agencies, agencyLogos, sessions, users } from "@/server/db/schema";
import { forgetThisDevice, keepOnlyThisDevice } from "./device";
import type { Viewer } from "./viewer";

const COOKIE = "rdvvisa_session";
const DURATION_MS = 14 * 86_400_000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: number) {
  const db = getDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + DURATION_MS);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date())).run();
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt }).run();
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.VERCEL !== undefined || (process.env.APP_URL?.startsWith("https://") ?? false),
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  await forgetThisDevice();
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await getDb().delete(sessions).where(eq(sessions.tokenHash, hashToken(token))).run();
  jar.delete(COOKIE);
}

/** Déconnecte toutes les autres fenêtres, après un changement de mot de passe. */
export async function revokeOtherSessions(userId: number) {
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  await getDb().delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, hashToken(token)))).run();
  await keepOnlyThisDevice(userId);
}

/** Lu une seule fois par requête grâce à `cache`. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || missingSettings().length) return null;
  const row = await getDb()
    .select({ user: users, agencyActive: agencies.active, agencyName: agencies.name, agencyLogo: agencyLogos.updatedAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(agencies, eq(agencies.id, users.agencyId))
    .leftJoin(agencyLogos, eq(agencyLogos.agencyId, users.agencyId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date()), eq(users.active, true)))
    .get();
  if (!row) return null;

  const { id, name, email, mustChangePassword, role, agencyId } = row.user;
  const base = { userId: id, name, email, mustChangePassword };
  if (role === "admin") return { ...base, role, agencyId: null };
  return agencyId && row.agencyActive ? { ...base, role, agencyId, agencyName: row.agencyName ?? "", agencyLogo: row.agencyLogo?.getTime() ?? null } : null;
});

export async function requireUser() {
  const viewer = await getViewer();
  if (!viewer) redirect("/connexion");
  return viewer;
}

export async function requireAdmin() {
  const viewer = await requireUser();
  if (viewer.role !== "admin") redirect("/tableau-de-bord");
  return viewer;
}
