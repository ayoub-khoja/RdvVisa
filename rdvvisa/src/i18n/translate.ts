import type { Locale } from "./config";
import { createFormatters } from "./format";
import type { en } from "./messages/en";

/** Chaque texte du site, en français. Un texte sans traduction est refusé à la compilation. */
export type Message = keyof typeof en;
export type Messages = Record<Message, string>;

/** Valeur insérée dans un texte. Montants, dates, heures et textes sont écrits dans la langue de la personne qui lit. */
export type Param = string | number | { money: number } | { month: string } | { day: string } | { clock: Date } | { moment: Date } | { text: Message; params?: Params };
export type Params = Record<string, Param | undefined>;

/** Vérifie un texte écrit loin de son affichage, par exemple dans une règle de formulaire. */
export const msg = (message: Message) => message;

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** `messages` est vide pour le français : le texte du code est affiché tel quel. */
export function createI18n(locale: Locale, messages: Messages | null) {
  const formatters = createFormatters(locale);

  function fill(text: string, params?: Params): string {
    if (!params) return text;
    return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
      const value = params[name];
      if (value === undefined) return whole;
      if (typeof value !== "object") return String(value);
      if ("money" in value) return formatters.formatMoney(value.money);
      if ("month" in value) return formatters.formatMonth(value.month);
      if ("day" in value) return formatters.formatDate(value.day);
      if ("clock" in value) return formatters.formatClock(value.clock);
      if ("moment" in value) return formatters.formatDateTime(value.moment);
      return t(value.text, value.params);
    });
  }

  const t = (message: Message, params?: Params): string => fill(messages?.[message] ?? message, params);

  /** Texte venu de la base : traduit si RdvVisa l'a écrit lui-même, laissé tel quel si une personne l'a saisi. */
  function stored(text: string) {
    const [, yearly, name = "", year] = /^Abonnement (annuel )?(\S+) (\d{4})$/.exec(text) ?? [];
    const month = MONTHS.indexOf(name) + 1;
    if (month) return t(yearly ? "Abonnement annuel {month}" : "Abonnement {month}", { month: { month: `${year}-${String(month).padStart(2, "0")}` } });
    return messages && Object.hasOwn(messages, text) ? messages[text as Message] : text;
  }

  /** Erreur d'un champ : texte complet, ou « Nom du champ : problème ». Les textes internes de Zod ne sortent jamais. */
  function issue(text: string) {
    const [label = "", problem] = text.split(" : ");
    if (problem === "champ obligatoire.") return t("{label} : champ obligatoire.", { label: stored(label) });
    if (problem === "trop long.") return t("{label} : trop long.", { label: stored(label) });
    return stored(text);
  }

  return { locale, t, stored, issue, ...formatters };
}

export type I18n = ReturnType<typeof createI18n>;
