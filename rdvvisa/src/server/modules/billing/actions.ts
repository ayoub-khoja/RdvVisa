"use server";

import { z } from "zod";
import { PAYMENT_METHOD, keysOf } from "@/lib/constants";
import { today } from "@/lib/dates";
import { protectedAction } from "@/server/action";
import { dateField, idField, moneyField, requiredText } from "@/server/fields";
import { addPayment, cancelCharge, createCharge, createMonthlyCharges, deletePayment } from "./service";

export const createChargeAction = protectedAction(
  "admin",
  z.object({ agencyId: idField, label: requiredText("Libellé"), amount: moneyField, dueDate: dateField }),
  async (_viewer, input) => {
    await createCharge(input);
    return { message: "Échéance ajoutée." };
  },
);

export const createMonthlyChargesAction = protectedAction("admin", z.object({}), async () => {
  const month = today().slice(0, 7);
  const { created, payers } = await createMonthlyCharges(month);
  if (!payers) return { message: "Aucune agence active n'a d'abonnement mensuel." };
  return created
    ? { message: "{count} abonnement(s) de {month} créé(s).", params: { count: created, month: { month } } }
    : { message: "Les abonnements de {month} existent déjà.", params: { month: { month } } };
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
