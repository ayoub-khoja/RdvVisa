/** Langues du site. Le français est la langue par défaut, et celle des textes écrits dans le code. */
export const LANGUAGES = {
  fr: { name: "Français", short: "FR", dir: "ltr" },
  en: { name: "English", short: "EN", dir: "ltr" },
  ar: { name: "العربية", short: "ع", dir: "rtl" },
} as const;

export type Locale = keyof typeof LANGUAGES;
export const DEFAULT_LOCALE: Locale = "fr";
export const LOCALE_COOKIE = "langue";

export const isLocale = (value: unknown): value is Locale => typeof value === "string" && Object.hasOwn(LANGUAGES, value);
