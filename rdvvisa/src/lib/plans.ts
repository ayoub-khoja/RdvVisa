/** Tarif en millimes. Le prix de l'année se calcule toujours : il ne peut pas contredire le mois et la remise. */
export type Prices = { monthly: number; yearlyDiscount: number };

export const yearlyPrice = ({ monthly, yearlyDiscount }: Prices) => monthly * 12 - yearlyDiscount;
