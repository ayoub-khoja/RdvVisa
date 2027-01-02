import { normalize } from "./text";

const words = (name: string) => normalize(name).split(" ").filter(Boolean);

/** Compare un nom avec celui du passeport, mot par mot : l'ordre, les accents et les majuscules ne comptent pas. `stranger` : aucun mot en commun. */
export function compareNames(typed: string, passport: string) {
  const extra = words(typed);
  const expected = words(passport);
  const missing = expected.filter((word) => {
    const at = extra.indexOf(word);
    if (at >= 0) extra.splice(at, 1);
    return at < 0;
  });
  const upper = (list: string[]) => list.map((word) => word.toUpperCase());
  return { same: !missing.length && !extra.length, stranger: missing.length === expected.length, missing: upper(missing), extra: upper(extra) };
}
