import { z } from "zod";
import { msg, type Message } from "@/i18n/translate";
import { isValidIsoDate } from "@/lib/dates";
import { parseMoney } from "@/lib/money";

/** Briques de validation partagées par tous les formulaires. */
export const requiredText = (label: Message, max = 200) =>
  z.string({ error: `${label} : champ obligatoire.` }).trim().min(1, `${label} : champ obligatoire.`).max(max, `${label} : trop long.`);

export const optionalText = (max = 200) => z.string().trim().max(max, msg("Texte trop long.")).default("");

export const idField = z.coerce.number().int().positive();

export const optionalId = z
  .union([z.literal("").transform(() => null), idField])
  .nullish()
  .transform((value) => value ?? null);

export const emailField = z.string().trim().toLowerCase().pipe(z.email(msg("Adresse email non valide.")));

export const passwordField = z.string().min(10, msg("Le mot de passe doit avoir au moins 10 caractères.")).max(200);

export const dateField = z.string().refine(isValidIsoDate, msg("Date non valide."));

export const optionalDate = z
  .union([z.literal("").transform(() => null), dateField])
  .nullish()
  .transform((value) => value ?? null);

export const timeField = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, msg("Heure non valide.")).default("");

/** Tarif commun ou accès gratuit. */
export const billedField = z.enum(["yes", "no"]).transform((value) => value === "yes");

export const moneyField = z.string().transform((value, context) => {
  const amount = parseMoney(value);
  if (amount === null) context.addIssue({ code: "custom", message: msg("Montant non valide.") });
  return amount ?? 0;
});
