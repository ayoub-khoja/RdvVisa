import "server-only";
import { and, asc, count, desc, eq, gt, gte, lt, sql, sum, type SQL } from "drizzle-orm";
import { PAGE_SIZE, type ChargeStatus, type PaymentMethod } from "@/lib/constants";
import { createFormatters } from "@/i18n/format";
import { addMonths, today } from "@/lib/dates";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb, type DbOrTx } from "@/server/db";
import { agencies, charges, payments } from "@/server/db/schema";
import { UserError } from "@/server/errors";

export function chargeStatus(charge: { amount: number; paid: number; dueDate: string; cancelled: boolean }, now = today()): ChargeStatus {
  if (charge.cancelled) return "cancelled";
  if (charge.paid >= charge.amount) return "paid";
  if (charge.dueDate < now) return "late";
  return charge.paid > 0 ? "partial" : "due";
}

// Noms écrits en toutes lettres : Drizzle retire le nom de table quand la requête n'a pas de jointure,
// et « id » désignerait alors le paiement au lieu de l'échéance.
const paidAmount = sql<number>`coalesce((select sum(p.amount) from payments p where p.charge_id = charges.id), 0)`;

export type ChargeView = "open" | "late" | "paid" | "all";

export async function listCharges(viewer: Viewer, options: { view: ChargeView; agencyId?: number; page?: number }) {
  const db = getDb();
  const open = and(eq(charges.cancelled, false), gt(charges.amount, paidAmount));
  const views: Record<ChargeView, SQL | undefined> = {
    open,
    late: and(open, lt(charges.dueDate, today())),
    paid: and(eq(charges.cancelled, false), sql`${charges.amount} <= ${paidAmount}`),
    all: undefined,
  };
  const where = and(
    scopeTo(viewer, charges.agencyId),
    options.agencyId ? eq(charges.agencyId, options.agencyId) : undefined,
    views[options.view],
  );
  const rows = await db.select({
    id: charges.id, label: charges.label, amount: charges.amount, dueDate: charges.dueDate, cancelled: charges.cancelled,
    agencyId: charges.agencyId, agency: agencies.name, paid: paidAmount,
  }).from(charges).innerJoin(agencies, eq(agencies.id, charges.agencyId))
    .where(where).orderBy(desc(charges.dueDate), desc(charges.id))
    .limit(PAGE_SIZE).offset(((options.page ?? 1) - 1) * PAGE_SIZE).all();
  const total = (await db.select({ value: count() }).from(charges).where(where).get())?.value ?? 0;
  return { rows: rows.map((row) => ({ ...row, status: chargeStatus(row) })), total };
}

export async function billingTotals(viewer: Viewer) {
  const db = getDb();
  const month = today().slice(0, 7);
  const open = and(scopeTo(viewer, charges.agencyId), eq(charges.cancelled, false), gt(charges.amount, paidAmount));
  const remaining = sql<number>`coalesce(sum(${charges.amount} - ${paidAmount}), 0)`;
  const due = (await db.select({ value: remaining }).from(charges).where(open).get())?.value ?? 0;
  const late = (await db.select({ value: remaining }).from(charges).where(and(open, lt(charges.dueDate, today()))).get())?.value ?? 0;
  const received = (await db.select({ value: sum(payments.amount).mapWith(Number) }).from(payments)
    .innerJoin(charges, eq(charges.id, payments.chargeId))
    .where(and(scopeTo(viewer, charges.agencyId), gte(payments.paidOn, `${month}-01`), lt(payments.paidOn, `${addMonths(month, 1)}-01`)))
    .get())?.value ?? 0;
  return { due, late, received };
}

/** Reste à payer de chaque agence, pour la vue d'ensemble de l'administrateur. */
export async function dueByAgency() {
  const rows = await getDb().select({ agencyId: charges.agencyId, due: sql<number>`sum(${charges.amount} - ${paidAmount})` }).from(charges)
    .where(and(eq(charges.cancelled, false), gt(charges.amount, paidAmount))).groupBy(charges.agencyId).all();
  return new Map(rows.map((row) => [row.agencyId, row.due]));
}

