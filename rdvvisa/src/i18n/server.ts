import "server-only";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { cache } from "react";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./config";
import { ar } from "./messages/ar";
import { en } from "./messages/en";
import { createI18n, type Message, type Messages } from "./translate";

const MESSAGES: Record<Locale, Messages | null> = { fr: null, en, ar };
export const messagesOf = (locale: Locale) => MESSAGES[locale];

/** Langue choisie par la personne, le français sinon. Lue une seule fois par page. */
export const getI18n = cache(async () => {
  const chosen = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = isLocale(chosen) ? chosen : DEFAULT_LOCALE;
  return createI18n(locale, messagesOf(locale));
});

/** Titre d'onglet traduit : `export const generateMetadata = pageTitle("Clients")`. */
export const pageTitle = (title: Message, description?: Message) => async (): Promise<Metadata> => {
  const { t } = await getI18n();
  return { title: t(title), ...(description && { description: t(description) }) };
};
