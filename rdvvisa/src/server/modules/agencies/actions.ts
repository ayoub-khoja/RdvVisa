"use server";

import { z } from "zod";
import { protectedAction } from "@/server/action";
import { billedField, emailField, idField, optionalId, optionalText, requiredText } from "@/server/fields";
import { UserError } from "@/server/errors";
import { getPrices } from "@/server/modules/billing/plans";
import { moveDirectClients } from "./direct-clients";
import { logoField } from "./logo";
import { approveRequest, refuseRequest } from "./requests";
import { createAgency, createAgencyUser, resetUserPassword, setAgencyActive, setUserActive, updateAgency } from "./service";

const agencyFields = {
  name: requiredText("Nom de l'agence"),
  contactName: optionalText(),
  phone: optionalText(60),
  city: optionalText(100),
  billed: billedField,
};
/** Seul zéro compte : voir `monthlyFee` dans le schéma. */
const feeOf = async (billed: boolean) => (billed ? (await getPrices()).monthly : 0);
const toggle = z.object({ id: idField, active: z.enum(["true", "false"]) });

export const createAgencyAction = protectedAction(
  "admin",
  z.object({ ...agencyFields, contactName: requiredText("Responsable"), email: emailField }),
  async (_viewer, { email, billed, ...agency }) => {
    const { password } = await createAgency({ ...agency, monthlyFee: await feeOf(billed) }, { name: agency.contactName, email });
    return { message: "{name} est créée.", params: { name: agency.name }, credentials: { email, password } };
  },
);

export const approveRequestAction = protectedAction("admin", z.object({ id: idField, billed: billedField }), async (_viewer, { id, billed }) => {
  const agency = await approveRequest(id, await feeOf(billed));
  return { message: "{name} est validée. Prévenez-la : elle peut se connecter.", params: { name: agency.name } };
});

export const refuseRequestAction = protectedAction("admin", z.object({ id: idField }), async (_viewer, { id }) => {
  await refuseRequest(id);
  return { message: "Demande refusée et supprimée." };
});

export const updateAgencyAction = protectedAction(
  "admin",
  z.object({ ...agencyFields, id: idField, logo: logoField }),
  async (_viewer, { id, logo, billed, ...agency }) => {
    await updateAgency(id, { ...agency, monthlyFee: await feeOf(billed) }, logo);
    return { message: "Agence enregistrée." };
  },
);

/** L'agence change elle-même son nom et son logo. Son numéro vient de la session, jamais du formulaire. */
export const updateOwnAgencyAction = protectedAction("user", z.object({ name: agencyFields.name, logo: logoField }), async (viewer, { name, logo }) => {
  if (viewer.role !== "agency") throw new UserError("Action réservée aux agences.");
  await updateAgency(viewer.agencyId, { name }, logo);
  return { message: "Agence enregistrée." };
});

export const moveDirectClientsAction = protectedAction("admin", z.object({ agencyId: idField, clientId: optionalId }), async (_viewer, { agencyId, clientId }) => {
  const { name, moved } = await moveDirectClients(agencyId, clientId ?? undefined);
  return { message: "{count} client(s) confié(s) à {name}. Cette agence reçoit maintenant leurs alertes.", params: { count: moved, name } };
});

export const setAgencyActiveAction = protectedAction("admin", toggle, async (_viewer, { id, active }) => {
  await setAgencyActive(id, active === "true");
  return { message: active === "true" ? "Agence réactivée." : "Agence suspendue : ses comptes sont déconnectés." };
});

export const createUserAction = protectedAction(
  "admin",
  z.object({ agencyId: idField, name: requiredText("Nom"), email: emailField }),
  async (_viewer, { agencyId, ...account }) => {
    const password = await createAgencyUser(agencyId, account);
    return { message: "Compte de {name} créé.", params: { name: account.name }, credentials: { email: account.email, password } };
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
