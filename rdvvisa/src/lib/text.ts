/** Minuscules, sans accents ni ponctuation : sert à la recherche et à la reconnaissance des noms. */
export function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}@.]+/gu, " ")
    .trim();
}

/** Référence comparable : « tun-12 34 » et « TUN1234 » deviennent identiques. */
export function normalizeReference(text: string) {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