/** Prochaine échéance à régler, la plus ancienne d'abord. */
export function nextCharge(viewer: Viewer) {
  return getDb().select({ id: charges.id, label: charges.label, dueDate: charges.dueDate }).from(charges)
    .where(and(scopeTo(viewer, charges.agencyId), eq(charges.cancelled, false), gt(charges.amount, paidAmount)))
    .orderBy(asc(charges.dueDate), asc(charges.id)).limit(1).get();
}

export async function getCharge(viewer: Viewer, id: number) {
  const charge = await getDb().select({
    id: charges.id, label: charges.label, amount: charges.amount, dueDate: charges.dueDate, cancelled: charges.cancelled,
    agencyId: charges.agencyId, agency: agencies.name, paid: paidAmount,
  }).from(charges).innerJoin(agencies, eq(agencies.id, charges.agencyId))
    .where(and(eq(charges.id, id), scopeTo(viewer, charges.agencyId))).get();
  if (!charge) return null;
  const history = await getDb().select().from(payments).where(eq(payments.chargeId, id)).orderBy(desc(payments.paidOn), desc(payments.id)).all();
  return { ...charge, status: chargeStatus(charge), history };
}

async function assertClientAgency(db: DbOrTx, agencyId: number) {
  const agency = await db.select({ isInternal: agencies.isInternal }).from(agencies).where(eq(agencies.id, agencyId)).get();
  if (!agency || agency.isInternal) throw new UserError("Choisissez une agence cliente.");
}

export async function createCharge(input: { agencyId: number; label: string; amount: number; dueDate: string }) {
  if (input.amount <= 0) throw new UserError("Le montant doit être supérieur à zéro.");
  await assertClientAgency(getDb(), input.agencyId);
  return (await getDb().insert(charges).values(input).returning({ id: charges.id }).get()).id;
}

/** Un abonnement par agence active et par mois. Relancer la même opération n'ajoute rien. Libellé en français dans la base, traduit à l'affichage. */
export function createMonthlyCharges(month: string) {
  return getDb().transaction(async (tx) => {
    const payers = await tx.select().from(agencies)
      .where(and(eq(agencies.active, true), eq(agencies.isInternal, false), gt(agencies.monthlyFee, 0))).all();
    let created = 0;
    for (const agency of payers) {
      created += (await tx.insert(charges).values({
        agencyId: agency.id, label: `Abonnement ${createFormatters("fr").formatMonth(month)}`, amount: agency.monthlyFee, dueDate: `${month}-05`, period: month,
      }).onConflictDoNothing().run()).rowsAffected;
    }
    return { created, payers: payers.length };
  });
}

export async function addPayment(input: { chargeId: number; amount: number; method: PaymentMethod; paidOn: string }) {
  await getDb().transaction(async (tx) => {
    const charge = await tx.select({ amount: charges.amount, cancelled: charges.cancelled, paid: paidAmount })
      .from(charges).where(eq(charges.id, input.chargeId)).get();
    if (!charge || charge.cancelled) throw new UserError("Cette échéance n'accepte plus de paiement.");
    if (input.amount <= 0) throw new UserError("Le montant doit être supérieur à zéro.");
    const remaining = charge.amount - charge.paid;
    if (input.amount > remaining) throw new UserError("Il ne reste que {amount} à payer.", { amount: { money: remaining } });
    await tx.insert(payments).values(input).run();
  });
}

export async function deletePayment(id: number) {
  await getDb().delete(payments).where(eq(payments.id, id)).run();
}

export async function cancelCharge(id: number) {
  await getDb().transaction(async (tx) => {
    if (await tx.select({ id: payments.id }).from(payments).where(eq(payments.chargeId, id)).get()) {
      throw new UserError("Supprimez d'abord les paiements de cette échéance.");
    }
    await tx.update(charges).set({ cancelled: true }).where(eq(charges.id, id)).run();
  });
}
