import "server-only";
import { and, eq, gt, isNotNull } from "drizzle-orm";
import { createFormatters } from "@/i18n/format";
import type { Message } from "@/i18n/translate";
import { DEFAULT_PRICES, type Plan } from "@/lib/constants";
import { addDays, addMonths, today } from "@/lib/dates";
import { yearlyPrice, type Prices } from "@/lib/plans";
import { getDb, type DbOrTx } from "@/server/db";
import { agencies, charges, planPrices, subscriptions } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { chargeStatus, paidAmount } from "./service";

const ID = 1;
/** Jours laissés pour régler une année choisie en cours de mois. */
const DAYS_TO_PAY = 7;

export async function getPrices(db: DbOrTx = getDb()): Promise<Prices> {
  const row = await db.select({ monthly: planPrices.monthly, yearlyDiscount: planPrices.yearlyDiscount }).from(planPrices).where(eq(planPrices.id, ID)).get();
  return row ?? DEFAULT_PRICES;
}

/** Vaut pour les prochaines échéances : celles qui existent gardent leur montant. */
export async function setPrices(prices: Prices) {
  if (prices.monthly <= 0) throw new UserError("Le montant doit être supérieur à zéro.");
  if (yearlyPrice(prices) <= 0) throw new UserError("La remise doit être plus petite que le prix de douze mois.");
  await getDb().insert(planPrices).values({ id: ID, ...prices }).onConflictDoUpdate({ target: planPrices.id, set: prices }).run();
}

/** Premier et dernier mois d'une période « AAAA-MM » ou « AAAA-MM/12 ». */
function readPeriod(period: string) {
  const from = period.slice(0, 7);
  const isYear = period.endsWith("/12");
  return { from, to: isYear ? addMonths(from, 11) : from, isYear };
}

/** Périodes d'abonnement d'une agence qui couvrent `month` ou un mois suivant, dans l'ordre. */
async function periodsFrom(db: DbOrTx, agencyId: number, month: string) {
  const rows = await db.select({ id: charges.id, period: charges.period, amount: charges.amount, dueDate: charges.dueDate, cancelled: charges.cancelled, paid: paidAmount })
    .from(charges).where(and(eq(charges.agencyId, agencyId), eq(charges.cancelled, false), isNotNull(charges.period))).all();
  return rows.map((row) => ({ ...row, ...readPeriod(row.period!) })).filter((row) => row.to >= month).sort((a, b) => a.from.localeCompare(b.from));
}

const isCovered = (periods: { from: string; to: string }[], month: string) => periods.some((period) => period.from <= month && month <= period.to);

/** Ajoute l'échéance d'un mois ou d'une année. Libellé en français dans la base, traduit à l'affichage. */
async function addPeriod(db: DbOrTx, agencyId: number, plan: Plan, month: string, prices: Prices, options: { dueDate?: string; revive?: boolean } = {}) {
  const name = createFormatters("fr").formatMonth(month);
  const charge = {
    label: plan === "year" ? `Abonnement annuel ${name}` : `Abonnement ${name}`,
    amount: plan === "year" ? yearlyPrice(prices) : prices.monthly,
    dueDate: options.dueDate ?? `${month}-05`, cancelled: false,
  };
  const insert = db.insert(charges).values({ agencyId, period: plan === "year" ? `${month}/12` : month, ...charge });
  // Une échéance annulée par l'administrateur le reste, sauf si l'agence vient de la choisir à nouveau.
  const result = await (options.revive
    ? insert.onConflictDoUpdate({ target: [charges.agencyId, charges.period], set: charge, setWhere: eq(charges.cancelled, true) })
    : insert.onConflictDoNothing()).run();
  return result.rowsAffected;
}

