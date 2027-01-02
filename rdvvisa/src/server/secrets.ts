import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dataDir } from "./db";
import { isOnline, requiredEnv } from "./env";

const sha256 = (text: string) => createHash("sha256").update(text).digest();

/** Comparaison en temps constant, pour les codes et les clés d'accès. */
export const sameSecret = (given: string, expected: string) => timingSafeEqual(sha256(given), sha256(expected));

/** En ligne, la clé vient d'APP_SECRET. En local, elle est créée au premier usage. Sans elle, le mot de passe enregistré est illisible. */
function key() {
  if (isOnline()) return sha256(`rdvvisa:mail:${requiredEnv("APP_SECRET")}`);
  const file = path.join(dataDir(), "secret.key");
  if (!existsSync(file)) writeFileSync(file, randomBytes(32), { mode: 0o600 });
  return readFileSync(file);
}

export function encrypt(content: string | Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const hidden = Buffer.concat([cipher.update(typeof content === "string" ? Buffer.from(content, "utf8") : content), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), hidden]).toString("base64");
}

export function decryptBytes(encoded: string) {
  const data = Buffer.from(encoded, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
}

export const decrypt = (encoded: string) => decryptBytes(encoded).toString("utf8");
