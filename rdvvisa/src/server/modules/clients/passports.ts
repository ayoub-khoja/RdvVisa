import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { msg } from "@/i18n/translate";
import { PASSPORT_FIELDS, type PassportDetails } from "@/lib/passport";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { clientPassports, clients } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { dateField, optionalText, requiredText } from "@/server/fields";
import { decrypt, decryptBytes, encrypt } from "@/server/secrets";
import { getOwnedClient } from "./service";

const MAX_PHOTO = 2 * 1024 * 1024;
const upper = (text: string) => text.toUpperCase();

/** Photo réduite par le navigateur. Le type est vérifié dans le contenu, jamais cru sur parole. */
const photoField = z.string().max(MAX_PHOTO * 1.4, msg("Photo trop lourde.")).default("").transform((value, context) => {
  if (!value) return null;
  const bytes = Buffer.from(value.replace(/^data:image\/jpeg;base64,/, ""), "base64");
  if (bytes.length > MAX_PHOTO || !bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    context.addIssue({ code: "custom", message: msg("Choisissez une photo du passeport.") });
    return null;
  }
  return bytes;
});

export const passportFields = {
  surname: requiredText("Nom de famille", 100).transform(upper),
  givenNames: requiredText("Prénoms", 100).transform(upper),
  number: requiredText("Numéro du passeport", 20).transform((text) => upper(text).replace(/\s/g, "")),
  nationality: optionalText(40).transform(upper),
  sex: z.enum(["M", "F", ""]).default(""),
  birthDate: dateField,
  expiryDate: dateField,
  birthPlace: optionalText(100).transform(upper),
  issueDate: z.union([z.literal(""), dateField]).default(""),
  nationalId: optionalText(20).transform(upper),
  photo: photoField,
  checked: z.literal("on", { error: msg("Comparez avec le passeport, puis cochez la case.") }),
};

export type PassportInput = { photo: Buffer | null; details: PassportDetails };

/** Range les cases du formulaire : la photo d'un côté, les informations de l'autre. */
export function toPassport({ photo, ...fields }: z.output<z.ZodObject<typeof passportFields>>): PassportInput {
  return { photo, details: Object.fromEntries(PASSPORT_FIELDS.map((name) => [name, fields[name]])) as PassportDetails };
}

export async function addPassport(viewer: Viewer, clientId: number, { details, photo }: PassportInput) {
  const db = getDb();
  await getOwnedClient(db, viewer, clientId);
  await db.insert(clientPassports).values({ clientId, details: encrypt(JSON.stringify(details)), photo: photo ? encrypt(photo) : "" }).run();
}

async function getOwnedPassport(viewer: Viewer, id: number) {
  const row = await getDb().select({ id: clientPassports.id, clientId: clientPassports.clientId, photo: clientPassports.photo }).from(clientPassports)
    .innerJoin(clients, eq(clients.id, clientPassports.clientId))
    .where(and(eq(clientPassports.id, id), scopeTo(viewer, clients.agencyId))).get();
  if (!row) throw new UserError("Passeport introuvable.");
  return row;
}

/** Corrige les informations. La photo ne change pas : un autre passeport s'ajoute, l'ancien reste. */
export async function updatePassport(viewer: Viewer, id: number, details: PassportDetails) {
  await getOwnedPassport(viewer, id);
  await getDb().update(clientPassports).set({ details: encrypt(JSON.stringify(details)) }).where(eq(clientPassports.id, id)).run();
}

export async function deletePassport(viewer: Viewer, id: number) {
  await getOwnedPassport(viewer, id);
  await getDb().delete(clientPassports).where(eq(clientPassports.id, id)).run();
}

export type ClientPassport = { id: number; createdAt: Date; hasPhoto: boolean; details: PassportDetails | null };

/** Du plus récent au plus ancien, sans les photos. Illisible (`details` vide) si la clé du serveur a changé. */
export async function listPassports(viewer: Viewer, clientId: number): Promise<ClientPassport[]> {
  const db = getDb();
  await getOwnedClient(db, viewer, clientId);
  const rows = await db.select({ id: clientPassports.id, createdAt: clientPassports.createdAt, details: clientPassports.details, hasPhoto: sql<number>`${clientPassports.photo} <> ''` })
    .from(clientPassports).where(eq(clientPassports.clientId, clientId)).orderBy(desc(clientPassports.id)).all();
  return rows.map(({ details, hasPhoto, ...row }) => {
    try {
      return { ...row, hasPhoto: Boolean(hasPhoto), details: JSON.parse(decrypt(details)) as PassportDetails };
    } catch {
      return { ...row, hasPhoto: false, details: null };
    }
  });
}

export async function readPassportPhoto(viewer: Viewer, id: number) {
  const { photo } = await getOwnedPassport(viewer, id);
  return photo ? decryptBytes(photo) : null;
}
