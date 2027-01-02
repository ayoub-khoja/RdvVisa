"use server";

import { z } from "zod";
import { PAYMENT_METHOD, PLAN, keysOf } from "@/lib/constants";
import { today } from "@/lib/dates";
import { protectedAction } from "@/server/action";
import { dateField, idField, moneyField, requiredText } from "@/server/fields";
import { UserError } from "@/server/errors";
import { choosePlan, createSubscriptionCharges, setPrices } from "./plans";
import { addPayment, cancelCharge, createCharge, deletePayment, setChargeAmount } from "./service";

export const createChargeAction = protectedAction(
  "admin",
  z.object({ agencyId: idField, label: requiredText("Libellé"), amount: moneyField, dueDate: dateField }),
  async (_viewer, input) => {
    await createCharge(input);
    return { message: "Échéance ajoutée." };
  },
);

export const createSubscriptionChargesAction = protectedAction("admin", z.object({}), async () => {
  const month = today().slice(0, 7);
  const { created, payers } = await createSubscriptionCharges(month);
  if (!payers) return { message: "Aucune agence active ne paie d'abonnement." };
  return created
    ? { message: "{count} abonnement(s) de {month} créé(s).", params: { count: created, month: { month } } }
    : { message: "Les abonnements de {month} existent déjà.", params: { month: { month } } };
});

export const setPricesAction = protectedAction("admin", z.object({ monthly: moneyField, yearlyDiscount: moneyField }), async (_viewer, prices) => {
  await setPrices(prices);
  return { message: "Tarifs enregistrés." };
});

/** `amount` est le prix affiché à l'agence : elle ne doit jamais s'engager sur un autre. */
export const choosePlanAction = protectedAction("user", z.object({ plan: z.enum(keysOf(PLAN)), amount: idField }), async (viewer, { plan, amount }) => {
  if (viewer.role !== "agency") throw new UserError("Action réservée aux agences.");
  return { message: await choosePlan(viewer.agencyId, plan, amount) };
});

export const setChargeAmountAction = protectedAction("admin", z.object({ id: idField, amount: moneyField }), async (_viewer, { id, amount }) => {
  await setChargeAmount(id, amount);
  return { message: "Montant modifié." };
});

export const addPaymentAction = protectedAction(
  "admin",
  z.object({ chargeId: idField, amount: moneyField, method: z.enum(keysOf(PAYMENT_METHOD)), paidOn: dateField }),
  async (_viewer, input) => {
    await addPayment(input);
    return { message: "Paiement enregistré." };
  },
);

export const deletePaymentAction = protectedAction("admin", z.object({ id: idField }), async (_viewer, { id }) => {
  await deletePayment(id);
  return { message: "Paiement supprimé." };
});

export const cancelChargeAction = protectedAction("admin", z.object({ id: idField }), async (_viewer, { id }) => {
  await cancelCharge(id);
  return { message: "Échéance annulée." };
});
