import "server-only";
import { and, count, desc, eq, gt, gte, lt, sql, sum, type SQL } from "drizzle-orm";
import { PAGE_SIZE, type ChargeStatus, type PaymentMethod } from "@/lib/constants";
import { addMonths, formatMonth, today } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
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

export function listCharges(viewer: Viewer, options: { view: ChargeView; agencyId?: number; page?: number }) {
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
  const rows = db.select({
    id: charges.id, label: charges.label, amount: charges.amount, dueDate: charges.dueDate, cancelled: charges.cancelled,
    agencyId: charges.agencyId, agency: agencies.name, paid: paidAmount,
  }).from(charges).innerJoin(agencies, eq(agencies.id, charges.agencyId))
    .where(where).orderBy(desc(charges.dueDate), desc(charges.id))
    .limit(PAGE_SIZE).offset(((options.page ?? 1) - 1) * PAGE_SIZE).all();
  const total = db.select({ value: count() }).from(charges).where(where).get()?.value ?? 0;
  return { rows: rows.map((row) => ({ ...row, status: chargeStatus(row) })), total };
}

export function billingTotals(viewer: Viewer) {
  const db = getDb();
  const month = today().slice(0, 7);
  const open = and(scopeTo(viewer, charges.agencyId), eq(charges.cancelled, false), gt(charges.amount, paidAmount));
  const remaining = sql<number>`coalesce(sum(${charges.amount} - ${paidAmount}), 0)`;
  const due = db.select({ value: remaining }).from(charges).where(open).get()?.value ?? 0;
  const late = db.select({ value: remaining }).from(charges).where(and(open, lt(charges.dueDate, today()))).get()?.value ?? 0;
  const received = db.select({ value: sum(payments.amount).mapWith(Number) }).from(payments)
    .innerJoin(charges, eq(charges.id, payments.chargeId))
    .where(and(scopeTo(viewer, charges.agencyId), gte(payments.paidOn, `${month}-01`), lt(payments.paidOn, `${addMonths(month, 1)}-01`)))
    .get()?.value ?? 0;
  return { due, late, received };
}

export function getCharge(viewer: Viewer, id: number) {
  const charge = getDb().select({
    id: charges.id, label: charges.label, amount: charges.amount, dueDate: charges.dueDate, cancelled: charges.cancelled,
    agencyId: charges.agencyId, agency: agencies.name, paid: paidAmount,
  }).from(charges).innerJoin(agencies, eq(agencies.id, charges.agencyId))
    .where(and(eq(charges.id, id), scopeTo(viewer, charges.agencyId))).get();
  if (!charge) return null;
  const history = getDb().select().from(payments).where(eq(payments.chargeId, id)).orderBy(desc(payments.paidOn), desc(payments.id)).all();
  return { ...charge, status: chargeStatus(charge), history };
}

function assertClientAgency(db: DbOrTx, agencyId: number) {
  const agency = db.select({ isInternal: agencies.isInternal }).from(agencies).where(eq(agencies.id, agencyId)).get();
  if (!agency || agency.isInternal) throw new UserError("Choisissez une agence cliente.");
}

export function createCharge(input: { agencyId: number; label: string; amount: number; dueDate: string }) {
  if (input.amount <= 0) throw new UserError("Le montant doit être supérieur à zéro.");
  assertClientAgency(getDb(), input.agencyId);
  return getDb().insert(charges).values(input).returning({ id: charges.id }).get().id;
}

/** Un abonnement par agence active et par mois. Relancer la même opération n'ajoute rien. */
export function createMonthlyCharges(month: string) {
  return getDb().transaction((tx) => {
    const payers = tx.select().from(agencies)
      .where(and(eq(agencies.active, true), eq(agencies.isInternal, false), gt(agencies.monthlyFee, 0))).all();
    let created = 0;
    for (const agency of payers) {
      created += tx.insert(charges).values({
        agencyId: agency.id, label: `Abonnement ${formatMonth(month)}`, amount: agency.monthlyFee, dueDate: `${month}-05`, period: month,
      }).onConflictDoNothing().run().changes;
    }
    return { created, payers: payers.length };
  });
}

export function addPayment(input: { chargeId: number; amount: number; method: PaymentMethod; paidOn: string }) {
  getDb().transaction((tx) => {
    const charge = tx.select({ amount: charges.amount, cancelled: charges.cancelled, paid: paidAmount })
      .from(charges).where(eq(charges.id, input.chargeId)).get();
    if (!charge || charge.cancelled) throw new UserError("Cette échéance n'accepte plus de paiement.");
    if (input.amount <= 0) throw new UserError("Le montant doit être supérieur à zéro.");
    const remaining = charge.amount - charge.paid;
    if (input.amount > remaining) throw new UserError(`Il ne reste que ${formatMoney(remaining)} à payer.`);
    tx.insert(payments).values(input).run();
  });
}

export function deletePayment(id: number) {
  getDb().delete(payments).where(eq(payments.id, id)).run();
}

export function cancelCharge(id: number) {
  getDb().transaction((tx) => {
    if (tx.select({ id: payments.id }).from(payments).where(eq(payments.chargeId, id)).get()) {
      throw new UserError("Supprimez d'abord les paiements de cette échéance.");
    }
    tx.update(charges).set({ cancelled: true }).where(eq(charges.id, id)).run();
  });
}
