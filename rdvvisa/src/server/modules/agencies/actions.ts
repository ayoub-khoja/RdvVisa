"use server";

import { z } from "zod";
import { protectedAction } from "@/server/action";
import { emailField, idField, moneyField, optionalText, requiredText } from "@/server/fields";
import { approveRequest, refuseRequest } from "./requests";
import { createAgency, createAgencyUser, resetUserPassword, setAgencyActive, setUserActive, updateAgency } from "./service";

const agencyFields = {
  name: requiredText("Nom de l'agence"),
  contactName: optionalText(),
  phone: optionalText(60),
  city: optionalText(100),
  monthlyFee: moneyField,
};
const toggle = z.object({ id: idField, active: z.enum(["true", "false"]) });

export const createAgencyAction = protectedAction(
  "admin",
  z.object({ ...agencyFields, contactName: requiredText("Responsable"), email: emailField }),
  async (_viewer, { email, ...agency }) => {
    const { password } = await createAgency(agency, { name: agency.contactName, email });
    return { message: `${agency.name} est créée.`, credentials: { email, password } };
  },
);

export const approveRequestAction = protectedAction("admin", z.object({ id: idField, monthlyFee: moneyField }), async (_viewer, { id, monthlyFee }) => {
  const agency = await approveRequest(id, monthlyFee);
  return { message: `${agency.name} est validée. Prévenez-la : elle peut se connecter.` };
});

export const refuseRequestAction = protectedAction("admin", z.object({ id: idField }), async (_viewer, { id }) => {
  await refuseRequest(id);
  return { message: "Demande refusée et supprimée." };
});

export const updateAgencyAction = protectedAction(
  "admin",
  z.object({ ...agencyFields, id: idField }),
  async (_viewer, { id, ...agency }) => {
    await updateAgency(id, agency);
    return { message: "Agence enregistrée." };
  },
);

export const setAgencyActiveAction = protectedAction("admin", toggle, async (_viewer, { id, active }) => {
  await setAgencyActive(id, active === "true");
  return { message: active === "true" ? "Agence réactivée." : "Agence suspendue : ses comptes sont déconnectés." };
});

export const createUserAction = protectedAction(
  "admin",
  z.object({ agencyId: idField, name: requiredText("Nom"), email: emailField }),
  async (_viewer, { agencyId, ...account }) => {
    const password = await createAgencyUser(agencyId, account);
    return { message: `Compte de ${account.name} créé.`, credentials: { email: account.email, password } };
  },
);

export const resetPasswordAction = protectedAction("admin", z.object({ id: idField }), async (_viewer, { id }) => ({
  message: "Nouveau mot de passe provisoire créé.",
  credentials: await resetUserPassword(id),
}));

export const setUserActiveAction = protectedAction("admin", toggle, async (_viewer, { id, active }) => {
  await setUserActive(id, active === "true");
  return { message: active === "true" ? "Compte réactivé." : "Compte désactivé." };
});
