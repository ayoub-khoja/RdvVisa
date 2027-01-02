import type { PassportCode } from "./mrz";

export type PassportDetails = Omit<PassportCode, "nameCut"> & { birthPlace: string; issueDate: string };

/** Ordre des cases, comme sur les formulaires de visa. */
export const PASSPORT_FIELDS = [
  "surname", "givenNames", "birthDate", "birthPlace", "sex", "nationality", "number", "issueDate", "expiryDate", "nationalId",
] as const satisfies (keyof PassportDetails)[];

export type PassportField = (typeof PASSPORT_FIELDS)[number];

export const passportName = ({ givenNames, surname }: Pick<PassportDetails, "givenNames" | "surname">) => `${givenNames} ${surname}`.trim();

/** La France demande un passeport valable encore 3 mois après la sortie de l'espace Schengen : on prévient avec de l'avance. */
export const EXPIRY_WARNING_DAYS = 180;
