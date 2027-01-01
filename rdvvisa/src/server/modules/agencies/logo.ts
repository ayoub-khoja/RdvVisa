import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { msg } from "@/i18n/translate";
import { getDb, type DbOrTx } from "@/server/db";
import { agencyLogos } from "@/server/db/schema";

const MAX_BYTES = 400 * 1024;

/** Le type vient du contenu, jamais de ce que le navigateur annonce. Pas de SVG : il peut contenir du code. */
function imageType(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png" as const;
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg" as const;
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "image/webp" as const;
  return null;
}

/** Valeur du champ logo : vide = inchangé, « retirer », ou une image déjà réduite par le navigateur. */
export const logoField = z.string().max(MAX_BYTES * 1.4, msg("Logo trop lourd.")).default("").transform((value, context) => {
  if (value === "") return undefined;
  if (value === "retirer") return null;
  const bytes = Buffer.from(value.replace(/^data:image\/[a-z]+;base64,/, ""), "base64");
  const type = imageType(bytes);
  if (!type || bytes.length > MAX_BYTES) {
    context.addIssue({ code: "custom", message: msg("Choisissez une image PNG, JPG ou WebP.") });
    return undefined;
  }
  return { type, data: bytes.toString("base64") };
});

export type LogoChange = z.output<typeof logoField>;

export async function saveLogo(db: DbOrTx, agencyId: number, logo: LogoChange) {
  if (logo === undefined) return;
  if (logo === null) {
    await db.delete(agencyLogos).where(eq(agencyLogos.agencyId, agencyId)).run();
    return;
  }
  const values = { ...logo, updatedAt: new Date() };
  await db.insert(agencyLogos).values({ agencyId, ...values }).onConflictDoUpdate({ target: agencyLogos.agencyId, set: values }).run();
}

export function readLogo(agencyId: number) {
  return getDb().select({ type: agencyLogos.type, data: agencyLogos.data }).from(agencyLogos).where(eq(agencyLogos.agencyId, agencyId)).get();
}
