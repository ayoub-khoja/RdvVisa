/** Les montants sont stockés en millimes (1 DT = 1000) pour éviter les erreurs d'arrondi. */
const formatter = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 3 });

export const formatMoney = (millimes: number) => `${formatter.format(millimes / 1000)} DT`;

export const toDinars = (millimes: number) => String(millimes / 1000);

/** Accepte « 50 », « 50,5 » ou « 1 250.500 ». Renvoie null si le texte n'est pas un montant. */
export function parseMoney(text: string) {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d{1,9}(\.\d{1,3})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 1000);
}
