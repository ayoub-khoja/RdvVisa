import "server-only";
import { createHash } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import type { Locale } from "@/i18n/config";
import { getDb } from "@/server/db";
import { missingSettings } from "@/server/env";
import { pushDevices } from "@/server/db/schema";

/** Relie ce navigateur à sa ligne dans `push_devices`, pour couper ses notifications à la déconnexion. */
const COOKIE = "rdvvisa_appareil";
const MAX_AGE = 400 * 24 * 3600;

export const deviceId = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex");

const readCookie = async () => (await cookies()).get(COOKIE)?.value;

export async function rememberThisDevice(id: string) {
  (await cookies()).set(COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.VERCEL !== undefined, path: "/", maxAge: MAX_AGE });
}

/** Ce navigateur reçoit-il les notifications de ce compte ? */
export async function isThisDeviceOn(userId: number) {
  const id = await readCookie();
  if (!id) return false;
  return Boolean(await getDb().select({ id: pushDevices.id }).from(pushDevices).where(and(eq(pushDevices.id, id), eq(pushDevices.userId, userId))).get());
}

export async function forgetThisDevice() {
  const id = await readCookie();
  if (!id) return;
  await getDb().delete(pushDevices).where(eq(pushDevices.id, id)).run();
  (await cookies()).delete(COOKIE);
}

/** Après un changement de mot de passe, un appareil perdu ne doit plus rien recevoir. */
export async function keepOnlyThisDevice(userId: number) {
  await getDb().delete(pushDevices).where(and(eq(pushDevices.userId, userId), ne(pushDevices.id, (await readCookie()) ?? ""))).run();
}

export async function setDeviceLocale(locale: Locale) {
  const id = await readCookie();
  if (id && !missingSettings().length) await getDb().update(pushDevices).set({ locale }).where(eq(pushDevices.id, id)).run();
}
