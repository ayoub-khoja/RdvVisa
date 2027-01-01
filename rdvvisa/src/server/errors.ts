import { DEFAULT_LOCALE } from "@/i18n/config";
import { createI18n, type Message, type Params } from "@/i18n/translate";

/** Erreur attendue, destinée à la personne connectée. `message` est en français ; `runAction` l'affiche dans la langue choisie. */
export class UserError extends Error {
  constructor(readonly text: Message, readonly params?: Params) {
    super(createI18n(DEFAULT_LOCALE, null).t(text, params));
  }
}
