import type { Message } from "@/i18n/translate";
import type { PassportField } from "@/lib/passport";

export const PASSPORT_LABELS: Record<PassportField, Message> = {
  surname: "Nom de famille", givenNames: "Prénoms", birthDate: "Date de naissance", birthPlace: "Lieu de naissance", sex: "Sexe",
  nationality: "Nationalité", number: "Numéro du passeport", issueDate: "Date de délivrance", expiryDate: "Date d'expiration", nationalId: "Numéro d'identité",
};
