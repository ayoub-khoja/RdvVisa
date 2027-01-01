import type { StaticImageData } from "next/image";
import type { Locale } from "@/i18n/config";
import ar from "./ar.webp";
import arPhone from "./ar-mobile.webp";
import en from "./en.webp";
import enPhone from "./en-mobile.webp";
import fr from "./fr.webp";
import frPhone from "./fr-mobile.webp";

/** Vrais écrans de l'espace agence, un par langue. */
export const AGENCY_SCREENS: Record<Locale, { desktop: StaticImageData; phone: StaticImageData }> = {
  fr: { desktop: fr, phone: frPhone }, en: { desktop: en, phone: enPhone }, ar: { desktop: ar, phone: arPhone },
};