/** L'échéance du mois, ou de l'année qui commence, pour chaque agence active pas encore couverte. Relancer n'ajoute rien. */
export function createSubscriptionCharges(month: string) {
  return getDb().transaction(async (tx) => {
    const prices = await getPrices(tx);
    const payers = await tx.select({ id: agencies.id, plan: subscriptions.plan }).from(agencies).leftJoin(subscriptions, eq(subscriptions.agencyId, agencies.id))
      .where(and(eq(agencies.active, true), eq(agencies.isInternal, false), gt(agencies.monthlyFee, 0))).all();
    let created = 0;
    for (const agency of payers) {
      if (isCovered(await periodsFrom(tx, agency.id, month), month)) continue;
      created += await addPeriod(tx, agency.id, agency.plan ?? "month", month, prices);
    }
    return { created, payers: payers.length };
  });
}

/** Offre d'une agence et période en cours, pour sa page Abonnement. */
export async function getSubscription(agencyId: number) {
  const db = getDb();
  const agency = await db.select({ fee: agencies.monthlyFee, plan: subscriptions.plan }).from(agencies)
    .leftJoin(subscriptions, eq(subscriptions.agencyId, agencies.id)).where(eq(agencies.id, agencyId)).get();
  const month = today().slice(0, 7);
  const periods = await periodsFrom(db, agencyId, month);
  const year = periods.find((period) => period.isYear);
  const current = year ?? periods[0];
  return {
    isFree: !agency?.fee,
    plan: agency?.plan ?? "month" as Plan,
    current: current ? { ...current, status: chargeStatus(current), firstDay: `${current.from}-01`, lastDay: addDays(`${addMonths(current.to, 1)}-01`, -1) } : null,
  };
}

/** L'agence choisit son offre. Une seule échéance couvre chaque mois ; ce qui est déjà payé n'est jamais touché. */
export function choosePlan(agencyId: number, plan: Plan, shownAmount: number): Promise<Message> {
  return getDb().transaction(async (tx) => {
    const agency = await tx.select({ fee: agencies.monthlyFee, isInternal: agencies.isInternal }).from(agencies).where(eq(agencies.id, agencyId)).get();
    if (!agency?.fee || agency.isInternal) throw new UserError("Votre accès est gratuit : il n'y a rien à choisir.");
    const prices = await getPrices(tx);
    if (shownAmount !== (plan === "year" ? yearlyPrice(prices) : prices.monthly)) throw new UserError("Le tarif vient de changer. Rechargez la page avant de choisir.");

    const now = today();
    const month = now.slice(0, 7);
    let periods = await periodsFrom(tx, agencyId, month);
    const cancel = async (id: number) => {
      await tx.update(charges).set({ cancelled: true }).where(eq(charges.id, id)).run();
      periods = periods.filter((period) => period.id !== id);
    };
    const save = () => tx.insert(subscriptions).values({ agencyId, plan }).onConflictDoUpdate({ target: subscriptions.agencyId, set: { plan } }).run();
    const year = periods.find((period) => period.isYear);

    if (plan === "year") {
      await save();
      if (year) return "Offre annuelle choisie.";
      // Le mois en cours pas encore payé est remplacé : l'agence ne paie pas deux fois.
      const unpaid = periods.find((period) => period.from === month && period.paid === 0);
      if (unpaid) await cancel(unpaid.id);
      let start = month;
      while (isCovered(periods, start)) start = addMonths(start, 1);
      const soon = addDays(now, DAYS_TO_PAY);
      const due = `${start}-05`;
      await addPeriod(tx, agencyId, "year", start, prices, { dueDate: due > soon ? due : soon, revive: true });
      return "Offre annuelle choisie. L'échéance est ajoutée ci-dessous.";
    }

    if (year && year.paid > 0) {
      await save();
      return "Votre offre passera au mois à la fin de l'année en cours.";
    }
    if (year && year.from < month) throw new UserError("Votre année a déjà commencé. Écrivez-nous pour changer d'offre.");
    if (year) await cancel(year.id);
    await save();
    if (!isCovered(periods, month)) await addPeriod(tx, agencyId, "month", month, prices, { dueDate: [`${month}-05`, now].sort()[1], revive: !!year });
    return "Offre mensuelle choisie.";
  });
}
