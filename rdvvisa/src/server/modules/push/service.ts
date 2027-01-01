import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import webPush from "web-push";
import type { Locale } from "@/i18n/config";
import { SITE_URL } from "@/lib/constants";
import { deviceId } from "@/server/auth/device";
import { getDb } from "@/server/db";
import { pushDevices, pushKeys } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { decrypt, encrypt } from "@/server/secrets";

const KEYS_ID = 1;
const MAX_DEVICES = 10;
/** Services de Chrome, Firefox, Safari et Edge. Le serveur n'écrit à aucune autre adresse. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|[a-z0-9.-]+\.(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))$/;

export type Device = typeof pushDevices.$inferSelect;
export type Notice = { title: string; body: string; url: string; tag: string; alarm?: boolean };

/** Clés créées au premier besoin, une seule fois même si deux serveurs répondent ensemble. */
async function readKeys() {
  const db = getDb();
  const read = async () => {
    const row = await db.select().from(pushKeys).where(eq(pushKeys.id, KEYS_ID)).get();
    return row && { publicKey: row.publicKey, privateKey: decrypt(row.privateKeyEncrypted) };
  };
  try {
    const known = await read();
    if (known) return known;
  } catch {
    // La clé secrète du serveur a changé : ces clés sont perdues, et les appareils inscrits avec elles aussi.
    await db.batch([db.delete(pushKeys), db.delete(pushDevices)]);
  }
  const { publicKey, privateKey } = webPush.generateVAPIDKeys();
  await db.insert(pushKeys).values({ id: KEYS_ID, publicKey, privateKeyEncrypted: encrypt(privateKey) }).onConflictDoNothing().run();
  return (await read())!;
}

/** Clé publique : le navigateur en a besoin pour s'inscrire. */
export const getPublicKey = async () => (await readKeys()).publicKey;

export function isPushAddress(endpoint: string) {
  const url = URL.canParse(endpoint) ? new URL(endpoint) : null;
  return url?.protocol === "https:" && !url.port && PUSH_HOSTS.test(url.hostname);
}

export async function saveDevice(userId: number, input: { endpoint: string; p256dh: string; auth: string; locale: Locale }) {
  if (!isPushAddress(input.endpoint)) throw new UserError("Ce navigateur ne permet pas les notifications.");
  const db = getDb();
  const id = deviceId(input.endpoint);
  await db.insert(pushDevices).values({ id, userId, ...input }).onConflictDoUpdate({ target: pushDevices.id, set: { userId, ...input } }).run();
  const all = await db.select({ id: pushDevices.id }).from(pushDevices).where(eq(pushDevices.userId, userId)).orderBy(asc(pushDevices.createdAt)).all();
  const extra = all.filter((device) => device.id !== id).slice(0, Math.max(0, all.length - MAX_DEVICES));
  if (extra.length) await db.delete(pushDevices).where(inArray(pushDevices.id, extra.map((device) => device.id))).run();
  return id;
}

/** Envoie à chaque appareil et oublie ceux qui n'existent plus. Renvoie le nombre d'envois acceptés. */
export async function sendToDevices(devices: Device[], write: (device: Device) => Notice, ttlSeconds: number) {
  if (!devices.length) return 0;
  const vapidDetails = { subject: SITE_URL, ...(await readKeys()) };
  const results = await Promise.all(devices.map(async (device) => {
    const send = () => webPush.sendNotification(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify({ ...write(device), lang: device.locale }),
      { vapidDetails, TTL: ttlSeconds, urgency: "high", timeout: 10_000 },
    );
    try {
      await send().catch((error: unknown) => {
        if (isGone(error)) throw error;
        return send();
      });
      return true;
    } catch (error) {
      if (isGone(error)) await getDb().delete(pushDevices).where(eq(pushDevices.id, device.id)).run();
      else console.error("[notifications]", error instanceof Error ? error.message : error);
      return false;
    }
  }));
  return results.filter(Boolean).length;
}

const isGone = (error: unknown) => error instanceof webPush.WebPushError && (error.statusCode === 404 || error.statusCode === 410);
