/** Les dates de rendez-vous sont des textes « AAAA-MM-JJ », sans fuseau horaire. */
export const TIME_ZONE = "Africa/Tunis";

const isoFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE });

export function toIsoDate(date: Date) {
  return isoFormatter.format(date);
}

export function today() {
  return toIsoDate(new Date());
}

const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function isValidIsoDate(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const date = parse(iso);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
}

export function addDays(iso: string, days: number) {
  const date = parse(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string) {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / 86_400_000);
}

export function addMonths(month: string, count: number) {
  const [year = 0, index = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index - 1 + count, 1)).toISOString().slice(0, 7);
}

/** Jours affichés par un calendrier mensuel, semaines complètes du lundi au dimanche. */
export function monthGrid(month: string) {
  const first = `${month}-01`;
  const start = addDays(first, -((parse(first).getUTCDay() + 6) % 7));
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const weeks = Math.ceil((daysBetween(start, last) + 1) / 7);
  return Array.from({ length: weeks * 7 }, (_, index) => addDays(start, index));
}
