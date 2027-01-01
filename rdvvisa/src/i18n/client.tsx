"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, type Locale } from "./config";
import { createI18n, type I18n, type Messages } from "./translate";

const I18nContext = createContext<I18n>(createI18n(DEFAULT_LOCALE, null));
export const useI18n = () => useContext(I18nContext);

/** Donne la langue et ses textes aux composants du navigateur. */
export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Messages | null; children: ReactNode }) {
  const i18n = useMemo(() => createI18n(locale, messages), [locale, messages]);
  return <I18nContext value={i18n}>{children}</I18nContext>;
}
