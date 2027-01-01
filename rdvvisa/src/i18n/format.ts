import { TIME_ZONE } from "@/lib/dates";
import type { Locale } from "./config";

/** Arabe de Tunisie : mois « جانفي, فيفري… » et chiffres 0 à 9. */
const INTL: Record<Locale, string> = { fr: "fr-FR", en: "en-GB", ar: "ar-TN-u-nu-latn" };
const CURRENCY: Record<Locale, string> = { fr: "DT", en: "DT", ar: "د.ت" };

const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);

function build(locale: Locale) {
  const date = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(INTL[locale], { timeZone: "UTC", ...options });
  // Les dates en chiffres et les montants s'écrivent en Tunisie comme en français, aussi en arabe.
  const digits = locale === "en" ? "en-GB" : "fr-FR";
  const shortDate = new Intl.DateTimeFormat(digits, { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
  const dateTime = new Intl.DateTimeFormat(digits, {
    timeZone: TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
  const clock = new Intl.DateTimeFormat(digits, { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" });
  const amount = new Intl.NumberFormat(digits, { minimumFractionDigits: 0, maximumFractionDigits: 3 });
  const longDate = date({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const monthYear = date({ month: "long", year: "numeric" });
  const monthShort = date({ month: "short" });
  const weekdayShort = date({ weekday: "short" });

  return {
    formatDate: (iso: string) => shortDate.format(parse(iso)),
    formatLongDate: (iso: string) => longDate.format(parse(iso)),
    formatMonth: (month: string) => monthYear.format(parse(`${month}-01`)),
    formatDateTime: (value: Date) => dateTime.format(value),
    formatClock: (value: Date) => clock.format(value),
    formatMoney: (millimes: number) => `${amount.format(millimes / 1000)} ${CURRENCY[locale]}`,
    dateParts: (iso: string) => ({
      day: String(parse(iso).getUTCDate()),
      month: monthShort.format(parse(iso)).replace(".", ""),
      weekday: weekdayShort.format(parse(iso)).replace(".", ""),
    }),
  };
}

export type Formatters = ReturnType<typeof build>;
const ready = new Map<Locale, Formatters>();

export function createFormatters(locale: Locale): Formatters {
  let formatters = ready.get(locale);
  if (!formatters) ready.set(locale, (formatters = build(locale)));
  return formatters;
}
