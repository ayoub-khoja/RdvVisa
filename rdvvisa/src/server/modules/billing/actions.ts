"use server";

import { z } from "zod";
import { PAYMENT_METHOD, keysOf } from "@/lib/constants";
import { formatMonth, today } from "@/lib/dates";
import { protectedAction } from "@/server/action";
import { dateField, idField, moneyField, requiredText } from "@/server/fields";
import { addPayment, cancelCharge, createCharge, createMonthlyCharges, deletePayment } from "./service";

export const createChargeAction = protectedAction(
  "admin",
  z.object({ agencyId: idField, label: requiredText("Libellé"), amount: moneyField, dueDate: dateField }),
  (_viewer, input) => {
    createCharge(input);
    return { message: "Échéance ajoutée." };
  },
);

export const createMonthlyChargesAction = protectedAction("admin", z.object({}), () => {
  const month = today().slice(0, 7);
  const { created, payers } = createMonthlyCharges(month);
  if (!payers) return { message: "Aucune agence active n'a d'abonnement mensuel." };
  return { message: created ? `${created} abonnement(s) de ${formatMonth(month)} créé(s).` : `Les abonnements de ${formatMonth(month)} existent déjà.` };
});

export const addPaymentAction = protectedAction(
  "admin",
  z.object({ chargeId: idField, amount: moneyField, method: z.enum(keysOf(PAYMENT_METHOD)), paidOn: dateField }),
  (_viewer, input) => {
    addPayment(input);
    return { message: "Paiement enregistré." };
  },
);

export const deletePaymentAction = protectedAction("admin", z.object({ id: idField }), (_viewer, { id }) => {
  deletePayment(id);
  return { message: "Paiement supprimé." };
});

export const cancelChargeAction = protectedAction("admin", z.object({ id: idField }), (_viewer, { id }) => {
  cancelCharge(id);
  return { message: "Échéance annulée." };
});
